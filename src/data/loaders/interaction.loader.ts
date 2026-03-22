/**
 * Drug Interaction Data Loader
 * Loads drug interaction data from CSV and JSON formats (RxNorm and DrugBank formats)
 */

import * as fs from 'fs';
import * as path from 'path';
import { DrugInteraction, InteractionSeverity } from '../../types/drug.types';

export interface InteractionLoaderOptions {
  format: 'csv' | 'json';
  source: 'rxnorm' | 'drugbank' | 'custom';
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Parse CSV format drug interaction data
 * Expected CSV format: drug1,drug1_name,drug2,drug2_name,severity,description,mechanism,recommendation,source
 */
export function parseCSV(content: string): DrugInteraction[] {
  const lines = content.trim().split('\n');
  if (lines.length < 2) {
    return [];
  }

  const headers = lines[0].toLowerCase().split(',').map(h => h.trim());
  const interactions: DrugInteraction[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    if (values.length < 5) continue;

    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = values[index] || '';
    });

    const severity = normalizeSeverity(record.severity || record.severity_level || '');
    if (!isValidSeverity(severity)) {
      console.warn(`Warning: Invalid severity "${record.severity}" at line ${i + 1}, skipping`);
      continue;
    }

    interactions.push({
      id: record.id || `interaction_${i}`,
      drug1Id: record.drug1_id || record.drug1 || '',
      drug1Name: record.drug1_name || record.drug1 || '',
      drug2Id: record.drug2_id || record.drug2 || '',
      drug2Name: record.drug2_name || record.drug2 || '',
      severity,
      description: record.description || '',
      mechanism: record.mechanism || undefined,
      recommendation: record.recommendation || record.management || undefined,
      source: record.source || record.datasource || undefined,
    });
  }

  return interactions;
}

/**
 * Parse CSV line handling quoted values
 */
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result;
}

/**
 * Parse JSON format drug interaction data
 * Supports RxNorm and DrugBank formats
 */
export function parseJSON(content: string, source: 'rxnorm' | 'drugbank' | 'custom' = 'custom'): DrugInteraction[] {
  const data = JSON.parse(content);

  if (Array.isArray(data)) {
    return parseJSONArray(data, source);
  }

  if (data.interactions && Array.isArray(data.interactions)) {
    return parseJSONArray(data.interactions, source);
  }

  if (data.results && Array.isArray(data.results)) {
    return parseRxNormResults(data.results);
  }

  throw new Error('Unrecognized JSON format');
}

function parseJSONArray(arr: any[], source: 'rxnorm' | 'drugbank' | 'custom'): DrugInteraction[] {
  return arr
    .map((item, index) => {
      try {
        return parseJSONItem(item, source, index);
      } catch (e) {
        console.warn(`Warning: Failed to parse item at index ${index}:`, e);
        return null;
      }
    })
    .filter((item): item is DrugInteraction => item !== null);
}

function parseJSONItem(item: any, source: 'rxnorm' | 'drugbank' | 'custom', index: number): DrugInteraction {
  switch (source) {
    case 'rxnorm':
      return parseRxNormItem(item, index);
    case 'drugbank':
      return parseDrugBankItem(item, index);
    default:
      return parseCustomJSONItem(item, index);
  }
}

function parseRxNormItem(item: any, index: number): DrugInteraction {
  const drug1 = item.drug1 || item.drug || item.concept || {};
  const drug2 = item.drug2 || item.interactingDrug || {};

  return {
    id: item.id || `rxnorm_${index}`,
    drug1Id: drug1.rxcui || drug1.id || '',
    drug1Name: drug1.name || drug1.string || '',
    drug2Id: drug2.rxcui || drug2.id || '',
    drug2Name: drug2.name || drug2.string || '',
    severity: normalizeSeverity(item.severity || item.severity_level || 'moderate'),
    description: item.description || item.descriptionText || '',
    mechanism: item.mechanism || item.mechanismDesc || undefined,
    recommendation: item.management || item.recommendation || undefined,
    source: 'RxNorm',
  };
}

function parseDrugBankItem(item: any, index: number): DrugInteraction {
  const drug1 = item.drug || item.drug1 || {};
  const drug2 = item.interactingDrug || item.drug2 || {};

  return {
    id: item.id || `drugbank_${index}`,
    drug1Id: drug1.drugbank_id || drug1.id || '',
    drug1Name: drug1.name || drug1.title || '',
    drug2Id: drug2.drugbank_id || drug2.id || '',
    drug2Name: drug2.name || drug2.title || '',
    severity: normalizeSeverity(item.severity || item.severityLevel || 'moderate'),
    description: item.description || item.descriptionText || '',
    mechanism: item.mechanism || item.mechanismDescription || undefined,
    recommendation: item.management || item.managementDescription || undefined,
    source: 'DrugBank',
  };
}

