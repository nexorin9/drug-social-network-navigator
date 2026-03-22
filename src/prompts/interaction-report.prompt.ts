/**
 * Drug Social Report Prompt Templates
 * Generates human-readable "drug social reports" from interaction analysis results
 */

import {
  DrugInteraction,
  InteractionRisk,
  PatientOrder,
  InteractionSeverity,
} from '../types/drug.types';
import { AlternativeSuggestion } from '../types/api.types';

// ==================== Role Definition ====================

const SYSTEM_ROLE = `你是一位资深的临床药学专家，拥有丰富的药物相互作用知识和临床经验。
你的任务是将复杂的药物相互作用数据转化为通俗易懂、便于医生和患者理解的"药物社交报告"。
报告应该：
1. 用生动形象的比喻解释药物之间的"社交关系"
2. 明确指出风险等级和临床意义
3. 提供切实可行的用药建议和替代方案
4. 用简洁易懂的语言代替专业术语
5. 突出显示高风险问题，需要立即关注`;

// ==================== Report Format Templates ====================

const REPORT_HEADER = `## 药物社交报告
生成时间：{{timestamp}}
患者ID：{{patientId}}
药物数量：{{drugCount}}
风险数量：{{riskCount}}
`;

/**
 * Generate a single interaction report prompt
 */
export function generateSingleInteractionPrompt(
  interaction: DrugInteraction,
  patientOrders: PatientOrder[]
): string {
  const orderDetails = patientOrders
    .map(
      (o) =>
        `- ${o.drugName} (剂量:${o.dosage || '未知'}, 频次:${o.frequency || '未知'}, 科室:${o.department || '未知'})`
    )
    .join('\n');

  const severityEmoji = {
    high: '🔴',
    moderate: '🟡',
    low: '🟢',
  }[interaction.severity];

  const severityText = {
    high: '高风险',
    moderate: '中等风险',
    low: '低风险',
  }[interaction.severity];

  return `${SYSTEM_ROLE}

## 输入数据

### 相互作用信息
- 药物1: ${interaction.drug1Name}
- 药物2: ${interaction.drug2Name}
- 风险等级: ${severityEmoji} ${severityText}
- 相互作用描述: ${interaction.description}
- 作用机制: ${interaction.mechanism || '未知'}
- 临床建议: ${interaction.recommendation || '无特定建议'}
- 数据来源: ${interaction.source || '未知'}

### 相关医嘱
${orderDetails}

## 输出要求

请生成一份通俗易懂的"药物社交报告"，包含以下部分：

### 1. 社交关系概览
用比喻的方式描述这两种药物之间的关系。例如："这两种药物就像两位性格不合的邻居，当它们同时出现在患者体内时，可能会产生冲突。"

### 2. 风险解读
- 用普通人都能理解的语言解释这种相互作用
- 说明可能导致的后果
- 强调临床意义

### 3. 用药指导
- 具体的用药建议
- 需要监测的指标
- 何时需要立即就医

### 4. 患者须知
给患者的简单易懂的用药注意事项

请用Markdown格式输出报告。`;
}

/**
 * Generate patient drug social report prompt (multi-drug analysis)
 */
