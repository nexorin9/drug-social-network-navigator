/**
 * Unit Tests for Report Service
 * Tests drug social report generation functions
 */

// Mock the LLM service
jest.mock('../services/llm.service', () => {
  const mockLLMResponse = {
    content: '这是模拟的LLM响应报告内容',
    usage: { promptTokens: 100, completionTokens: 50 },
  };

  return {
    llmFactory: {
      chat: jest.fn(() => Promise.resolve(mockLLMResponse)),
    },
    LLMMessage: {},
  };
});

// Mock the prompts module
jest.mock('../prompts/interaction-report.prompt', () => ({
  generateSingleInteractionPrompt: jest.fn(() => 'Mock single interaction prompt'),
  generatePatientDrugSocialReportPrompt: jest.fn(() => 'Mock patient drug social report prompt'),
  generateAlternativeSuggestionsPrompt: jest.fn(() => 'Mock alternative suggestions prompt'),
  getStreamingSystemPrompt: jest.fn(() => 'Mock streaming system prompt'),
}));

// Import after mocking
import { llmFactory } from '../services/llm.service';
import {
  generateSingleInteractionReport,
  generatePatientDrugSocialReport,
  generateAlternativeSuggestions,
  generateRiskSummary,
  generateStreamingPatientDrugSocialReport,
  generateStreamingSingleInteractionReport,
} from '../services/report.service';
import { DrugInteraction, PatientOrder, InteractionRisk } from '../types/drug.types';

