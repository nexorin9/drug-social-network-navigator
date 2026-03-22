/**
 * Drug Social Report Service
 * Generates human-readable "drug social reports" from interaction analysis results using LLM
 */

import { llmFactory, LLMMessage } from './llm.service';
import {
  DrugInteraction,
  InteractionRisk,
  PatientOrder,
} from '../types/drug.types';
import {
  DrugSocialReportParams,
  DrugSocialReportResponse,
  AlternativeSuggestion,
} from '../types/api.types';
import {
  generateSingleInteractionPrompt,
  generatePatientDrugSocialReportPrompt,
  generateAlternativeSuggestionsPrompt,
  getStreamingSystemPrompt,
} from '../prompts/interaction-report.prompt';
import winston from 'winston';
import path from 'path';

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
    new winston.transports.File({ filename: path.join('logs', 'report-service.log') }),
  ],
});

// ==================== Single Interaction Report ====================

export interface SingleInteractionReportOptions {
  interaction: DrugInteraction;
  patientOrders: PatientOrder[];
  stream?: boolean;
}

/**
 * Generate a drug social report for a single drug interaction
 */
export async function generateSingleInteractionReport(
  options: SingleInteractionReportOptions
): Promise<DrugSocialReportResponse> {
  try {
    const { interaction, patientOrders, stream = false } = options;

    logger.info(`Generating single interaction report for ${interaction.drug1Name} + ${interaction.drug2Name}`);

    const prompt = generateSingleInteractionPrompt(interaction, patientOrders);

    const messages: LLMMessage[] = [
      { role: 'user', content: prompt },
    ];

    if (stream) {
      return {
        success: true,
        stream: true,
        message: 'Streaming response enabled',
      };
    }

    const response = await llmFactory.chat(messages);

    if (Symbol.asyncIterator in response) {
      // It's a stream (should not happen if stream=false, but handle it)
      let content = '';
      for await (const chunk of response as AsyncIterable<{ content: string; done: boolean }>) {
        content += chunk.content;
      }
      return {
        success: true,
        report: content,
        stream: false,
      };
    }

    return {
      success: true,
      report: response.content,
      stream: false,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`Error generating single interaction report: ${errorMessage}`);
    return {
      success: false,
      message: `Error generating report: ${errorMessage}`,
    };
  }
}

// ==================== Patient Drug Social Report ====================

export interface PatientDrugSocialReportOptions {
  patientId?: string;
  drugs: DrugInteraction[];
  risks: InteractionRisk[];
  orders: PatientOrder[];
  stream?: boolean;
}

/**
 * Generate a comprehensive drug social report for a patient
 * Core function: generates a full report analyzing all drug interactions for a patient
 */
export async function generatePatientDrugSocialReport(
  options: PatientDrugSocialReportOptions
): Promise<DrugSocialReportResponse> {
  try {
    const { patientId, drugs, risks, orders, stream = false } = options;

    logger.info(`Generating patient drug social report for patient ${patientId || 'unknown'}, ${orders.length} drugs, ${risks.length} risks`);

    if (orders.length === 0) {
      return {
        success: true,
        report: generateEmptyReport(patientId),
        stream: false,
      };
    }

    const prompt = generatePatientDrugSocialReportPrompt({
      patientId,
      drugs,
      risks,
      orders,
    });

    const messages: LLMMessage[] = [
      { role: 'user', content: prompt },
    ];

    if (stream) {
      return {
        success: true,
        stream: true,
        message: 'Streaming response enabled',
      };
    }

    const response = await llmFactory.chat(messages);

    if (Symbol.asyncIterator in response) {
      let content = '';
      for await (const chunk of response as AsyncIterable<{ content: string; done: boolean }>) {
        content += chunk.content;
      }
      return {
        success: true,
        report: content,
        stream: false,
      };
    }

    return {
      success: true,
      report: response.content,
      stream: false,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`Error generating patient drug social report: ${errorMessage}`);
    return {
      success: false,
      message: `Error generating report: ${errorMessage}`,
    };
  }
}

// ==================== Alternative Suggestions ====================

export interface AlternativeSuggestionsOptions {
  originalDrug: string;
  interaction: DrugInteraction;
  patientOrder: PatientOrder;
}

/**
 * Generate alternative drug suggestions for replacing a problematic drug
 */
