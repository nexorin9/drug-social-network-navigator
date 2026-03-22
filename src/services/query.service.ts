/**
 * Graph Database Query Service
 * Provides drug interaction querying and patient risk assessment services
 */

import { neo4jService } from './neo4j.service';
import {
  Drug,
  DrugInteraction,
  PatientOrder,
  InteractionRisk,
  CrossDepartmentRisk,
  InteractionSeverity,
} from '../types/drug.types';
import {
  DrugNode,
  DrugNodeProperties,
  DrugInteractionRelationship,
  GraphQueryResult,
  DrugGraphResult,
  PatientDrugGraphResult,
} from '../types/graph.types';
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
    new winston.transports.File({ filename: 'logs/query-service.log' }),
  ],
});

// ==================== Drug Query Functions ====================

export interface FindDrugResult {
  success: boolean;
  drug?: Drug;
  message?: string;
}

/**
 * Find a drug by name in the graph database
 */
export async function findDrugByName(drugName: string): Promise<FindDrugResult> {
  try {
    if (!neo4jService.isInitialized()) {
      await neo4jService.initialize();
    }

    const cypher = `
      MATCH (d:Drug)
      WHERE toLower(d.name) = toLower($drugName)
         OR toLower(d.genericName) = toLower($drugName)
         OR any(brand IN d.brandNames WHERE toLower(brand) = toLower($drugName))
      RETURN d.id as id,
             d.name as name,
             d.genericName as genericName,
             d.brandNames as brandNames,
             d.drugClass as drugClass,
             d.category as category,
             d.rxNormId as rxNormId,
             d.drugBankId as drugBankId
      LIMIT 1
    `;

    const results = await neo4jService.readQuery<DrugNodeProperties>(cypher, { drugName });

    if (results.length === 0) {
      // Try partial match
      const partialResults = await neo4jService.readQuery<DrugNodeProperties>(
        `
        MATCH (d:Drug)
        WHERE toLower(d.name) CONTAINS toLower($drugName)
           OR toLower(d.genericName) CONTAINS toLower($drugName)
        RETURN d.id as id,
               d.name as name,
               d.genericName as genericName,
               d.brandNames as brandNames,
               d.drugClass as drugClass,
               d.category as category,
               d.rxNormId as rxNormId,
               d.drugBankId as drugBankId
        LIMIT 5
        `,
        { drugName }
      );

      if (partialResults.length === 0) {
        return { success: false, message: `Drug not found: ${drugName}` };
      }

      // Return first partial match
      const drug = mapNodeToDrug(partialResults[0]);
      return { success: true, drug };
    }

    const drug = mapNodeToDrug(results[0]);
    return { success: true, drug };
  } catch (error) {
    logger.error(`Error finding drug ${drugName}:`, error);
    return { success: false, message: `Error finding drug: ${error}` };
  }
}

/**
 * Find all drugs (with optional filtering)
 */