describe('ReportService', () => {
  const mockInteraction: DrugInteraction = {
    id: 'int_001',
    drug1Id: 'rx_197361',
    drug1Name: '华法林',
    drug2Id: 'rx_197361',
    drug2Name: '阿司匹林',
    severity: 'high',
    description: '华法林与阿司匹林联用会增加出血风险',
    mechanism: '阿司匹林抑制血小板聚集，与华法林抗凝作用协同',
    recommendation: '避免合用，如必须使用需密切监测凝血功能',
    source: 'RxNorm',
  };

  const mockOrders: PatientOrder[] = [
    {
      id: 'order_001',
      patientId: 'patient_001',
      drugId: 'rx_197361',
      drugName: '华法林',
      dosage: '5mg',
      frequency: 'QD',
      department: '心内科',
    },
    {
      id: 'order_002',
      patientId: 'patient_001',
      drugId: 'rx_197361',
      drugName: '阿司匹林',
      dosage: '100mg',
      frequency: 'QD',
      department: '神经内科',
    },
  ];

  const mockRisks: InteractionRisk[] = [
    {
      interaction: mockInteraction,
      involvedOrders: mockOrders,
      riskLevel: 'high',
      description: mockInteraction.description,
      recommendation: mockInteraction.recommendation,
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('generateSingleInteractionReport', () => {
    it('should generate a single interaction report', async () => {
      const result = await generateSingleInteractionReport({
        interaction: mockInteraction,
        patientOrders: mockOrders,
      });

      expect(result.success).toBe(true);
      expect(result.report).toBeDefined();
      expect(result.stream).toBe(false);
    });

    it('should return stream enabled response when stream option is true', async () => {
      const result = await generateSingleInteractionReport({
        interaction: mockInteraction,
        patientOrders: mockOrders,
        stream: true,
      });

      expect(result.success).toBe(true);
      expect(result.stream).toBe(true);
      expect(result.message).toContain('Streaming');
    });

    it('should handle LLM errors gracefully', async () => {
      (llmFactory.chat as jest.Mock).mockRejectedValueOnce(new Error('LLM Error'));

      const result = await generateSingleInteractionReport({
        interaction: mockInteraction,
        patientOrders: mockOrders,
      });

      expect(result.success).toBe(false);
      expect(result.message).toContain('Error');
    });
  });

  describe('generatePatientDrugSocialReport', () => {
    it('should generate a patient drug social report', async () => {
      const result = await generatePatientDrugSocialReport({
        patientId: 'patient_001',
        drugs: [mockInteraction],
        risks: mockRisks,
        orders: mockOrders,
      });

      expect(result.success).toBe(true);
      expect(result.report).toBeDefined();
      expect(result.stream).toBe(false);
    });

    it('should return empty report when no orders provided', async () => {
      const result = await generatePatientDrugSocialReport({
        patientId: 'patient_001',
        drugs: [],
        risks: [],
        orders: [],
      });

      expect(result.success).toBe(true);
      expect(result.report).toBeDefined();
      expect(result.report).toContain('没有在用药物');
    });

    it('should return stream enabled response when stream option is true', async () => {
      const result = await generatePatientDrugSocialReport({
        patientId: 'patient_001',
        drugs: [mockInteraction],
        risks: mockRisks,
        orders: mockOrders,
        stream: true,
      });

      expect(result.success).toBe(true);
      expect(result.stream).toBe(true);
    });

    it('should handle LLM errors gracefully', async () => {
      (llmFactory.chat as jest.Mock).mockRejectedValueOnce(new Error('LLM Error'));

      const result = await generatePatientDrugSocialReport({
        patientId: 'patient_001',
        drugs: [mockInteraction],
        risks: mockRisks,
        orders: mockOrders,
      });

      expect(result.success).toBe(false);
      expect(result.message).toContain('Error');
    });
  });

  describe('generateAlternativeSuggestions', () => {
    it('should generate alternative suggestions', async () => {
      const result = await generateAlternativeSuggestions({
        originalDrug: '华法林',
        interaction: mockInteraction,
        patientOrder: mockOrders[0],
      });

      expect(result.success).toBe(true);
      expect(result.alternatives).toBeDefined();
    });

    it('should handle parsing failures gracefully', async () => {
      // Force the LLM response to not parse correctly
      (llmFactory.chat as jest.Mock).mockResolvedValueOnce({
        content: 'This is not a valid alternatives response format',
      });

      const result = await generateAlternativeSuggestions({
        originalDrug: '华法林',
        interaction: mockInteraction,
        patientOrder: mockOrders[0],
      });

      // Should still return success but with empty or fallback alternatives
      expect(result.success).toBe(true);
      expect(result.alternatives).toBeDefined();
    });

    it('should handle LLM errors gracefully', async () => {
      (llmFactory.chat as jest.Mock).mockRejectedValueOnce(new Error('LLM Error'));

      const result = await generateAlternativeSuggestions({
        originalDrug: '华法林',
        interaction: mockInteraction,
        patientOrder: mockOrders[0],
      });

      expect(result.success).toBe(false);
      expect(result.message).toContain('Error');
    });
  });

  describe('generateRiskSummary', () => {
    it('should correctly summarize high risk only', () => {
      const risks: InteractionRisk[] = [
        { ...mockRisks[0], riskLevel: 'high' },
        { interaction: mockInteraction, involvedOrders: mockOrders, riskLevel: 'high' as const, description: 'test', recommendation: 'test' },
      ];

      const summary = generateRiskSummary(risks);

      expect(summary.highRiskCount).toBe(2);
      expect(summary.moderateRiskCount).toBe(0);
      expect(summary.lowRiskCount).toBe(0);
      expect(summary.overallSeverity).toBe('high');
    });

    it('should correctly summarize moderate risk only', () => {
      const risks: InteractionRisk[] = [
        { ...mockRisks[0], riskLevel: 'moderate' },
      ];

      const summary = generateRiskSummary(risks);

      expect(summary.highRiskCount).toBe(0);
      expect(summary.moderateRiskCount).toBe(1);
      expect(summary.lowRiskCount).toBe(0);
      expect(summary.overallSeverity).toBe('moderate');
    });

    it('should correctly summarize low risk only', () => {
      const risks: InteractionRisk[] = [
        { ...mockRisks[0], riskLevel: 'low' },
      ];

      const summary = generateRiskSummary(risks);

      expect(summary.highRiskCount).toBe(0);
      expect(summary.moderateRiskCount).toBe(0);
      expect(summary.lowRiskCount).toBe(1);
      expect(summary.overallSeverity).toBe('low');
    });

    it('should return none severity when no risks', () => {
      const summary = generateRiskSummary([]);

      expect(summary.highRiskCount).toBe(0);
      expect(summary.moderateRiskCount).toBe(0);
      expect(summary.lowRiskCount).toBe(0);
      expect(summary.overallSeverity).toBe('none');
    });

    it('should prioritize high severity in overall severity', () => {
      const risks: InteractionRisk[] = [
        { interaction: mockInteraction, involvedOrders: mockOrders, riskLevel: 'low' as const, description: 'test1' },
        { interaction: mockInteraction, involvedOrders: mockOrders, riskLevel: 'high' as const, description: 'test2' },
        { interaction: mockInteraction, involvedOrders: mockOrders, riskLevel: 'moderate' as const, description: 'test3' },
      ];

      const summary = generateRiskSummary(risks);

      expect(summary.overallSeverity).toBe('high');
    });

    it('should generate appropriate summary text', () => {
      const risks: InteractionRisk[] = [
        { ...mockRisks[0], riskLevel: 'high' },
      ];

      const summary = generateRiskSummary(risks);

      expect(summary.summaryText).toContain('高风险');
      expect(summary.summaryText).toContain('1');
    });
  });

  describe('generateStreamingPatientDrugSocialReport', () => {
    it('should return an async generator', async () => {
      const mockStreamResponse = {
        content: '分块响应',
        [Symbol.asyncIterator]: jest.fn(function* () {
          yield { content: 'chunk1 ', done: false };
          yield { content: 'chunk2', done: true };
        }),
      };

      (llmFactory.chat as jest.Mock).mockResolvedValueOnce(mockStreamResponse);

      const generator = generateStreamingPatientDrugSocialReport({
        patientId: 'patient_001',
        drugs: [mockInteraction],
        risks: mockRisks,
        orders: mockOrders,
      });

      expect(generator[Symbol.asyncIterator]).toBeDefined();

      // Consume the generator
      let fullContent = '';
      for await (const chunk of generator) {
        fullContent += chunk;
      }

      expect(fullContent).toContain('chunk1');
      expect(fullContent).toContain('chunk2');
    });
  });

  describe('generateStreamingSingleInteractionReport', () => {
    it('should return an async generator', async () => {
      const mockStreamResponse = {
        content: '分块响应',
        [Symbol.asyncIterator]: jest.fn(function* () {
          yield { content: 'streaming ', done: false };
          yield { content: 'data', done: true };
        }),
      };

      (llmFactory.chat as jest.Mock).mockResolvedValueOnce(mockStreamResponse);

      const generator = generateStreamingSingleInteractionReport({
        interaction: mockInteraction,
        patientOrders: mockOrders,
      });

      expect(generator[Symbol.asyncIterator]).toBeDefined();

      // Consume the generator
      let fullContent = '';
      for await (const chunk of generator) {
        fullContent += chunk;
      }

      expect(fullContent).toContain('streaming');
      expect(fullContent).toContain('data');
    });
  });
});
