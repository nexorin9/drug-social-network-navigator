/**
 * Cross-Department Risk Analysis Service
 * Analyzes drug interactions across different hospital departments
 */

import {
  PatientOrder,
  InteractionRisk,
  CrossDepartmentRisk,
  InteractionSeverity,
} from '../types/drug.types';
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
    new winston.transports.File({ filename: 'logs/cross-dept-service.log' }),
  ],
});

// ==================== Types ====================

export interface DepartmentDrugMapping {
  department: string;
  drugs: DrugInfo[];
  drugCount: number;
}

export interface DrugInfo {
  drugId: string;
  drugName: string;
  orderId: string;
  orderDate?: Date;
}

export interface CrossDeptConflictReport {
  patientId?: string;
  totalCrossDeptRisks: number;
  highRiskCount: number;
  moderateRiskCount: number;
  lowRiskCount: number;
  departmentPairs: DepartmentPairRisk[];
  summary: string;
  recommendations: string[];
}

export interface DepartmentPairRisk {
  department1: string;
  department2: string;
  risks: InteractionRisk[];
  severity: InteractionSeverity;
  description: string;
}

export interface CrossDeptAnalysisOptions {
  patientId?: string;
  orders: PatientOrder[];
  risks: InteractionRisk[];
  includeSummary?: boolean;
  includeRecommendations?: boolean;
}

// ==================== Core Functions ====================

/**
 * Build department -> drugs mapping from patient orders
 * Maps each department to the drugs prescribed in that department
 */
export function buildDepartmentDrugMapping(orders: PatientOrder[]): DepartmentDrugMapping[] {
  const departmentMap = new Map<string, DrugInfo[]>();

  for (const order of orders) {
    if (!order.department) {
      logger.warn(`Order ${order.id} missing department information`);
      continue;
    }

    if (!departmentMap.has(order.department)) {
      departmentMap.set(order.department, []);
    }

    const drugInfo: DrugInfo = {
      drugId: order.drugId,
      drugName: order.drugName,
      orderId: order.id,
      orderDate: order.orderDate,
    };

    // Avoid duplicate drugs in same department
    const existingDrugs = departmentMap.get(order.department)!;
    const isDuplicate = existingDrugs.some(
      d => d.drugId === drugInfo.drugId || d.drugName === drugInfo.drugName
    );

    if (!isDuplicate) {
      existingDrugs.push(drugInfo);
    }
  }

  const mappings: DepartmentDrugMapping[] = [];
  departmentMap.forEach((drugs, department) => {
    mappings.push({
      department,
      drugs,
      drugCount: drugs.length,
    });
  });

  // Sort by department name
  mappings.sort((a, b) => a.department.localeCompare(b.department));

  return mappings;
}

/**
 * Find all unique department pairs from orders
 */
export function findDepartmentPairs(orders: PatientOrder[]): string[][] {
  const departments = new Set<string>();

  for (const order of orders) {
    if (order.department) {
      departments.add(order.department);
    }
  }

  const pairs: string[][] = [];
  const deptArray = Array.from(departments).sort();

  for (let i = 0; i < deptArray.length; i++) {
    for (let j = i + 1; j < deptArray.length; j++) {
      pairs.push([deptArray[i], deptArray[j]]);
    }
  }

  return pairs;
}

/**
 * Aggregate risks by involved departments
 * Groups interaction risks by the department pairs they involve
 */
export function aggregateRisksByDepartments(
  risks: InteractionRisk[],
  orders: PatientOrder[]
): CrossDepartmentRisk[] {
  if (risks.length === 0) {
    return [];
  }

  // Build order -> department mapping
  const orderDeptMap = new Map<string, string>();
  for (const order of orders) {
    if (order.department) {
      orderDeptMap.set(order.id, order.department);
    }
  }

  // Group risks by department combination
  const deptRiskMap = new Map<string, InteractionRisk[]>();

  for (const risk of risks) {
    const involvedDepts = new Set<string>();

    for (const order of risk.involvedOrders) {
      const dept = orderDeptMap.get(order.id);
      if (dept) {
        involvedDepts.add(dept);
      }
    }

    if (involvedDepts.size > 1) {
      // Create a key for this department combination
      const deptKey = Array.from(involvedDepts).sort().join('|');

      if (!deptRiskMap.has(deptKey)) {
        deptRiskMap.set(deptKey, []);
      }
      deptRiskMap.get(deptKey)!.push(risk);
    }
  }

  // Convert to CrossDepartmentRisk array
  const crossDeptRisks: CrossDepartmentRisk[] = [];

  deptRiskMap.forEach((deptRisks, deptKey) => {
    const departments = deptKey.split('|');

    // Determine overall severity (highest severity among all risks)
    const severityCounts = { high: 0, moderate: 0, low: 0 };
    for (const risk of deptRisks) {
      severityCounts[risk.riskLevel]++;
    }

    let overallSeverity: InteractionSeverity = 'low';
    if (severityCounts.high > 0) {
      overallSeverity = 'high';
    } else if (severityCounts.moderate > 0) {
      overallSeverity = 'moderate';
    }

    // Generate summary
    const deptNames = departments.join(' 与 ');
    const summary = overallSeverity === 'high'
      ? `🔴 高风险：${deptNames} 之间存在 ${deptRisks.length} 项药物相互作用风险`
      : overallSeverity === 'moderate'
        ? `🟡 中风险：${deptNames} 之间存在 ${deptRisks.length} 项药物相互作用风险`
        : `🟢 低风险：${deptNames} 之间存在 ${deptRisks.length} 项药物相互作用风险`;

    crossDeptRisks.push({
      risks: deptRisks,
      departments,
      severity: overallSeverity,
      summary,
    });
  });

  // Sort by severity (high first)
  crossDeptRisks.sort((a, b) => {
    const severityOrder = { high: 0, moderate: 1, low: 2 };
    return severityOrder[a.severity] - severityOrder[b.severity];
  });

  return crossDeptRisks;
}