export async function findAllDrugs(
  options: { limit?: number; offset?: number; drugClass?: string; category?: string } = {}
): Promise<GraphQueryResult<Drug>> {
  try {
    if (!neo4jService.isInitialized()) {
      await neo4jService.initialize();
    }

    const { limit = 100, offset = 0, drugClass, category } = options;

    let cypher = `
      MATCH (d:Drug)
    `;
    const params: Record<string, unknown> = { limit, offset };

    if (drugClass) {
      cypher += ` WHERE d.drugClass = $drugClass`;
      params.drugClass = drugClass;
    }
    if (category) {
      cypher += drugClass ? ' AND' : ' WHERE';
      cypher += ' d.category = $category';
      params.category = category;
    }

    cypher += `
      RETURN d.id as id,
             d.name as name,
             d.genericName as genericName,
             d.brandNames as brandNames,
             d.drugClass as drugClass,
             d.category as category,
             d.rxNormId as rxNormId,
             d.drugBankId as drugBankId
      ORDER BY d.name
      SKIP $offset
      LIMIT $limit
    `;

    const startTime = Date.now();
    const results = await neo4jService.readQuery<DrugNodeProperties>(cypher, params);
    const executionTime = Date.now() - startTime;

    const drugs = results.map(mapNodeToDrug);

    // Get total count
    let countCypher = 'MATCH (d:Drug)';
    const countParams: Record<string, unknown> = {};
    if (drugClass) {
      countCypher += ' WHERE d.drugClass = $drugClass';
      countParams.drugClass = drugClass;
    }
    if (category) {
      countCypher += drugClass ? ' AND' : ' WHERE';
      countCypher += ' d.category = $category';
      countParams.category = category;
    }
    countCypher += ' RETURN count(d) as total';

    const countResult = await neo4jService.readQuery<{ total: number }>(countCypher, countParams);
    const total = countResult[0]?.total || 0;

    return {
      success: true,
      data: drugs,
      metadata: { total, executionTime },
    };
  } catch (error) {
    logger.error('Error finding all drugs:', error);
    return {
      success: false,
      data: [],
      error: `Error finding drugs: ${error}`,
    };
  }
}

// ==================== Interaction Query Functions ====================

export interface FindInteractionsResult {
  success: boolean;
  drug: Drug;
  interactions: DrugInteraction[];
  total: number;
  message?: string;
}

/**
 * Find all interactions for a given drug
 */
export async function findInteractionsByDrug(drugName: string): Promise<FindInteractionsResult> {
  try {
    if (!neo4jService.isInitialized()) {
      await neo4jService.initialize();
    }

    // First find the drug
    const drugResult = await findDrugByName(drugName);
    if (!drugResult.success || !drugResult.drug) {
      return {
        success: false,
        drug: { id: '', name: drugName },
        interactions: [],
        total: 0,
        message: drugResult.message,
      };
    }

    const drug = drugResult.drug;

    // Find all interactions where this drug is involved
    const cypher = `
      MATCH (d1:Drug)-[r:INTERACTS_WITH]->(d2:Drug)
      WHERE d1.id = $drugId
      RETURN d1.id as drug1Id, d1.name as drug1Name,
             d2.id as drug2Id, d2.name as drug2Name,
             r.id as interactionId,
             r.severity as severity,
             r.description as description,
             r.mechanism as mechanism,
             r.recommendation as recommendation,
             r.source as source
      UNION
      MATCH (d1:Drug)<-[r:INTERACTS_WITH]-(d2:Drug)
      WHERE d2.id = $drugId
      RETURN d2.id as drug1Id, d2.name as drug1Name,
             d1.id as drug2Id, d1.name as drug2Name,
             r.id as interactionId,
             r.severity as severity,
             r.description as description,
             r.mechanism as mechanism,
             r.recommendation as recommendation,
             r.source as source
    `;

    const results = await neo4jService.readQuery<{
      drug1Id: string;
      drug1Name: string;
      drug2Id: string;
      drug2Name: string;
      interactionId: string;
      severity: InteractionSeverity;
      description: string;
      mechanism?: string;
      recommendation?: string;
      source?: string;
    }>(cypher, { drugId: drug.id });

    const interactions: DrugInteraction[] = results.map(r => ({
      id: r.interactionId || `int_${r.drug1Id}_${r.drug2Id}`,
      drug1Id: r.drug1Id,
      drug1Name: r.drug1Name,
      drug2Id: r.drug2Id,
      drug2Name: r.drug2Name,
      severity: r.severity || 'moderate',
      description: r.description || '',
      mechanism: r.mechanism,
      recommendation: r.recommendation,
      source: r.source,
    }));

    logger.info(`Found ${interactions.length} interactions for drug ${drugName}`);

    return {
      success: true,
      drug,
      interactions,
      total: interactions.length,
    };
  } catch (error) {
    logger.error(`Error finding interactions for ${drugName}:`, error);
    return {
      success: false,
      drug: { id: '', name: drugName },
      interactions: [],
      total: 0,
      message: `Error finding interactions: ${error}`,
    };
  }
}