export function generatePatientDrugSocialReportPrompt(params: {
  patientId?: string;
  drugs: DrugInteraction[];
  risks: InteractionRisk[];
  orders: PatientOrder[];
}): string {
  const { patientId, drugs, risks, orders } = params;

  const drugsList = [...new Set(orders.map((o) => o.drugName))].join('、');

  const risksList = risks
    .map(
      (r, i) => `
${i + 1}. ${r.interaction.drug1Name} + ${r.interaction.drug2Name}
   - 风险等级: ${getSeverityEmoji(r.riskLevel)} ${getSeverityText(r.riskLevel)}
   - 描述: ${r.description}
   - 建议: ${r.recommendation || '无特定建议'}
   - 涉及科室: ${r.involvedOrders.map((o) => o.department).filter(Boolean).join('、') || '未知'}`
    )
    .join('\n');

  const highRisks = risks.filter((r) => r.riskLevel === 'high');
  const moderateRisks = risks.filter((r) => r.riskLevel === 'moderate');
  const lowRisks = risks.filter((r) => r.riskLevel === 'low');

  return `${SYSTEM_ROLE}

## 输入数据

### 患者信息
- 患者ID: ${patientId || '未知'}
- 在用药物 (${orders.length}种): ${drugsList}

### 风险统计
- 🔴 高风险: ${highRisks.length} 项
- 🟡 中等风险: ${moderateRisks.length} 项
- 🟢 低风险: ${lowRisks.length} 项

### 详细风险列表
${risksList || '未发现药物相互作用风险'}

## 输出要求

请生成一份综合的"药物社交报告"，包含以下部分：

### 1. 执行摘要
用一段话总结患者的药物社交状况，突出最需要关注的问题。

### 2. 药物社交圈分析
把患者的药物想象成一个小型社交圈：
- 哪些药物是"好朋友"，可以和平共处
- 哪些药物之间存在"矛盾"，需要特别注意
- 哪些药物是"危险组合"，需要立即干预

### 3. 高风险问题详解（如有）
对每一个高风险相互作用，详细说明：
- 为什么会发生这种相互作用
- 可能导致的临床后果
- 具体的干预措施

### 4. 中等风险提醒（如有）
简要说明中等风险的相互作用及注意事项。

### 5. 安全用药建议
综合所有风险，提供整体的用药建议。

### 6. 科室协作提醒（如有跨科室风险）
如果存在跨科室用药风险，提醒相关科室协调。

### 7. 患者沟通要点
给医护人员的患者沟通要点，便于向患者解释。

请用Markdown格式输出报告。对于高风险问题，使用醒目的标记（如> [!WARNING]）来引起注意。`;
}

/**
 * Generate alternative suggestions prompt
 */
export function generateAlternativeSuggestionsPrompt(params: {
  originalDrug: string;
  interaction: DrugInteraction;
  patientOrder: PatientOrder;
}): string {
  const { originalDrug, interaction, patientOrder } = params;

  return `${SYSTEM_ROLE}

## 输入数据

### 原药物信息
- 药物名称: ${originalDrug}
- 剂量: ${patientOrder.dosage || '未知'}
- 频次: ${patientOrder.frequency || '未知'}
- 当前科室: ${patientOrder.department || '未知'}
- 处方医生: ${patientOrder.prescriber || '未知'}

### 相互作用信息
- 与之相互作用的药物: ${
    interaction.drug1Name === originalDrug
      ? interaction.drug2Name
      : interaction.drug1Name
  }
- 风险等级: ${getSeverityEmoji(interaction.severity)} ${getSeverityText(interaction.severity)}
- 相互作用机制: ${interaction.mechanism || '未知'}
- 相互作用描述: ${interaction.description}

## 输出要求

请提供替代药物建议，包含：

### 1. 替代药物列表
提供3-5个可能的替代药物，每个包含：
- 药物名称
- 替代理由
- 注意事项
- 与其他药物的相互作用风险

### 2. 替代方案评估
对每个替代方案进行评估，说明：
- 疗效是否相当
- 安全性如何
- 成本考虑
- 可及性

### 3. 临床建议
给出具体的临床建议，包括：
- 是否需要与原处方医生沟通
- 如何平稳转换药物
- 需要监测的指标

### 4. 患者沟通要点
如何向患者解释为什么需要更换药物。

请用Markdown格式输出报告。对于所有药物建议，请确保是基于临床合理性的专业建议。`;
}

/**
 * Generate multi-drug combination analysis prompt
 */
export function generateMultiDrugCombinationPrompt(params: {
  drugCombinations: Array<{
    drugs: string[];
    interaction?: DrugInteraction;
    risk?: InteractionRisk;
  }>;
}): string {
  const { drugCombinations } = params;

  const combinationsList = drugCombinations
    .map((combo, i) => {
      const drugs = combo.drugs.join(' + ');
      const hasRisk = combo.risk;
      const severity = combo.risk?.riskLevel || 'none';
      const status = hasRisk ? `${getSeverityEmoji(severity as InteractionSeverity)}` : '✅';
      return `${i + 1}. ${status} ${drugs}${hasRisk ? `\n   风险: ${combo.risk?.description || '有相互作用'}` : '\n   状态: 无已知相互作用'}`;
    })
    .join('\n');

  const riskyCombos = drugCombinations.filter((c) => c.risk);

  return `${SYSTEM_ROLE}

## 输入数据

### 药物组合分析
${combinationsList}

### 统计摘要
- 总组合数: ${drugCombinations.length}
- 有风险组合: ${riskyCombos.length}
- 安全组合: ${drugCombinations.length - riskyCombos.length}

## 输出要求

请对这些药物组合进行综合分析：

### 1. 组合社交图谱
用文字描述这些药物之间的"社交关系网络"：
- 哪些药物是"中心人物"，与多个药物有相互作用
- 哪些药物是"独行侠"，较少与其他药物发生反应
- 整体药物社交氛围如何

### 2. 关键风险点
识别最需要关注的风险组合，并解释原因。

### 3. 安全药物配对
确认哪些药物组合是安全的，可以同时使用。

### 4. 用药时序建议
如果某些药物存在时间上的相互作用（如吸收竞争），提供用药时间安排建议。

### 5. 整体评估
给出这些药物组合的整体评估：
- 是否可以同时使用
- 需要加强监测的项目
- 整体风险等级

请用Markdown格式输出报告。`;
}