/**
 * Generate cross-department conflict report
 * Creates a comprehensive report of all inter-department drug conflicts
 */
export function generateCrossDeptConflictReport(
  options: CrossDeptAnalysisOptions
): CrossDeptConflictReport {
  const { patientId, orders, risks, includeSummary = true, includeRecommendations = true } = options;

  // Build department-drug mapping
  const deptMapping = buildDepartmentDrugMapping(orders);

  // Find department pairs
  const departmentPairs = findDepartmentPairs(orders);

  // Aggregate risks by departments
  const crossDeptRisks = aggregateRisksByDepartments(risks, orders);

  // Count by severity
  const highRiskCount = crossDeptRisks.filter(r => r.severity === 'high').length;
  const moderateRiskCount = crossDeptRisks.filter(r => r.severity === 'moderate').length;
  const lowRiskCount = crossDeptRisks.filter(r => r.severity === 'low').length;

  // Build department pair risks
  const deptPairRisks: DepartmentPairRisk[] = crossDeptRisks.map(cr => {
    const dept1 = cr.departments[0];
    const dept2 = cr.departments[1];

    // Find the drug pair with highest severity in this cross-department interaction
    const highestSeverityRisk = cr.risks.reduce((highest, risk) => {
      const severityOrder = { high: 0, moderate: 1, low: 2 };
      return severityOrder[risk.riskLevel] < severityOrder[highest.riskLevel] ? risk : highest;
    }, cr.risks[0]);

    return {
      department1: dept1,
      department2: dept2,
      risks: cr.risks,
      severity: cr.severity,
      description: `科室间药物相互作用：${highestSeverityRisk.interaction.drug1Name} + ${highestSeverityRisk.interaction.drug2Name}`,
    };
  });

  // Generate summary
  let summary = '';
  if (includeSummary) {
    if (crossDeptRisks.length === 0) {
      summary = '未发现跨科室药物相互作用风险';
    } else {
      const patientInfo = patientId ? `患者 ${patientId}` : '该患者';
      const totalRisks = highRiskCount + moderateRiskCount + lowRiskCount;
      summary = `${patientInfo}涉及 ${departmentPairs.length} 个科室组合，共发现 ${totalRisks} 项跨科室药物相互作用风险（高风险 ${highRiskCount} 项、中风险 ${moderateRiskCount} 项、低风险 ${lowRiskCount} 项）`;
    }
  }

  // Generate recommendations
  const recommendations: string[] = [];
  if (includeRecommendations && crossDeptRisks.length > 0) {
    // High-risk recommendations
    if (highRiskCount > 0) {
      recommendations.push('⚠️ 立即处理高风险跨科室药物相互作用，建议联系相关科室医生进行用药调整');
    }

    // Moderate-risk recommendations
    if (moderateRiskCount > 0) {
      recommendations.push('⚡ 关注中风险跨科室药物相互作用，建议密切监测患者症状');
    }

    // Department-specific recommendations
    const highSeverityDepts = crossDeptRisks
      .filter(r => r.severity === 'high')
      .flatMap(r => r.departments);

    if (highSeverityDepts.length > 0) {
      const uniqueDepts = [...new Set(highSeverityDepts)];
      recommendations.push(`📋 建议重点关注以下科室之间的药物处方协调：${uniqueDepts.join('、')}`);
    }

    // General recommendation
    recommendations.push('📖 建议定期审查患者全院用药情况，及时发现潜在的药物相互作用');
  }

  return {
    patientId,
    totalCrossDeptRisks: crossDeptRisks.length,
    highRiskCount,
    moderateRiskCount,
    lowRiskCount,
    departmentPairs: deptPairRisks,
    summary,
    recommendations,
  };
}