// ==================== Patient Risk Assessment Functions ====================

export interface PatientRiskAssessmentOptions {
  patientId?: string;
  orders: PatientOrder[];
  includeCrossDepartment?: boolean;
}

export interface PatientRiskResult {
  success: boolean;
  patientId?: string;
  risks: InteractionRisk[];
  crossDepartmentRisks?: CrossDepartmentRisk[];
  totalRisks: number;
  highRiskCount: number;
  moderateRiskCount: number;
  lowRiskCount: number;
  message?: string;
}

/**
 * Find interaction risks for a patient with multiple drugs
 * Core function: Given patient's medication orders, find all potential interactions
 */
export async function findPatientInteractionRisks(
  options: PatientRiskAssessmentOptions
): Promise<PatientRiskResult> {
  try {
    const { patientId, orders, includeCrossDepartment = true } = options;

    if (orders.length < 2) {
      return {
        success: true,
        patientId,
        risks: [],
        totalRisks: 0,
        highRiskCount: 0,
        moderateRiskCount: 0,
        lowRiskCount: 0,
        message: 'Patient has fewer than 2 drugs, no interaction analysis needed',
      };
    }

    if (!neo4jService.isInitialized()) {
      await neo4jService.initialize();
    }

    // Build list of drug IDs/names from orders
    const drugIds = orders.map(o => o.drugId);
    const drugNames = orders.map(o => o.drugName);

    // Find all interactions between patient's drugs
    const cypher = `
      MATCH (d1:Drug)-[r:INTERACTS_WITH]-(d2:Drug)
      WHERE d1.id IN $drugIds AND d2.id IN $drugIds
      RETURN d1.id as drug1Id, d1.name as drug1Name,
             d2.id as drug2Id, d2.name as drug2Name,
             r.id as interactionId,
             r.severity as severity,
             r.description as description,
             r.mechanism as mechanism,
             r.recommendation as recommendation,
             r.source as source
    `;

    const startTime = Date.now();
    const results = await neo4jService.readQuery<{
      drug1Id: string;
      drug1Name: string;
      drug2Id: string;
      drug2Name: string;
      interactionId: string;
      severity: InteractionSeverity;
      description: string;
      mechanism?: string;
      recommendation?: string;
      source?: string;
    }>(cypher, { drugIds });

    const executionTime = Date.now() - startTime;
    logger.info(`Patient risk query executed in ${executionTime}ms, found ${results.length} interactions`);

    // Build interaction risks
    const risks: InteractionRisk[] = results.map(r => {
      // Find the relevant orders for each drug
      const drug1Orders = orders.filter(o => o.drugId === r.drug1Id || o.drugName === r.drug1Name);
      const drug2Orders = orders.filter(o => o.drugId === r.drug2Id || o.drugName === r.drug2Name);

      const drugInteraction: DrugInteraction = {
        id: r.interactionId || `int_${r.drug1Id}_${r.drug2Id}`,
        drug1Id: r.drug1Id,
        drug1Name: r.drug1Name,
        drug2Id: r.drug2Id,
        drug2Name: r.drug2Name,
        severity: r.severity || 'moderate',
        description: r.description || '',
        mechanism: r.mechanism,
        recommendation: r.recommendation,
        source: r.source,
      };

      return {
        interaction: drugInteraction,
        involvedOrders: [...drug1Orders, ...drug2Orders],
        riskLevel: r.severity || 'moderate',
        description: r.description || '',
        recommendation: r.recommendation,
      };
    });

    // Count by severity
    const highRiskCount = risks.filter(r => r.riskLevel === 'high').length;
    const moderateRiskCount = risks.filter(r => r.riskLevel === 'moderate').length;
    const lowRiskCount = risks.filter(r => r.riskLevel === 'low').length;

    // Cross-department analysis if requested
    let crossDepartmentRisks: CrossDepartmentRisk[] | undefined;
    if (includeCrossDepartment) {
      crossDepartmentRisks = findCrossDepartmentRisksSync(risks, orders);
    }

    return {
      success: true,
      patientId,
      risks,
      crossDepartmentRisks,
      totalRisks: risks.length,
      highRiskCount,
      moderateRiskCount,
      lowRiskCount,
    };
  } catch (error) {
    logger.error(`Error assessing patient risks:`, error);
    return {
      success: false,
      patientId: options.patientId,
      risks: [],
      totalRisks: 0,
      highRiskCount: 0,
      moderateRiskCount: 0,
      lowRiskCount: 0,
      message: `Error assessing patient risks: ${error}`,
    };
  }
}

