import dotenv from 'dotenv';

dotenv.config();

export type LLMProvider = 'openai' | 'anthropic';

export interface LLMConfig {
  provider: LLMProvider;
  apiKey: string;
  model: string;
  maxTokens?: number;
  temperature?: number;
}

export interface OpenAIConfig extends LLMConfig {
  provider: 'openai';
  organization?: string;
}

export interface AnthropicConfig extends LLMConfig {
  provider: 'anthropic';
  baseURL?: string;
}

export const llmConfig: LLMConfig = {
  provider: (process.env.LLM_PROVIDER as LLMProvider) || 'openai',
  apiKey: process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY || '',
  model: process.env.LLM_MODEL || 'gpt-4',
  maxTokens: parseInt(process.env.LLM_MAX_TOKENS || '2048', 10),
  temperature: parseFloat(process.env.LLM_TEMPERATURE || '0.7'),
};

export function getLLMConfig(): LLMConfig {
  return llmConfig;
}

export function getOpenAIConfig(): OpenAIConfig {
  return {
    provider: 'openai',
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_MODEL || 'gpt-4',
    maxTokens: parseInt(process.env.LLM_MAX_TOKENS || '2048', 10),
    temperature: parseFloat(process.env.LLM_TEMPERATURE || '0.7'),
    organization: process.env.OPENAI_ORG,
  };
}

export function getAnthropicConfig(): AnthropicConfig {
  return {
    provider: 'anthropic',
    apiKey: process.env.ANTHROPIC_API_KEY || '',
    model: process.env.ANTHROPIC_MODEL || 'claude-3-sonnet-20240229',
    maxTokens: parseInt(process.env.LLM_MAX_TOKENS || '2048', 10),
    temperature: parseFloat(process.env.LLM_TEMPERATURE || '0.7'),
    baseURL: process.env.ANTHROPIC_BASE_URL,
  };
}

export function validateLLMConfig(): boolean {
  const config = getLLMConfig();
  if (!config.apiKey) {
    return false;
  }
  if (config.provider === 'openai' && !process.env.OPENAI_API_KEY) {
    return false;
  }
  if (config.provider === 'anthropic' && !process.env.ANTHROPIC_API_KEY) {
    return false;
  }
  return true;
}

export function isLLMConfigured(): boolean {
  return !!(process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY);
}