export async function generateAlternativeSuggestions(
  options: AlternativeSuggestionsOptions
): Promise<{
  success: boolean;
  alternatives?: AlternativeSuggestion[];
  message?: string;
}> {
  try {
    const { originalDrug, interaction, patientOrder } = options;

    logger.info(`Generating alternative suggestions for ${originalDrug}`);

    const prompt = generateAlternativeSuggestionsPrompt({
      originalDrug,
      interaction,
      patientOrder,
    });

    const messages: LLMMessage[] = [
      { role: 'user', content: prompt },
    ];

    const response = await llmFactory.chat(messages);

    let content: string;
    if (Symbol.asyncIterator in response) {
      content = '';
      for await (const chunk of response as AsyncIterable<{ content: string; done: boolean }>) {
        content += chunk.content;
      }
    } else {
      content = response.content;
    }

    // Parse the LLM response to extract alternatives
    // The response is in markdown format, so we parse it to extract structured data
    const alternatives = parseAlternativeResponse(content, originalDrug);

    return {
      success: true,
      alternatives,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`Error generating alternative suggestions: ${errorMessage}`);
    return {
      success: false,
      message: `Error generating alternatives: ${errorMessage}`,
    };
  }
}

/**
 * Parse LLM response to extract alternative drug suggestions
 */
function parseAlternativeResponse(content: string, originalDrug: string): AlternativeSuggestion[] {
  const alternatives: AlternativeSuggestion[] = [];

  // Simple parsing: look for numbered lists or bullet points in the response
  const lines = content.split('\n');
  const altNames: string[] = [];
  let currentReason = '';

  for (const line of lines) {
    // Match numbered lists like "1. 药物名称"
    const numberedMatch = line.match(/^\d+[.、]\s*[`]?([^`]+)[`]?\s*[:：]?\s*(.*)$/);
    // Match bullet points like "- 药物名称"
    const bulletMatch = line.match(/^[-*]\s*[`]?([^`]+)[`]?\s*[:：]?\s*(.*)$/);

    if (numberedMatch || bulletMatch) {
      const name = (numberedMatch || bulletMatch)![1].trim();
      const description = (numberedMatch || bulletMatch)![2].trim();

      if (name && !name.includes('替代') && !name.includes('建议') && !name.includes('方案')) {
        altNames.push(name);
        if (description) {
          currentReason += description + ' ';
        }
      }
    }
  }

  if (altNames.length > 0) {
    alternatives.push({
      originalDrug,
      alternatives: altNames.slice(0, 5), // Limit to 5 alternatives
      reason: currentReason.trim() || 'LLM generated alternative suggestions',
    });
  } else {
    // Fallback: return a placeholder if no alternatives were parsed
    alternatives.push({
      originalDrug,
      alternatives: [],
      reason: 'Unable to parse LLM response - manual review required',
    });
  }

  return alternatives;
}

// ==================== Streaming Report Generation ====================

export interface StreamingReportOptions {
  patientId?: string;
  drugs: DrugInteraction[];
  risks: InteractionRisk[];
  orders: PatientOrder[];
}

/**
 * Generate a streaming drug social report
 * Returns an async iterator for chunked responses
 */
export async function* generateStreamingPatientDrugSocialReport(
  options: StreamingReportOptions
): AsyncGenerator<string, void, unknown> {
  const { patientId, drugs, risks, orders } = options;

  logger.info(`Generating streaming patient drug social report for patient ${patientId || 'unknown'}`);

  const prompt = generatePatientDrugSocialReportPrompt({
    patientId,
    drugs,
    risks,
    orders,
  });

  const messages: LLMMessage[] = [
    { role: 'user', content: prompt },
  ];

  const response = await llmFactory.chat(messages, { stream: true });

  if (Symbol.asyncIterator in response) {
    for await (const chunk of response as AsyncIterable<{ content: string; done: boolean }>) {
      yield chunk.content;
    }
  }
}

/**
 * Generate a streaming single interaction report
 */
export async function* generateStreamingSingleInteractionReport(
  options: SingleInteractionReportOptions
): AsyncGenerator<string, void, unknown> {
  const { interaction, patientOrders } = options;

  logger.info(`Generating streaming single interaction report for ${interaction.drug1Name} + ${interaction.drug2Name}`);

  const prompt = generateSingleInteractionPrompt(interaction, patientOrders);

  const messages: LLMMessage[] = [
    { role: 'user', content: prompt },
  ];

  const response = await llmFactory.chat(messages, { stream: true });

  if (Symbol.asyncIterator in response) {
    for await (const chunk of response as AsyncIterable<{ content: string; done: boolean }>) {
      yield chunk.content;
    }
  }
}

// ==================== Utility Functions ====================

/**
 * Generate an empty report when no drugs are present
 */