// ==================== Helper Functions ====================

function getSeverityEmoji(severity: InteractionSeverity): string {
  const emojiMap: Record<InteractionSeverity, string> = {
    high: '🔴',
    moderate: '🟡',
    low: '🟢',
  };
  return emojiMap[severity] || '⚪';
}

function getSeverityText(severity: InteractionSeverity): string {
  const textMap: Record<InteractionSeverity, string> = {
    high: '高风险',
    moderate: '中等风险',
    low: '低风险',
  };
  return textMap[severity] || '未知风险';
}

/**
 * Generate a summary prompt for quick risk overview
 */
export function generateRiskSummaryPrompt(params: {
  highRiskCount: number;
  moderateRiskCount: number;
  lowRiskCount: number;
  totalDrugs: number;
}): string {
  const { highRiskCount, moderateRiskCount, lowRiskCount, totalDrugs } = params;

  const overallRisk =
    highRiskCount > 0
      ? '🔴 高风险'
      : moderateRiskCount > 0
        ? '🟡 中等风险'
        : '🟢 低风险';

  return `请用一句话总结以下药物风险概况：

患者正在使用 ${totalDrugs} 种药物，发现：
- 🔴 高风险相互作用: ${highRiskCount} 项
- 🟡 中等风险相互作用: ${moderateRiskCount} 项
- 🟢 低风险相互作用: ${lowRiskCount} 项

整体风险评估: ${overallRisk}

请生成一句通俗易懂的总结，突出需要关注的核心问题。用中文输出。`;
}

/**
 * Generate system prompt for streaming responses
 */
export function getStreamingSystemPrompt(): string {
  return `${SYSTEM_ROLE}

重要提示：
- 这是流式响应，请尽快输出内容
- 使用简洁的Markdown格式
- 高风险信息使用醒目的标记
- 不要输出无关的解释说明，直接生成报告内容`;
}

// ==================== Test Function ====================

/**
 * Test prompt generation
 */
export function testPromptGeneration(): void {
  console.log('=== Testing Prompt Generation ===\n');

  // Test single interaction prompt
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

  console.log('--- Single Interaction Prompt ---');
  const singlePrompt = generateSingleInteractionPrompt(mockInteraction, mockOrders);
  console.log(singlePrompt.substring(0, 500) + '...\n');

  console.log('--- Patient Drug Social Report Prompt ---');
  const mockRisks: InteractionRisk[] = [
    {
      interaction: mockInteraction,
      involvedOrders: mockOrders,
      riskLevel: 'high',
      description: mockInteraction.description,
      recommendation: mockInteraction.recommendation,
    },
  ];

  const patientPrompt = generatePatientDrugSocialReportPrompt({
    patientId: 'patient_001',
    drugs: [mockInteraction],
    risks: mockRisks,
    orders: mockOrders,
  });
  console.log(patientPrompt.substring(0, 500) + '...\n');

  console.log('--- Alternative Suggestions Prompt ---');
  const altPrompt = generateAlternativeSuggestionsPrompt({
    originalDrug: '华法林',
    interaction: mockInteraction,
    patientOrder: mockOrders[0],
  });
  console.log(altPrompt.substring(0, 500) + '...\n');

  console.log('--- Risk Summary Prompt ---');
  const summaryPrompt = generateRiskSummaryPrompt({
    highRiskCount: 2,
    moderateRiskCount: 3,
    lowRiskCount: 5,
    totalDrugs: 8,
  });
  console.log(summaryPrompt + '\n');

  console.log('=== Prompt Generation Test Complete ===');
}