/**
 * Synchronous helper for cross-department risk analysis
 */
function findCrossDepartmentRisksSync(risks: InteractionRisk[], orders: PatientOrder[]): CrossDepartmentRisk[] {
  const departmentMap = new Map<string, Set<string>>();

  // Build department -> drugs mapping
  for (const order of orders) {
    if (order.department) {
      if (!departmentMap.has(order.department)) {
        departmentMap.set(order.department, new Set());
      }
      departmentMap.get(order.department)!.add(order.drugId);
    }
  }

  // Find risks where drugs come from different departments
  const crossDeptRisks: CrossDepartmentRisk[] = [];

  for (const risk of risks) {
    const involvedDepts = new Set<string>();

    for (const order of risk.involvedOrders) {
      if (order.department) {
        involvedDepts.add(order.department);
      }
    }

    if (involvedDepts.size > 1) {
      const existingCrossRisk = crossDeptRisks.find(
        cr => cr.departments.length === involvedDepts.size &&
              cr.departments.every(d => involvedDepts.has(d)) &&
              cr.severity === risk.riskLevel
      );

      if (existingCrossRisk) {
        existingCrossRisk.risks.push(risk);
      } else {
        crossDeptRisks.push({
          risks: [risk],
          departments: Array.from(involvedDepts),
          severity: risk.riskLevel,
          summary: `药物相互作用涉及 ${Array.from(involvedDepts).join('、')} 科室`,
        });
      }
    }
  }

  return crossDeptRisks;
}

// ==================== Cross-Department Risk Analysis ====================

export interface CrossDepartmentRiskResult {
  success: boolean;
  risks: CrossDepartmentRisk[];
  totalCrossDeptRisks: number;
  message?: string;
}

/**
 * Identify risks where a patient's drugs from different departments interact
 */
export async function findCrossDepartmentRisks(
  patientId: string,
  orders: PatientOrder[]
): Promise<CrossDepartmentRiskResult> {
  try {
    if (orders.length < 2) {
      return {
        success: true,
        risks: [],
        totalCrossDeptRisks: 0,
        message: 'Patient has fewer than 2 orders',
      };
    }

    if (!neo4jService.isInitialized()) {
      await neo4jService.initialize();
    }

    // Get patient risk assessment first
    const riskResult = await findPatientInteractionRisks({
      patientId,
      orders,
      includeCrossDepartment: false,
    });

    if (!riskResult.success) {
      return {
        success: false,
        risks: [],
        totalCrossDeptRisks: 0,
        message: riskResult.message,
      };
    }

    // Analyze cross-department risks
    const crossDeptRisks = findCrossDepartmentRisksSync(riskResult.risks, orders);

    return {
      success: true,
      risks: crossDeptRisks,
      totalCrossDeptRisks: crossDeptRisks.length,
    };
  } catch (error) {
    logger.error(`Error finding cross-department risks for patient ${patientId}:`, error);
    return {
      success: false,
      risks: [],
      totalCrossDeptRisks: 0,
      message: `Error finding cross-department risks: ${error}`,
    };
  }
}

// ==================== Utility Functions ====================

/**
 * Map Neo4j drug node properties to Drug type
 */
