import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import {
  getLLMConfig,
  getOpenAIConfig,
  getAnthropicConfig,
  isLLMConfigured,
  LLMProvider,
} from '../config/llm';
import winston from 'winston';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ level, message, timestamp }) => {
      return `${timestamp} [${level.toUpperCase()}]: ${message}`;
    })
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'logs/llm.log' }),
  ],
});

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMResponse {
  content: string;
  provider: LLMProvider;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface LLMStreamResponse {
  content: string;
  done: boolean;
  provider: LLMProvider;
  model: string;
}

let openAIClient: OpenAI | null = null;
let anthropicClient: Anthropic | null = null;

function getOpenAIClient(): OpenAI {
  if (!openAIClient) {
    const config = getOpenAIConfig();
    openAIClient = new OpenAI({
      apiKey: config.apiKey,
      organization: config.organization,
    });
    logger.info('OpenAI client initialized');
  }
  return openAIClient;
}

function getAnthropicClient(): Anthropic {
  if (!anthropicClient) {
    const config = getAnthropicConfig();
    anthropicClient = new Anthropic({
      apiKey: config.apiKey,
      baseURL: config.baseURL,
    });
    logger.info('Anthropic client initialized');
  }
  return anthropicClient;
}

export function createLLMFactory() {
  const config = getLLMConfig();
  const configured = isLLMConfigured();

  return {
    provider: config.provider,
    configured,

    async chat(messages: LLMMessage[], options?: { stream?: boolean }): Promise<LLMResponse | AsyncIterable<LLMStreamResponse>> {
      if (!configured) {
        logger.warn('LLM not configured, returning mock response');
        return createMockResponse(messages, config.provider);
      }

      if (config.provider === 'openai') {
        return chatWithOpenAI(messages, options);
      } else {
        return chatWithAnthropic(messages, options);
      }
    },

    async testConnection(): Promise<{ success: boolean; provider: LLMProvider; message: string }> {
      if (!configured) {
        return {
          success: false,
          provider: config.provider,
          message: 'No API key configured. Set OPENAI_API_KEY or ANTHROPIC_API_KEY in .env',
        };
      }

      try {
        if (config.provider === 'openai') {
          const client = getOpenAIClient();
          await client.models.list();
          return { success: true, provider: 'openai', message: 'OpenAI connection successful' };
        } else {
          const client = getAnthropicClient();
          await client.completions.create({
            model: config.model || 'claude-2',
            prompt: 'Hello',
            max_tokens_to_sample: 10,
          });
          return { success: true, provider: 'anthropic', message: 'Anthropic connection successful' };
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        logger.error(`LLM connection test failed: ${errorMessage}`);
        return { success: false, provider: config.provider, message: `Connection failed: ${errorMessage}` };
      }
    },

    getProvider(): LLMProvider {
      return config.provider;
    },
  };
}

async function chatWithOpenAI(
  messages: LLMMessage[],
  options?: { stream?: boolean }
): Promise<LLMResponse | AsyncIterable<LLMStreamResponse>> {
  const config = getOpenAIConfig();
  const client = getOpenAIClient();

  if (options?.stream) {
    const stream = await client.chat.completions.create({
      model: config.model,
      messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
      max_tokens: config.maxTokens,
      temperature: config.temperature,
      stream: true,
    });

    return {
      async *[Symbol.asyncIterator]() {
        for await (const chunk of stream) {
          const content = chunk.choices[0]?.delta?.content || '';
          yield {
            content,
            done: chunk.choices[0]?.finish_reason === 'stop',
            provider: 'openai' as LLMProvider,
            model: config.model,
          };
        }
      },
    };
  }

  const response = await client.chat.completions.create({
    model: config.model,
    messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
    max_tokens: config.maxTokens,
    temperature: config.temperature,
  });

  return {
    content: response.choices[0]?.message?.content || '',
    provider: 'openai',
    model: config.model,
    usage: response.usage
      ? {
          promptTokens: response.usage.prompt_tokens,
          completionTokens: response.usage.completion_tokens,
          totalTokens: response.usage.total_tokens,
        }
      : undefined,
  };
}

async function chatWithAnthropic(
  messages: LLMMessage[],
  options?: { stream?: boolean }
): Promise<LLMResponse | AsyncIterable<LLMStreamResponse>> {
  const config = getAnthropicConfig();
  const client = getAnthropicClient();

  const systemMessage = messages.find((m) => m.role === 'system')?.content || '';
  const nonSystemMessages = messages.filter((m) => m.role !== 'system');

  const prompt = buildAnthropicPrompt(systemMessage, nonSystemMessages);

  if (options?.stream) {
    const stream = await client.completions.create({
      model: config.model,
      prompt,
      max_tokens_to_sample: config.maxTokens || 2048,
      temperature: config.temperature,
      stream: true,
    });

    return {
      async *[Symbol.asyncIterator]() {
        for await (const chunk of stream) {
          yield {
            content: chunk.completion || '',
            done: chunk.stop_reason === 'stop_sequence',
            provider: 'anthropic' as LLMProvider,
            model: config.model,
          };
        }
      },
    };
  }

  const response = await client.completions.create({
    model: config.model,
    prompt,
    max_tokens_to_sample: config.maxTokens || 2048,
    temperature: config.temperature,
    stream: false,
  });

  return {
    content: response.completion,
    provider: 'anthropic',
    model: config.model,
    usage: {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    },
  };
}

function buildAnthropicPrompt(system: string, messages: LLMMessage[]): string {
  const parts: string[] = [];

  if (system) {
    parts.push(`\n\nSystem: ${system}`);
  }

  for (const msg of messages) {
    if (msg.role === 'user') {
      parts.push(`\n\nHuman: ${msg.content}`);
    } else if (msg.role === 'assistant') {
      parts.push(`\n\nAssistant: ${msg.content}`);
    } else {
      parts.push(`\n\nHuman: ${msg.content}`);
    }
  }

  parts.push('\n\nAssistant:');
  return parts.join('');
}

function createMockResponse(
  _messages: LLMMessage[],
  provider: LLMProvider
): LLMResponse {
  logger.info('Creating mock LLM response (no API key configured)');
  return {
    content: `[Mock Response] This is a simulated LLM response.\n\n configured: ${provider}\nNo real API call was made.\nTo enable real LLM responses, set OPENAI_API_KEY or ANTHROPIC_API_KEY in your .env file.`,
    provider,
    model: provider === 'openai' ? 'gpt-4 (mock)' : 'claude-3 (mock)',
    usage: {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    },
  };
}

export const llmFactory = createLLMFactory();
export default llmFactory;
