/**
 * Unit Tests for Query Service
 * Tests drug querying and patient risk assessment functions
 */

// Mock the neo4j service before importing query service
jest.mock('../services/neo4j.service', () => {
  const mockNeo4jService = {
    isInitialized: jest.fn(() => true),
    initialize: jest.fn(() => Promise.resolve()),
    testConnection: jest.fn(() => Promise.resolve(true)),
    readQuery: jest.fn(),
    writeQuery: jest.fn(),
    close: jest.fn(() => Promise.resolve()),
  };

  return {
    neo4jService: mockNeo4jService,
  };
});

// Import after mocking
import { neo4jService } from '../services/neo4j.service';
import {
  findDrugByName,
  findAllDrugs,
  findInteractionsByDrug,
  findPatientInteractionRisks,
  findCrossDepartmentRisks,
  drugExists,
  getSeverityDistribution,
} from '../services/query.service';
import { PatientOrder, DrugInteraction, InteractionRisk } from '../types/drug.types';

describe('QueryService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('findDrugByName', () => {
    it('should find drug by exact name match', async () => {
      const mockDrug = {
        drugId: 'rx_197361',
        name: '华法林',
        genericName: 'Warfarin',
        brandNames: ['可密定', '迈斯佳'],
        drugClass: '抗凝血药',
        category: '维生素K拮抗剂',
      };

      (neo4jService.readQuery as jest.Mock).mockResolvedValueOnce([mockDrug]);

      const result = await findDrugByName('华法林');

      expect(result.success).toBe(true);
      expect(result.drug).toBeDefined();
      expect(result.drug?.name).toBe('华法林');
    });

    it('should return error when drug not found', async () => {
      (neo4jService.readQuery as jest.Mock)
        .mockResolvedValueOnce([]) // exact match
        .mockResolvedValueOnce([]); // partial match

      const result = await findDrugByName('不存在的药物');

      expect(result.success).toBe(false);
      expect(result.message).toContain('Drug not found');
    });

    it('should try partial match when exact match fails', async () => {
      const mockDrug = {
        drugId: 'rx_197361',
        name: '华法林',
        genericName: 'Warfarin',
        brandNames: [],
        drugClass: '抗凝血药',
        category: '维生素K拮抗剂',
      };

      (neo4jService.readQuery as jest.Mock)
        .mockResolvedValueOnce([]) // exact match fails
        .mockResolvedValueOnce([mockDrug]); // partial match succeeds

      const result = await findDrugByName('华法');

      expect(result.success).toBe(true);
      expect(result.drug?.name).toBe('华法林');
    });
  });

  describe('findAllDrugs', () => {
    it('should return paginated drug list', async () => {
      const mockDrugs = [
        { drugId: 'rx_001', name: '药物A', genericName: 'DrugA', brandNames: [], drugClass: '类A', category: '分类A' },
        { drugId: 'rx_002', name: '药物B', genericName: 'DrugB', brandNames: [], drugClass: '类B', category: '分类B' },
      ];

      (neo4jService.readQuery as jest.Mock)
        .mockResolvedValueOnce(mockDrugs) // main query
        .mockResolvedValueOnce([{ total: 10 }]); // count query

      const result = await findAllDrugs({ limit: 2, offset: 0 });

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
      expect(result.metadata?.total).toBe(10);
    });

    it('should filter by drugClass', async () => {
      const mockDrugs = [
        { drugId: 'rx_001', name: '华法林', genericName: 'Warfarin', brandNames: [], drugClass: '抗凝血药', category: '维生素K拮抗剂' },
      ];

      (neo4jService.readQuery as jest.Mock)
        .mockResolvedValueOnce(mockDrugs)
        .mockResolvedValueOnce([{ total: 1 }]);

      const result = await findAllDrugs({ drugClass: '抗凝血药' });

      expect(result.success).toBe(true);
      expect(result.data[0].drugClass).toBe('抗凝血药');
    });
  });

  describe('findInteractionsByDrug', () => {
    it('should find interactions for a drug', async () => {
      const mockDrug = {
        drugId: 'rx_197361',
        name: '华法林',
        genericName: 'Warfarin',
        brandNames: [],
        drugClass: '抗凝血药',
        category: '维生素K拮抗剂',
      };

      const mockInteractions = [
        {
          drug1Id: 'rx_197361',
          drug1Name: '华法林',
          drug2Id: 'rx_197361',
          drug2Name: '阿司匹林',
          interactionId: 'int_001',
          severity: 'high',
          description: '增加出血风险',
          recommendation: '密切监测',
          source: 'RxNorm',
        },
      ];

      (neo4jService.readQuery as jest.Mock)
        .mockResolvedValueOnce([mockDrug]) // findDrugByName
        .mockResolvedValueOnce(mockInteractions); // interactions query

      const result = await findInteractionsByDrug('华法林');

      expect(result.success).toBe(true);
      expect(result.interactions).toHaveLength(1);
      expect(result.interactions[0].drug2Name).toBe('阿司匹林');
      expect(result.interactions[0].severity).toBe('high');
    });

    it('should return empty interactions when drug not found', async () => {
      (neo4jService.readQuery as jest.Mock)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const result = await findInteractionsByDrug('不存在的药物');

      expect(result.success).toBe(false);
      expect(result.interactions).toHaveLength(0);
    });
  });

  describe('findPatientInteractionRisks', () => {
    const sampleOrders: PatientOrder[] = [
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

    it('should return empty for patient with fewer than 2 drugs', async () => {
      const result = await findPatientInteractionRisks({
        patientId: 'patient_001',
        orders: [sampleOrders[0]],
      });

      expect(result.success).toBe(true);
      expect(result.risks).toHaveLength(0);
      expect(result.message).toContain('fewer than 2 drugs');
    });

    it('should find interaction risks for patient with multiple drugs', async () => {
      const mockInteractions = [
        {
          drug1Id: 'rx_197361',
          drug1Name: '华法林',
          drug2Id: 'rx_197361',
          drug2Name: '阿司匹林',
          interactionId: 'int_001',
          severity: 'high',
          description: '增加出血风险',
          mechanism: '血小板抑制',
          recommendation: '密切监测INR',
          source: 'RxNorm',
        },
      ];

      (neo4jService.readQuery as jest.Mock).mockResolvedValueOnce(mockInteractions);

      const result = await findPatientInteractionRisks({
        patientId: 'patient_001',
        orders: sampleOrders,
        includeCrossDepartment: true,
      });

      expect(result.success).toBe(true);
      expect(result.risks.length).toBeGreaterThan(0);
      expect(result.highRiskCount).toBe(1);
    });

    it('should include cross-department risks when requested', async () => {
      const mockInteractions = [
        {
          drug1Id: 'rx_197361',
          drug1Name: '华法林',
          drug2Id: 'rx_197361',
          drug2Name: '阿司匹林',
          interactionId: 'int_001',
          severity: 'high',
          description: '增加出血风险',
          mechanism: '血小板抑制',
          recommendation: '密切监测INR',
          source: 'RxNorm',
        },
      ];

      (neo4jService.readQuery as jest.Mock).mockResolvedValueOnce(mockInteractions);

      const result = await findPatientInteractionRisks({
        patientId: 'patient_001',
        orders: sampleOrders,
        includeCrossDepartment: true,
      });

      expect(result.success).toBe(true);
      expect(result.crossDepartmentRisks).toBeDefined();
      expect(result.crossDepartmentRisks!.length).toBeGreaterThan(0);
    });

    it('should count risks by severity', async () => {
      const mockInteractions = [
        {
          drug1Id: 'rx_197361',
          drug1Name: '华法林',
          drug2Id: 'rx_197361',
          drug2Name: '阿司匹林',
          interactionId: 'int_001',
          severity: 'high',
          description: '高风险',
          source: 'RxNorm',
        },
        {
          drug1Id: 'rx_310965',
          drug1Name: '地高辛',
          drug2Id: 'rx_1049221',
          drug2Name: '胺碘酮',
          interactionId: 'int_002',
          severity: 'moderate',
          description: '中风险',
          source: 'RxNorm',
        },
        {
          drug1Id: 'rx_318742',
          drug1Name: '氯吡格雷',
          drug2Id: 'rx_312916',
          drug2Name: '瑞舒伐他汀',
          interactionId: 'int_003',
          severity: 'low',
          description: '低风险',
          source: 'DrugBank',
        },
      ];

      (neo4jService.readQuery as jest.Mock).mockResolvedValueOnce(mockInteractions);

      const orders: PatientOrder[] = [
        { id: 'o1', patientId: 'p1', drugId: 'rx_197361', drugName: '华法林', department: '心内科' },
        { id: 'o2', patientId: 'p1', drugId: 'rx_197361', drugName: '阿司匹林', department: '神内' },
        { id: 'o3', patientId: 'p1', drugId: 'rx_310965', drugName: '地高辛', department: '心内科' },
        { id: 'o4', patientId: 'p1', drugId: 'rx_1049221', drugName: '胺碘酮', department: '心内科' },
        { id: 'o5', patientId: 'p1', drugId: 'rx_318742', drugName: '氯吡格雷', department: '神内' },
        { id: 'o6', patientId: 'p1', drugId: 'rx_312916', drugName: '瑞舒伐他汀', department: '内分泌' },
      ];

      const result = await findPatientInteractionRisks({
        patientId: 'patient_001',
        orders,
        includeCrossDepartment: false,
      });

      expect(result.success).toBe(true);
      expect(result.highRiskCount).toBe(1);
      expect(result.moderateRiskCount).toBe(1);
      expect(result.lowRiskCount).toBe(1);
    });
  });

  describe('findCrossDepartmentRisks', () => {
    it('should return empty for patient with fewer than 2 orders', async () => {
      const result = await findCrossDepartmentRisks('patient_001', [
        { id: 'o1', patientId: 'p1', drugId: 'rx_001', drugName: '药物A' },
      ]);

      expect(result.success).toBe(true);
      expect(result.risks).toHaveLength(0);
    });

    it('should identify cross-department drug interactions', async () => {
      const mockInteractions = [
        {
          drug1Id: 'rx_197361',
          drug1Name: '华法林',
          drug2Id: 'rx_197361',
          drug2Name: '阿司匹林',
          interactionId: 'int_001',
          severity: 'high',
          description: '增加出血风险',
          source: 'RxNorm',
        },
      ];

      (neo4jService.readQuery as jest.Mock).mockResolvedValueOnce(mockInteractions);

      const orders: PatientOrder[] = [
        { id: 'o1', patientId: 'p1', drugId: 'rx_197361', drugName: '华法林', department: '心内科' },
        { id: 'o2', patientId: 'p1', drugId: 'rx_197361', drugName: '阿司匹林', department: '神经内科' },
      ];

      const result = await findCrossDepartmentRisks('patient_001', orders);

      expect(result.success).toBe(true);
      expect(result.risks.length).toBeGreaterThan(0);
      expect(result.risks[0].departments).toContain('心内科');
      expect(result.risks[0].departments).toContain('神经内科');
    });
  });

  describe('drugExists', () => {
    it('should return true when drug exists', async () => {
      (neo4jService.readQuery as jest.Mock).mockResolvedValueOnce([{ count: 1 }]);

      const result = await drugExists('rx_197361');

      expect(result).toBe(true);
    });

    it('should return false when drug does not exist', async () => {
      (neo4jService.readQuery as jest.Mock).mockResolvedValueOnce([{ count: 0 }]);

      const result = await drugExists('nonexistent');

      expect(result).toBe(false);
    });
  });

  describe('getSeverityDistribution', () => {
    it('should return severity distribution', async () => {
      const mockResults = [
        { severity: 'high', count: 10 },
        { severity: 'moderate', count: 25 },
        { severity: 'low', count: 15 },
      ];

      (neo4jService.readQuery as jest.Mock).mockResolvedValueOnce(mockResults);

      const result = await getSeverityDistribution();

      expect(result.success).toBe(true);
      expect(result.distribution.high).toBe(10);
      expect(result.distribution.moderate).toBe(25);
      expect(result.distribution.low).toBe(15);
    });

    it('should handle empty results', async () => {
      (neo4jService.readQuery as jest.Mock).mockResolvedValueOnce([]);

      const result = await getSeverityDistribution();

      expect(result.success).toBe(true);
      expect(result.distribution.high).toBe(0);
      expect(result.distribution.moderate).toBe(0);
      expect(result.distribution.low).toBe(0);
    });
  });
});