function generateEmptyReport(patientId?: string): string {
  return `# 药物社交报告

**患者ID**: ${patientId || '未知'}
**生成时间**: ${new Date().toLocaleString('zh-CN')}

## 执行摘要

该患者当前没有在用药物，无需进行药物相互作用分析。

## 建议

- 请在开始药物治疗后重新进行药物社交分析
- 如需了解特定药物的相互作用信息，请使用药物搜索功能
`;
}

/**
 * Generate a summary of the patient's drug social status
 */
export function generateRiskSummary(
  risks: InteractionRisk[]
): {
  highRiskCount: number;
  moderateRiskCount: number;
  lowRiskCount: number;
  overallSeverity: 'high' | 'moderate' | 'low' | 'none';
  summaryText: string;
} {
  const highRiskCount = risks.filter((r) => r.riskLevel === 'high').length;
  const moderateRiskCount = risks.filter((r) => r.riskLevel === 'moderate').length;
  const lowRiskCount = risks.filter((r) => r.riskLevel === 'low').length;

  let overallSeverity: 'high' | 'moderate' | 'low' | 'none' = 'none';
  if (highRiskCount > 0) {
    overallSeverity = 'high';
  } else if (moderateRiskCount > 0) {
    overallSeverity = 'moderate';
  } else if (lowRiskCount > 0) {
    overallSeverity = 'low';
  }

  const summaryText =
    overallSeverity === 'high'
      ? `发现 ${highRiskCount} 项高风险药物相互作用，需要立即关注和处理`
      : overallSeverity === 'moderate'
        ? `发现 ${moderateRiskCount} 项中等风险药物相互作用，建议密切监测`
        : overallSeverity === 'low'
          ? `发现 ${lowRiskCount} 项低风险药物相互作用，一般无需特殊处理`
          : '未发现药物相互作用风险';

  return {
    highRiskCount,
    moderateRiskCount,
    lowRiskCount,
    overallSeverity,
    summaryText,
  };
}

// ==================== Test Function ====================

/**
 * Test the report generation service
 */
export async function testReportService(): Promise<void> {
  logger.info('Testing Report Service...');

  try {
    // Test with mock data
    const mockInteraction: DrugInteraction = {
      id: 'int_001',
      drug1Id: 'drug_001',
      drug1Name: '华法林',
      drug2Id: 'drug_002',
      drug2Name: '阿司匹林',
      severity: 'high',
      description: '华法林与阿司匹林合用会增加出血风险',
      mechanism: '阿司匹林抑制血小板聚集，与华法林抗凝作用协同',
      recommendation: '如需合用，应降低华法林剂量，并密切监测INR',
      source: 'DrugBank',
    };

    const mockOrders: PatientOrder[] = [
      {
        id: 'order_001',
        patientId: 'patient_001',
        drugId: 'drug_001',
        drugName: '华法林',
        dosage: '5mg',
        frequency: 'QD',
        department: '心内科',
      },
      {
        id: 'order_002',
        patientId: 'patient_001',
        drugId: 'drug_002',
        drugName: '阿司匹林',
        dosage: '100mg',
        frequency: 'QD',
        department: '神经内科',
      },
    ];

    // Test single interaction report
    logger.info('\n--- Testing generateSingleInteractionReport ---');
    const singleResult = await generateSingleInteractionReport({
      interaction: mockInteraction,
      patientOrders: mockOrders,
    });
    logger.info('Single report result:', singleResult);

    // Test patient drug social report
    logger.info('\n--- Testing generatePatientDrugSocialReport ---');
    const mockRisks: InteractionRisk[] = [
      {
        interaction: mockInteraction,
        involvedOrders: mockOrders,
        riskLevel: 'high',
        description: mockInteraction.description,
        recommendation: mockInteraction.recommendation,
      },
    ];

    const patientResult = await generatePatientDrugSocialReport({
      patientId: 'patient_001',
      drugs: [mockInteraction],
      risks: mockRisks,
      orders: mockOrders,
    });
    logger.info('Patient report result:', patientResult);

    // Test risk summary
    logger.info('\n--- Testing generateRiskSummary ---');
    const summary = generateRiskSummary(mockRisks);
    logger.info('Risk summary:', summary);

    // Test alternative suggestions
    logger.info('\n--- Testing generateAlternativeSuggestions ---');
    const altResult = await generateAlternativeSuggestions({
      originalDrug: '华法林',
      interaction: mockInteraction,
      patientOrder: mockOrders[0],
    });
    logger.info('Alternative suggestions result:', altResult);

    logger.info('\nReport Service Test Complete');
  } catch (error) {
    logger.error('Report Service Test Failed:', error);
  }
}