/**
 * Get drugs prescribed in each department for a patient
 */
export function getDepartmentDrugs(orders: PatientOrder[]): Map<string, DrugInfo[]> {
  const result = new Map<string, DrugInfo[]>();

  for (const order of orders) {
    if (!order.department) continue;

    if (!result.has(order.department)) {
      result.set(order.department, []);
    }

    const drugInfo: DrugInfo = {
      drugId: order.drugId,
      drugName: order.drugName,
      orderId: order.id,
      orderDate: order.orderDate,
    };

    const deptDrugs = result.get(order.department)!;
    const isDuplicate = deptDrugs.some(
      d => d.drugId === drugInfo.drugId || d.drugName === drugInfo.drugName
    );

    if (!isDuplicate) {
      deptDrugs.push(drugInfo);
    }
  }

  return result;
}

/**
 * Find drugs that appear in multiple departments
 */
export function findMultiDepartmentDrugs(orders: PatientOrder[]): DrugInfo[] {
  const drugDepartmentMap = new Map<string, Set<string>>();

  for (const order of orders) {
    if (!order.department) continue;

    if (!drugDepartmentMap.has(order.drugId)) {
      drugDepartmentMap.set(order.drugId, new Set());
    }
    drugDepartmentMap.get(order.drugId)!.add(order.department);
  }

  const multiDeptDrugs: DrugInfo[] = [];

  drugDepartmentMap.forEach((depts, drugId) => {
    if (depts.size > 1) {
      // Get the first order for this drug
      const firstOrder = orders.find(o => o.drugId === drugId);
      if (firstOrder) {
        multiDeptDrugs.push({
          drugId: firstOrder.drugId,
          drugName: firstOrder.drugName,
          orderId: firstOrder.id,
          orderDate: firstOrder.orderDate,
        });
      }
    }
  });

  return multiDeptDrugs;
}

/**
 * Calculate cross-department risk score
 * Higher score = more severe cross-department interactions
 */
export function calculateCrossDeptRiskScore(crossDeptRisks: CrossDepartmentRisk[]): number {
  let score = 0;

  for (const risk of crossDeptRisks) {
    switch (risk.severity) {
      case 'high':
        score += 10 * risk.risks.length;
        break;
      case 'moderate':
        score += 5 * risk.risks.length;
        break;
      case 'low':
        score += 1 * risk.risks.length;
        break;
    }

    // Additional weight for more departments involved
    score += risk.departments.length * 2;
  }

  return score;
}

/**
 * Analyze cross-department risk for a patient
 */
export function analyzeCrossDepartmentRisk(
  patientId: string | undefined,
  orders: PatientOrder[],
  risks: InteractionRisk[]
): {
  success: boolean;
  crossDeptRisks: CrossDepartmentRisk[];
  conflictReport: CrossDeptConflictReport;
  deptMapping: DepartmentDrugMapping[];
  multiDeptDrugs: DrugInfo[];
  riskScore: number;
  message?: string;
} {
  try {
    if (orders.length < 2) {
      return {
        success: true,
        crossDeptRisks: [],
        conflictReport: {
          patientId,
          totalCrossDeptRisks: 0,
          highRiskCount: 0,
          moderateRiskCount: 0,
          lowRiskCount: 0,
          departmentPairs: [],
          summary: '患者医嘱不足2条，无需进行跨科室分析',
          recommendations: [],
        },
        deptMapping: [],
        multiDeptDrugs: [],
        riskScore: 0,
        message: 'Patient has fewer than 2 orders',
      };
    }

    // Build department-drug mapping
    const deptMapping = buildDepartmentDrugMapping(orders);

    // Find multi-department drugs
    const multiDeptDrugs = findMultiDepartmentDrugs(orders);

    // Aggregate risks by departments
    const crossDeptRisks = aggregateRisksByDepartments(risks, orders);

    // Generate conflict report
    const conflictReport = generateCrossDeptConflictReport({
      patientId,
      orders,
      risks,
      includeSummary: true,
      includeRecommendations: true,
    });

    // Calculate risk score
    const riskScore = calculateCrossDeptRiskScore(crossDeptRisks);

    logger.info(
      `Cross-department analysis for patient ${patientId}: ` +
      `${crossDeptRisks.length} cross-dept risks, risk score: ${riskScore}`
    );

    return {
      success: true,
      crossDeptRisks,
      conflictReport,
      deptMapping,
      multiDeptDrugs,
      riskScore,
    };
  } catch (error) {
    logger.error(`Error analyzing cross-department risk:`, error);
    return {
      success: false,
      crossDeptRisks: [],
      conflictReport: {
        patientId,
        totalCrossDeptRisks: 0,
        highRiskCount: 0,
        moderateRiskCount: 0,
        lowRiskCount: 0,
        departmentPairs: [],
        summary: '',
        recommendations: [],
      },
      deptMapping: [],
      multiDeptDrugs: [],
      riskScore: 0,
      message: `Error analyzing cross-department risk: ${error}`,
    };
  }
}

