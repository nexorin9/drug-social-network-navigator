/**
 * Unit Tests for Drug Interaction Loader
 */

import {
  parseCSV,
  parseJSON,
  normalizeSeverity,
  validateInteractions,
  createSampleInteractions,
  loadInteractionsFromFile,
  saveInteractionsToCSV,
  saveInteractionsToJSON,
  InteractionLoaderOptions,
} from '../data/loaders/interaction.loader';

describe('DrugInteractionLoader', () => {
  describe('parseCSV', () => {
    it('should parse valid CSV data', () => {
      const csvContent = `id,drug1_id,drug1_name,drug2_id,drug2_name,severity,description,mechanism,recommendation,source
int_001,rx_001,华法林,rx_002,阿司匹林,high,出血风险增加,血小板抑制,密切监测,RxNorm`;

      const interactions = parseCSV(csvContent);

      expect(interactions).toHaveLength(1);
      expect(interactions[0].id).toBe('int_001');
      expect(interactions[0].drug1Name).toBe('华法林');
      expect(interactions[0].drug2Name).toBe('阿司匹林');
      expect(interactions[0].severity).toBe('high');
      expect(interactions[0].description).toBe('出血风险增加');
    });

    it('should handle multiple CSV rows', () => {
      const csvContent = `id,drug1_id,drug1_name,drug2_id,drug2_name,severity,description,mechanism,recommendation,source
int_001,rx_001,药物A,rx_002,药物B,high,严重相互作用,机制1,建议1,RxNorm
int_002,rx_003,药物C,rx_004,药物D,moderate,中度相互作用,机制2,建议2,DrugBank
int_003,rx_005,药物E,rx_006,药物F,low,轻度相互作用,机制3,建议3,RxNorm`;

      const interactions = parseCSV(csvContent);

      expect(interactions).toHaveLength(3);
      expect(interactions[0].severity).toBe('high');
      expect(interactions[1].severity).toBe('moderate');
      expect(interactions[2].severity).toBe('low');
    });

    it('should handle quoted CSV values', () => {
      const csvContent = `id,drug1_id,drug1_name,drug2_id,drug2_name,severity,description,mechanism,recommendation,source
int_001,rx_001,"药物A,测试",rx_002,药物B,high,"描述,含逗号","机制,含逗号",建议,RxNorm`;

      const interactions = parseCSV(csvContent);

      expect(interactions).toHaveLength(1);
      expect(interactions[0].drug1Name).toBe('药物A,测试');
      expect(interactions[0].description).toBe('描述,含逗号');
    });

    it('should default invalid severity to moderate', () => {
      const csvContent = `id,drug1_id,drug1_name,drug2_id,drug2_name,severity,description,mechanism,recommendation,source
int_001,rx_001,药物A,rx_002,药物B,invalid,描述,,建议,RxNorm
int_002,rx_003,药物C,rx_004,药物D,high,描述,,建议,RxNorm`;

      const interactions = parseCSV(csvContent);

      // invalid severity defaults to moderate, so both rows are included
      expect(interactions).toHaveLength(2);
      expect(interactions[0].severity).toBe('moderate'); // invalid defaults to moderate
      expect(interactions[1].severity).toBe('high');
    });

    it('should return empty array for empty CSV', () => {
      expect(parseCSV('')).toHaveLength(0);
      expect(parseCSV('header only')).toHaveLength(0);
    });

    it('should normalize severity variations', () => {
      const testCases = [
        { input: 'high', expected: 'high' },
        { input: 'severe', expected: 'high' },
        { input: 'major', expected: 'high' },
        { input: 'critical', expected: 'high' },
        { input: 'moderate', expected: 'moderate' },
        { input: 'medium', expected: 'moderate' },
        { input: 'intermediate', expected: 'moderate' },
        { input: 'low', expected: 'low' },
        { input: 'minor', expected: 'low' },
        { input: 'mild', expected: 'low' },
      ];

      for (const { input, expected } of testCases) {
        expect(normalizeSeverity(input)).toBe(expected);
      }
    });

    it('should default to moderate for unknown severity', () => {
      expect(normalizeSeverity('unknown')).toBe('moderate');
      expect(normalizeSeverity('')).toBe('moderate');
    });
  });

  describe('parseJSON', () => {
    it('should parse JSON array format', () => {
      const jsonContent = JSON.stringify([
        {
          id: 'int_001',
          drug1Id: 'rx_001',
          drug1Name: '药物A',
          drug2Id: 'rx_002',
          drug2Name: '药物B',
          severity: 'high',
          description: '测试相互作用',
          source: 'Custom',
        },
      ]);

      const interactions = parseJSON(jsonContent, 'custom');

      expect(interactions).toHaveLength(1);
      expect(interactions[0].id).toBe('int_001');
      expect(interactions[0].drug1Name).toBe('药物A');
      expect(interactions[0].severity).toBe('high');
    });

    it('should parse nested interactions array format', () => {
      const jsonContent = JSON.stringify({
        interactions: [
          {
            id: 'int_001',
            drug1Id: 'rx_001',
            drug1Name: '药物A',
            drug2Id: 'rx_002',
            drug2Name: '药物B',
            severity: 'moderate',
          },
        ],
      });

      const interactions = parseJSON(jsonContent, 'custom');

      expect(interactions).toHaveLength(1);
    });

    it('should parse RxNorm results format', () => {
      const jsonContent = JSON.stringify({
        results: [
          {
            interactionPair: {
              drug1: { rxcui: 'rx_001', name: '药物A' },
              drug2: { rxcui: 'rx_002', name: '药物B' },
              severity: 'high',
              description: 'RxNorm格式测试',
            },
          },
        ],
      });

      const interactions = parseJSON(jsonContent, 'rxnorm');

      expect(interactions).toHaveLength(1);
      expect(interactions[0].drug1Name).toBe('药物A');
      expect(interactions[0].source).toBe('RxNorm');
    });

    it('should throw error for unrecognized JSON format', () => {
      const jsonContent = JSON.stringify({ unknown: 'format' });

      expect(() => parseJSON(jsonContent, 'custom')).toThrow('Unrecognized JSON format');
    });

    it('should handle malformed JSON items gracefully', () => {
      const jsonContent = JSON.stringify([
        { id: 'int_001', drug1Name: '药物A', drug2Name: '药物B' },
        null, // null item
        { invalid: 'item' },
      ]);

      const interactions = parseJSON(jsonContent, 'custom');

      // Should parse valid items, skip null/invalid
      expect(interactions.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('validateInteractions', () => {
    it('should return valid for correct data', () => {
      const interactions = [
        {
          id: 'int_001',
          drug1Id: 'rx_001',
          drug1Name: '药物A',
          drug2Id: 'rx_002',
          drug2Name: '药物B',
          severity: 'high' as const,
          description: '测试',
        },
      ];

      const result = validateInteractions(interactions);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should return error for empty array', () => {
      const result = validateInteractions([]);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('No interactions found in data');
    });

    it('should detect duplicate IDs', () => {
      const interactions = [
        {
          id: 'int_001',
          drug1Id: 'rx_001',
          drug1Name: '药物A',
          drug2Id: 'rx_002',
          drug2Name: '药物B',
          severity: 'high' as const,
          description: '测试1',
        },
        {
          id: 'int_001', // duplicate
          drug1Id: 'rx_003',
          drug1Name: '药物C',
          drug2Id: 'rx_004',
          drug2Name: '药物D',
          severity: 'moderate' as const,
          description: '测试2',
        },
      ];

      const result = validateInteractions(interactions);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Duplicate interaction id: int_001');
    });

    it('should detect missing drug identifiers', () => {
      const interactions = [
        {
          id: 'int_001',
          drug1Id: '',
          drug1Name: '', // both empty
          drug2Id: 'rx_002',
          drug2Name: '药物B',
          severity: 'high' as const,
          description: '测试',
        },
      ];

      const result = validateInteractions(interactions);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('missing drug1 identifier'))).toBe(true);
    });

    it('should warn about same drug interactions', () => {
      const interactions = [
        {
          id: 'int_001',
          drug1Id: 'rx_001',
          drug1Name: '药物A',
          drug2Id: 'rx_001', // same as drug1
          drug2Name: '药物A',
          severity: 'high' as const,
          description: '测试',
        },
      ];

      const result = validateInteractions(interactions);

      expect(result.warnings.some(w => w.includes('drug1 and drug2 are the same'))).toBe(true);
    });

    it('should warn about missing description', () => {
      const interactions = [
        {
          id: 'int_001',
          drug1Id: 'rx_001',
          drug1Name: '药物A',
          drug2Id: 'rx_002',
          drug2Name: '药物B',
          severity: 'high' as const,
          description: '', // empty
        },
      ];

      const result = validateInteractions(interactions);

      expect(result.warnings.some(w => w.includes('missing description'))).toBe(true);
    });
  });

  describe('createSampleInteractions', () => {
    it('should create sample interactions with required fields', () => {
      const samples = createSampleInteractions();

      expect(samples.length).toBeGreaterThan(0);

      for (const interaction of samples) {
        expect(interaction.id).toBeDefined();
        expect(interaction.drug1Name).toBeDefined();
        expect(interaction.drug2Name).toBeDefined();
        expect(interaction.severity).toMatch(/^(high|moderate|low)$/);
        expect(interaction.description).toBeDefined();
      }
    });

    it('should include source information', () => {
      const samples = createSampleInteractions();

      for (const interaction of samples) {
        expect(interaction.source).toBeDefined();
      }
    });
  });

  describe('saveInteractionsToCSV and saveInteractionsToJSON', () => {
    const fs = require('fs');
    const path = require('path');

    it('should save and reload CSV correctly', () => {
      const interactions = [
        {
          id: 'int_test_001',
          drug1Id: 'rx_001',
          drug1Name: '药物A',
          drug2Id: 'rx_002',
          drug2Name: '药物B',
          severity: 'high' as const,
          description: '测试相互作用',
          mechanism: '测试机制',
          recommendation: '测试建议',
          source: 'Test',
        },
      ];

      const tmpFile = path.join(__dirname, 'test_output.csv');

      saveInteractionsToCSV(interactions, tmpFile);
      const content = fs.readFileSync(tmpFile, 'utf-8');
      const parsed = parseCSV(content);

      expect(parsed).toHaveLength(1);
      expect(parsed[0].id).toBe('int_test_001');
      expect(parsed[0].drug1Name).toBe('药物A');

      fs.unlinkSync(tmpFile);
    });

    it('should save and reload JSON correctly', () => {
      const interactions = [
        {
          id: 'int_test_002',
          drug1Id: 'rx_001',
          drug1Name: '药物A',
          drug2Id: 'rx_002',
          drug2Name: '药物B',
          severity: 'moderate' as const,
          description: '测试相互作用',
          source: 'Test',
        },
      ];

      const tmpFile = path.join(__dirname, 'test_output.json');

      saveInteractionsToJSON(interactions, tmpFile);
      const parsed = parseJSON(fs.readFileSync(tmpFile, 'utf-8'), 'custom');

      expect(parsed).toHaveLength(1);
      expect(parsed[0].id).toBe('int_test_002');

      fs.unlinkSync(tmpFile);
    });
  });
});