function parseCustomJSONItem(item: any, index: number): DrugInteraction {
  return {
    id: item.id || `custom_${index}`,
    drug1Id: item.drug1Id || item.drug1_id || item.drug1?.id || '',
    drug1Name: item.drug1Name || item.drug1_name || item.drug1?.name || '',
    drug2Id: item.drug2Id || item.drug2_id || item.drug2?.id || '',
    drug2Name: item.drug2Name || item.drug2_name || item.drug2?.name || '',
    severity: normalizeSeverity(item.severity || 'moderate'),
    description: item.description || item.desc || '',
    mechanism: item.mechanism || undefined,
    recommendation: item.recommendation || undefined,
    source: item.source || 'Custom',
  };
}

function parseRxNormResults(results: any[]): DrugInteraction[] {
  return results.map((result, index) => {
    const interactionPair = result.interactionPair || result;

    const drug1 = interactionPair.drug1 || interactionPair.concept || {};
    const drug2 = interactionPair.drug2 || {};

    return {
      id: `rxnorm_${index}`,
      drug1Id: drug1.rxcui || '',
      drug1Name: drug1.name || drug1.string || '',
      drug2Id: drug2.rxcui || '',
      drug2Name: drug2.name || '',
      severity: normalizeSeverity(interactionPair.severity || 'moderate'),
      description: interactionPair.description || interactionPair.descriptionText || '',
      mechanism: interactionPair.mechanism || undefined,
      recommendation: interactionPair.management || undefined,
      source: 'RxNorm',
    };
  });
}

/**
 * Normalize severity string to standard format
 */
export function normalizeSeverity(severity: string): InteractionSeverity {
  const s = severity.toLowerCase().trim();

  if (s.includes('high') || s.includes('severe') || s.includes('major') || s.includes('critical')) {
    return 'high';
  }
  if (s.includes('moderate') || s.includes('medium') || s.includes('intermediate')) {
    return 'moderate';
  }
  if (s.includes('low') || s.includes('minor') || s.includes('mild') || s.includes('small')) {
    return 'low';
  }

  return 'moderate';
}

/**
 * Validate severity string
 */
function isValidSeverity(severity: string): severity is InteractionSeverity {
  return ['high', 'moderate', 'low'].includes(severity);
}

/**
 * Validate loaded interaction data
 */