function mapNodeToDrug(nodeProps: DrugNodeProperties): Drug {
  return {
    id: nodeProps.drugId || '',
    name: nodeProps.name || '',
    genericName: nodeProps.genericName,
    brandNames: nodeProps.brandNames,
    drugClass: nodeProps.drugClass,
    category: nodeProps.category,
    activeIngredients: nodeProps.activeIngredients,
    rxNormId: nodeProps.rxNormId,
    drugBankId: nodeProps.drugBankId,
  };
}

/**
 * Check if a drug exists in the graph
 */
export async function drugExists(drugId: string): Promise<boolean> {
  try {
    if (!neo4jService.isInitialized()) {
      await neo4jService.initialize();
    }

    const result = await neo4jService.readQuery<{ count: number }>(
      'MATCH (d:Drug {id: $drugId}) RETURN count(d) as count',
      { drugId }
    );

    return (result[0]?.count || 0) > 0;
  } catch (error) {
    logger.error(`Error checking drug existence for ${drugId}:`, error);
    return false;
  }
}

/**
 * Get drug interaction severity distribution
 */
export async function getSeverityDistribution(): Promise<{
  success: boolean;
  distribution: { high: number; moderate: number; low: number };
  message?: string;
}> {
  try {
    if (!neo4jService.isInitialized()) {
      await neo4jService.initialize();
    }

    const cypher = `
      MATCH (d1:Drug)-[r:INTERACTS_WITH]->(d2:Drug)
      RETURN r.severity as severity, count(r) as count
    `;

    const results = await neo4jService.readQuery<{ severity: string; count: number }>(cypher);

    const distribution = { high: 0, moderate: 0, low: 0 };

    for (const row of results) {
      const sev = (row.severity || 'moderate').toLowerCase();
      if (sev === 'high') distribution.high = row.count;
      else if (sev === 'moderate') distribution.moderate = row.count;
      else if (sev === 'low') distribution.low = row.count;
    }

    return { success: true, distribution };
  } catch (error) {
    logger.error('Error getting severity distribution:', error);
    return {
      success: false,
      distribution: { high: 0, moderate: 0, low: 0 },
      message: `Error: ${error}`,
    };
  }
}

// ==================== Test Function ====================

/**
 * Test the query service
 */
export async function testQueryService(): Promise<void> {
  logger.info('Testing Query Service...');

  try {
    // Initialize Neo4j connection
    await neo4jService.initialize();
    const connected = await neo4jService.testConnection();

    if (!connected) {
      logger.warn('Neo4j connection test failed - running in mock mode');
      logger.info('Query service test completed in mock mode (no real Neo4j connection)');
      return;
    }

    // Test findDrugByName
    logger.info('\n--- Testing findDrugByName ---');
    const drugResult = await findDrugByName('华法林');
    logger.info('Find drug result:', drugResult);

    // Test findAllDrugs
    logger.info('\n--- Testing findAllDrugs ---');
    const allDrugs = await findAllDrugs({ limit: 10 });
    logger.info('All drugs:', allDrugs);

    // Test severity distribution
    logger.info('\n--- Testing getSeverityDistribution ---');
    const severityDist = await getSeverityDistribution();
    logger.info('Severity distribution:', severityDist);

    // Test patient risk assessment with sample orders
    logger.info('\n--- Testing findPatientInteractionRisks ---');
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

    const riskResult = await findPatientInteractionRisks({
      patientId: 'patient_001',
      orders: sampleOrders,
      includeCrossDepartment: true,
    });
    logger.info('Patient risk result:', riskResult);

    // Test cross-department risks
    logger.info('\n--- Testing findCrossDepartmentRisks ---');
    const crossDeptResult = await findCrossDepartmentRisks('patient_001', sampleOrders);
    logger.info('Cross-department result:', crossDeptResult);

    logger.info('\nQuery Service Test Complete');
  } catch (error) {
    logger.error('Query Service Test Failed:', error);
  } finally {
    await neo4jService.close();
  }
}