// ==================== Test Function ====================

/**
 * Test the cross-department service
 */
export function testCrossDeptService(): void {
  logger.info('Testing Cross-Department Service...\n');

  // Create sample patient orders
  const sampleOrders: PatientOrder[] = [
    {
      id: 'order_001',
      patientId: 'patient_001',
      drugId: 'rx_197361',
      drugName: '华法林',
      dosage: '5mg',
      frequency: 'QD',
      department: '心内科',
      prescriber: '李医生',
      orderDate: new Date('2024-01-15'),
    },
    {
      id: 'order_002',
      patientId: 'patient_001',
      drugId: 'rx_310965',
      drugName: '阿司匹林',
      dosage: '100mg',
      frequency: 'QD',
      department: '神经内科',
      prescriber: '王医生',
      orderDate: new Date('2024-01-15'),
    },
    {
      id: 'order_003',
      patientId: 'patient_001',
      drugId: 'rx_1049221',
      drugName: '胺碘酮',
      dosage: '200mg',
      frequency: 'BID',
      department: '心内科',
      prescriber: '李医生',
      orderDate: new Date('2024-01-20'),
    },
    {
      id: 'order_004',
      patientId: 'patient_001',
      drugId: 'rx_318742',
      drugName: '布洛芬',
      dosage: '300mg',
      frequency: 'TID',
      department: '骨科',
      prescriber: '赵医生',
      orderDate: new Date('2024-01-18'),
    },
    {
      id: 'order_005',
      patientId: 'patient_001',
      drugId: 'rx_318742',
      drugName: '奥美拉唑',
      dosage: '20mg',
      frequency: 'QD',
      department: '消化内科',
      prescriber: '周医生',
      orderDate: new Date('2024-01-12'),
    },
  ];

  // Create sample risks
  const sampleRisks: InteractionRisk[] = [
    {
      interaction: {
        id: 'int_001',
        drug1Id: 'rx_197361',
        drug1Name: '华法林',
        drug2Id: 'rx_310965',
        drug2Name: '阿司匹林',
        severity: 'high',
        description: '增加出血风险',
      },
      involvedOrders: [sampleOrders[0], sampleOrders[1]],
      riskLevel: 'high',
      description: '增加出血风险',
    },
    {
      interaction: {
        id: 'int_002',
        drug1Id: 'rx_318742',
        drug1Name: '布洛芬',
        drug2Id: 'rx_197361',
        drug2Name: '华法林',
        severity: 'moderate',
        description: '布洛芬增强华法林抗凝效果',
      },
      involvedOrders: [sampleOrders[3], sampleOrders[0]],
      riskLevel: 'moderate',
      description: '布洛芬增强华法林抗凝效果',
    },
  ];

  // Test department-drug mapping
  console.log('--- Testing buildDepartmentDrugMapping ---');
  const deptMapping = buildDepartmentDrugMapping(sampleOrders);
  console.log('Department mapping:', deptMapping);
  console.log();

  // Test department pairs
  console.log('--- Testing findDepartmentPairs ---');
  const deptPairs = findDepartmentPairs(sampleOrders);
  console.log('Department pairs:', deptPairs);
  console.log();

  // Test multi-department drugs
  console.log('--- Testing findMultiDepartmentDrugs ---');
  const multiDeptDrugs = findMultiDepartmentDrugs(sampleOrders);
  console.log('Multi-department drugs:', multiDeptDrugs);
  console.log();

  // Test risk aggregation
  console.log('--- Testing aggregateRisksByDepartments ---');
  const crossDeptRisks = aggregateRisksByDepartments(sampleRisks, sampleOrders);
  console.log('Cross-dept risks:', crossDeptRisks);
  console.log();

  // Test conflict report
  console.log('--- Testing generateCrossDeptConflictReport ---');
  const conflictReport = generateCrossDeptConflictReport({
    patientId: 'patient_001',
    orders: sampleOrders,
    risks: sampleRisks,
  });
  console.log('Conflict report:', JSON.stringify(conflictReport, null, 2));
  console.log();

  // Test full analysis
  console.log('--- Testing analyzeCrossDepartmentRisk ---');
  const analysis = analyzeCrossDepartmentRisk('patient_001', sampleOrders, sampleRisks);
  console.log('Analysis success:', analysis.success);
  console.log('Risk score:', analysis.riskScore);
  console.log('Cross-dept risks count:', analysis.crossDeptRisks.length);
  console.log();

  logger.info('Cross-Department Service Test Complete');
}