export function validateInteractions(interactions: DrugInteraction[]): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (interactions.length === 0) {
    errors.push('No interactions found in data');
    return { valid: false, errors, warnings };
  }

  const seenIds = new Set<string>();

  interactions.forEach((interaction, index) => {
    if (!interaction.id) {
      errors.push(`Interaction at index ${index} missing id`);
    } else if (seenIds.has(interaction.id)) {
      errors.push(`Duplicate interaction id: ${interaction.id}`);
    } else {
      seenIds.add(interaction.id);
    }

    if (!interaction.drug1Name && !interaction.drug1Id) {
      errors.push(`Interaction ${interaction.id || index}: missing drug1 identifier`);
    }

    if (!interaction.drug2Name && !interaction.drug2Id) {
      errors.push(`Interaction ${interaction.id || index}: missing drug2 identifier`);
    }

    if (interaction.drug1Name && interaction.drug2Name &&
        interaction.drug1Name.toLowerCase() === interaction.drug2Name.toLowerCase()) {
      warnings.push(`Interaction ${interaction.id}: drug1 and drug2 are the same (${interaction.drug1Name})`);
    }

    if (!interaction.description) {
      warnings.push(`Interaction ${interaction.id || index}: missing description`);
    }

    if (!isValidSeverity(interaction.severity)) {
      errors.push(`Interaction ${interaction.id || index}: invalid severity "${interaction.severity}"`);
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Load interaction data from file
 */
export function loadInteractionsFromFile(
  filePath: string,
  options?: Partial<InteractionLoaderOptions>
): DrugInteraction[] {
  const ext = path.extname(filePath).toLowerCase();
  const content = fs.readFileSync(filePath, 'utf-8');

  const format: 'csv' | 'json' = options?.format || (ext === '.json' ? 'json' : 'csv');
  const source = options?.source || 'custom';

  let interactions: DrugInteraction[];

  if (format === 'json') {
    interactions = parseJSON(content, source);
  } else {
    interactions = parseCSV(content);
  }

  return interactions;
}

/**
 * Save interactions to CSV file
 */
export function saveInteractionsToCSV(interactions: DrugInteraction[], filePath: string): void {
  const headers = [
    'id', 'drug1_id', 'drug1_name', 'drug2_id', 'drug2_name',
    'severity', 'description', 'mechanism', 'recommendation', 'source'
  ];

  const lines = [headers.join(',')];

  interactions.forEach(i => {
    const row = [
      escapeCSV(i.id),
      escapeCSV(i.drug1Id),
      escapeCSV(i.drug1Name),
      escapeCSV(i.drug2Id),
      escapeCSV(i.drug2Name),
      escapeCSV(i.severity),
      escapeCSV(i.description),
      escapeCSV(i.mechanism || ''),
      escapeCSV(i.recommendation || ''),
      escapeCSV(i.source || ''),
    ];
    lines.push(row.join(','));
  });

  fs.writeFileSync(filePath, lines.join('\n'), 'utf-8');
}

/**
 * Save interactions to JSON file
 */
export function saveInteractionsToJSON(interactions: DrugInteraction[], filePath: string): void {
  fs.writeFileSync(filePath, JSON.stringify(interactions, null, 2), 'utf-8');
}

/**
 * Escape CSV value
 */
function escapeCSV(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Create sample interaction data for testing
 */
export function createSampleInteractions(): DrugInteraction[] {
  return [
    {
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
    },
    {
      id: 'int_002',
      drug1Id: 'rx_310965',
      drug1Name: '地高辛',
      drug2Id: 'rx_1049221',
      drug2Name: '胺碘酮',
      severity: 'high',
      description: '胺碘酮增加地高辛血药浓度，可能导致地高辛中毒',
      mechanism: '胺碘酮抑制地高辛的肾脏排泄和胆汁排泄',
      recommendation: '合用时地高辛剂量减半，密切监测血药浓度',
      source: 'RxNorm',
    },
    {
      id: 'int_003',
      drug1Id: 'rx_1049221',
      drug1Name: '胺碘酮',
      drug2Id: 'rx_756001',
      drug2Name: '辛伐他汀',
      severity: 'moderate',
      description: '胺碘酮可能增加辛伐他汀引起的肌病风险',
      mechanism: '两者均经CYP3A4代谢，存在代谢竞争',
      recommendation: '监测肌酸激酶和肌肉症状',
      source: 'RxNorm',
    },
    {
      id: 'int_004',
      drug1Id: 'rx_318742',
      drug1Name: '氯吡格雷',
      drug2Id: 'rx_310965',
      drug2Name: '奥美拉唑',
      severity: 'moderate',
      description: '奥美拉唑可能降低氯吡格雷的抗血小板效果',
      mechanism: '奥美拉唑抑制CYP2C19，影响氯吡格雷活化',
      recommendation: '考虑使用其他PPI如泮托拉唑',
      source: 'DrugBank',
    },
    {
      id: 'int_005',
      drug1Id: 'rx_197361',
      drug1Name: '华法林',
      drug2Id: 'rx_197361',
      drug2Name: '布洛芬',
      severity: 'high',
      description: '布洛芬增加华法林的抗凝效果和出血风险',
      mechanism: '布洛芬抑制血小板聚集，胃肠道刺激增加出血风险',
      recommendation: '避免合用，选择对乙酰氨基酚替代',
      source: 'RxNorm',
    },
  ];
}

/**
 * Test the interaction loader
 */
export function testLoader(): void {
  console.log('Testing Drug Interaction Loader...\n');

  // Test CSV parsing
  const csvContent = `id,drug1_id,drug1_name,drug2_id,drug2_name,severity,description,mechanism,recommendation,source
int_001,rx_001,药物A,rx_002,药物B,high,严重相互作用,机制说明,建议措施,RxNorm
int_002,rx_003,药物C,rx_004,药物D,moderate,中度相互作用,,建议措施,DrugBank`;

  const csvInteractions = parseCSV(csvContent);
  console.log('CSV Parsing Result:', csvInteractions.length, 'interactions');
  console.log(csvInteractions);

  // Test JSON parsing
  const jsonContent = JSON.stringify([
    {
      id: 'int_json_001',
      drug1Id: 'rx_101',
      drug1Name: '药物X',
      drug2Id: 'rx_102',
      drug2Name: '药物Y',
      severity: 'high',
      description: 'JSON格式测试相互作用',
      mechanism: '测试机制',
      recommendation: '测试建议',
      source: 'Custom',
    },
  ]);

  const jsonInteractions = parseJSON(jsonContent, 'custom');
  console.log('\nJSON Parsing Result:', jsonInteractions.length, 'interactions');
  console.log(jsonInteractions);

  // Test validation
  const validation = validateInteractions(csvInteractions);
  console.log('\nValidation Result:', validation);

  // Test sample data
  const samples = createSampleInteractions();
  console.log('\nSample Data:', samples.length, 'interactions created');
}
