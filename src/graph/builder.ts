/**
 * Drug Interaction Knowledge Graph Builder
 * Imports drug interaction data into Neo4j graph database
 */

import { neo4jService } from '../services/neo4j.service';
import { Drug, DrugInteraction } from '../types/drug.types';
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
    new winston.transports.File({ filename: 'logs/graph-builder.log' }),
  ],
});

// ==================== Drug Node Operations ====================

/**
 * Create a Drug node in Neo4j
 */
export async function createDrugNode(drug: Drug): Promise<boolean> {
  const cypher = `
    MERGE (d:Drug { id: $id })
    ON CREATE SET
      d.name = $name,
      d.genericName = $genericName,
      d.brandNames = $brandNames,
      d.drugClass = $drugClass,
      d.category = $category,
      d.rxNormId = $rxNormId,
      d.drugBankId = $drugBankId,
      d.createdAt = datetime()
    ON MATCH SET
      d.name = $name,
      d.genericName = $genericName,
      d.brandNames = $brandNames,
      d.drugClass = $drugClass,
      d.category = $category,
      d.rxNormId = $rxNormId,
      d.drugBankId = $drugBankId,
      d.updatedAt = datetime()
    RETURN d.id as id
  `;

  const params = {
    id: drug.id,
    name: drug.name,
    genericName: drug.genericName || null,
    brandNames: drug.brandNames || null,
    drugClass: drug.drugClass || null,
    category: drug.category || null,
    rxNormId: drug.rxNormId || null,
    drugBankId: drug.drugBankId || null,
  };

  try {
    await neo4jService.writeQuery(cypher, params);
    logger.info(`Created/Updated drug node: ${drug.name} (${drug.id})`);
    return true;
  } catch (error) {
    logger.error(`Failed to create drug node ${drug.name}:`, error);
    return false;
  }
}

/**
 * Create multiple drug nodes in a batch (optimized)
 */
export async function createDrugNodesBatch(drugs: Drug[], batchSize = 500): Promise<number> {
  let successCount = 0;

  for (let i = 0; i < drugs.length; i += batchSize) {
    const batch = drugs.slice(i, i + batchSize);
    const batchNum = Math.floor(i / batchSize) + 1;
    const totalBatches = Math.ceil(drugs.length / batchSize);

    logger.info(`Processing batch ${batchNum}/${totalBatches} (${batch.length} drugs)`);

    // Build single cypher for entire batch using UNWIND
    const cypher = `
      UNWIND $drugs as drug
      MERGE (d:Drug { id: drug.id })
      ON CREATE SET
        d.name = drug.name,
        d.genericName = drug.genericName,
        d.brandNames = drug.brandNames,
        d.drugClass = drug.drugClass,
        d.category = drug.category,
        d.rxNormId = drug.rxNormId,
        d.drugBankId = drug.drugBankId,
        d.createdAt = datetime()
      ON MATCH SET
        d.name = drug.name,
        d.genericName = drug.genericName,
        d.brandNames = drug.brandNames,
        d.drugClass = drug.drugClass,
        d.category = drug.category,
        d.rxNormId = drug.rxNormId,
        d.drugBankId = drug.drugBankId,
        d.updatedAt = datetime()
      RETURN count(d) as count
    `;

    const drugsData = batch.map(drug => ({
      id: drug.id,
      name: drug.name,
      genericName: drug.genericName || null,
      brandNames: drug.brandNames || null,
      drugClass: drug.drugClass || null,
      category: drug.category || null,
      rxNormId: drug.rxNormId || null,
      drugBankId: drug.drugBankId || null,
    }));

    try {
      const result = await neo4jService.writeQuery<{ count: number }>(cypher, { drugs: drugsData });
      successCount += batch.length;
      logger.info(`Batch ${batchNum} completed: ${result.length} records`);
    } catch (error) {
      logger.error(`Batch ${batchNum} failed:`, error);
    }
  }

  return successCount;
}

// ==================== Interaction Relationship Operations ====================

/**
 * Create a DrugInteraction relationship (edge) between two drugs
 */
export async function createInteractionRelationship(
  interaction: DrugInteraction
): Promise<boolean> {
  const cypher = `
    MATCH (d1:Drug { id: $drug1Id })
    MATCH (d2:Drug { id: $drug2Id })
    MERGE (d1)-[r:INTERACTS_WITH]->(d2)
    ON CREATE SET
      r.id = $id,
      r.severity = $severity,
      r.description = $description,
      r.mechanism = $mechanism,
      r.recommendation = $recommendation,
      r.source = $source,
      r.createdAt = datetime()
    ON MATCH SET
      r.severity = $severity,
      r.description = $description,
      r.mechanism = $mechanism,
      r.recommendation = $recommendation,
      r.source = $source,
      r.updatedAt = datetime()
    RETURN r.id as id
  `;

  const params = {
    id: interaction.id,
    drug1Id: interaction.drug1Id,
    drug2Id: interaction.drug2Id,
    severity: interaction.severity,
    description: interaction.description,
    mechanism: interaction.mechanism || null,
    recommendation: interaction.recommendation || null,
    source: interaction.source || null,
  };

  try {
    await neo4jService.writeQuery(cypher, params);
    logger.info(
      `Created interaction relationship: ${interaction.drug1Name} <-> ${interaction.drug2Name} (${interaction.severity})`
    );
    return true;
  } catch (error) {
    logger.error(
      `Failed to create interaction ${interaction.drug1Name} <-> ${interaction.drug2Name}:`,
      error
    );
    return false;
  }
}

/**
 * Create interaction relationships in batch (optimized)
 */
export async function createInteractionRelationshipsBatch(
  interactions: DrugInteraction[],
  batchSize = 500
): Promise<number> {
  let successCount = 0;

  for (let i = 0; i < interactions.length; i += batchSize) {
    const batch = interactions.slice(i, i + batchSize);
    const batchNum = Math.floor(i / batchSize) + 1;
    const totalBatches = Math.ceil(interactions.length / batchSize);

    logger.info(`Processing interaction batch ${batchNum}/${totalBatches} (${batch.length} interactions)`);

    const cypher = `
      UNWIND $interactions as interaction
      MATCH (d1:Drug { id: interaction.drug1Id })
      MATCH (d2:Drug { id: interaction.drug2Id })
      MERGE (d1)-[r:INTERACTS_WITH]->(d2)
      ON CREATE SET
        r.id = interaction.id,
        r.severity = interaction.severity,
        r.description = interaction.description,
        r.mechanism = interaction.mechanism,
        r.recommendation = interaction.recommendation,
        r.source = interaction.source,
        r.createdAt = datetime()
      ON MATCH SET
        r.severity = interaction.severity,
        r.description = interaction.description,
        r.mechanism = interaction.mechanism,
        r.recommendation = interaction.recommendation,
        r.source = interaction.source,
        r.updatedAt = datetime()
      RETURN count(r) as count
    `;

    const interactionsData = batch.map(int => ({
      id: int.id,
      drug1Id: int.drug1Id,
      drug2Id: int.drug2Id,
      severity: int.severity,
      description: int.description,
      mechanism: int.mechanism || null,
      recommendation: int.recommendation || null,
      source: int.source || null,
    }));

    try {
      await neo4jService.writeQuery(cypher, { interactions: interactionsData });
      successCount += batch.length;
      logger.info(`Interaction batch ${batchNum} completed`);
    } catch (error) {
      logger.error(`Interaction batch ${batchNum} failed:`, error);
    }
  }

  return successCount;
}

// ==================== Graph Builder Main Functions ====================

export interface BuildGraphOptions {
  clearExisting?: boolean;
  batchSize?: number;
}

export interface BuildGraphResult {
  success: boolean;
  drugsCreated: number;
  interactionsCreated: number;
  errors: string[];
}

/**
 * Build the complete drug interaction knowledge graph
 */
export async function buildGraph(
  drugs: Drug[],
  interactions: DrugInteraction[],
  options: BuildGraphOptions = {}
): Promise<BuildGraphResult> {
  const { clearExisting = false, batchSize = 500 } = options;
  const errors: string[] = [];

  logger.info('='.repeat(60));
  logger.info('Starting Drug Interaction Knowledge Graph Build');
  logger.info(`Drugs: ${drugs.length}, Interactions: ${interactions.length}`);
  logger.info('='.repeat(60));

  try {
    // Step 1: Clear existing graph if requested
    if (clearExisting) {
      logger.info('Clearing existing graph...');
      await clearGraph();
    }

    // Step 2: Ensure Neo4j connection
    if (!neo4jService.isInitialized()) {
      await neo4jService.initialize();
    }

    // Step 3: Create indexes (optional but recommended for performance)
    await createIndexes();

    // Step 4: Create drug nodes
    logger.info(`Creating ${drugs.length} drug nodes...`);
    const drugsCreated = await createDrugNodesBatch(drugs, batchSize);
    logger.info(`Drug nodes created: ${drugsCreated}/${drugs.length}`);

    // Step 5: Create interaction relationships
    logger.info(`Creating ${interactions.length} interaction relationships...`);
    const interactionsCreated = await createInteractionRelationshipsBatch(interactions, batchSize);
    logger.info(`Interaction relationships created: ${interactionsCreated}/${interactions.length}`);

    // Step 6: Verify graph integrity
    const verification = await verifyGraphIntegrity();
    if (!verification.valid) {
      errors.push(...verification.errors);
    }

    logger.info('='.repeat(60));
    logger.info('Graph Build Complete');
    logger.info(`Drugs: ${drugsCreated}, Interactions: ${interactionsCreated}`);
    logger.info('='.repeat(60));

    return {
      success: errors.length === 0,
      drugsCreated,
      interactionsCreated,
      errors,
    };
  } catch (error) {
    const errorMsg = `Graph build failed: ${error}`;
    logger.error(errorMsg);
    errors.push(errorMsg);
    return {
      success: false,
      drugsCreated: 0,
      interactionsCreated: 0,
      errors,
    };
  }
}

/**
 * Build graph from interaction data only (auto-extract unique drugs)
 */
export async function buildGraphFromInteractions(
  interactions: DrugInteraction[],
  options: BuildGraphOptions = {}
): Promise<BuildGraphResult> {
  // Extract unique drugs from interactions
  const drugMap = new Map<string, Drug>();

  for (const interaction of interactions) {
    if (!drugMap.has(interaction.drug1Id)) {
      drugMap.set(interaction.drug1Id, {
        id: interaction.drug1Id,
        name: interaction.drug1Name,
      });
    }
    if (!drugMap.has(interaction.drug2Id)) {
      drugMap.set(interaction.drug2Id, {
        id: interaction.drug2Id,
        name: interaction.drug2Name,
      });
    }
  }

  const drugs = Array.from(drugMap.values());
  return buildGraph(drugs, interactions, options);
}

// ==================== Graph Integrity ====================

export interface GraphIntegrityResult {
  valid: boolean;
  nodeCount: number;
  edgeCount: number;
  errors: string[];
  warnings: string[];
}

/**
 * Verify graph integrity
 */
export async function verifyGraphIntegrity(): Promise<GraphIntegrityResult> {
  const errors: string[] = [];
  const warnings: string[] = [];

  try {
    // Count nodes
    const nodeCountResult = await neo4jService.readQuery<{ count: number }>(
      'MATCH (d:Drug) RETURN count(d) as count'
    );
    const nodeCount = nodeCountResult[0]?.count || 0;

    // Count edges
    const edgeCountResult = await neo4jService.readQuery<{ count: number }>(
      'MATCH (d1:Drug)-[r:INTERACTS_WITH]->(d2:Drug) RETURN count(r) as count'
    );
    const edgeCount = edgeCountResult[0]?.count || 0;

    // Check for orphan nodes (drugs with no interactions)
    const orphanResult = await neo4jService.readQuery<{ count: number }>(
      'MATCH (d:Drug) WHERE NOT (d)-[:INTERACTS_WITH]->() RETURN count(d) as count'
    );
    const orphanCount = orphanResult[0]?.count || 0;

    if (orphanCount > 0) {
      warnings.push(`${orphanCount} drug nodes have no interactions (orphan nodes)`);
    }

    // Check for duplicate edges
    const duplicateResult = await neo4jService.readQuery<{ count: number }>(
      'MATCH (d1:Drug)-[r1:INTERACTS_WITH]->(d2:Drug) WITH d1, d2, count(r1) as relCount WHERE relCount > 1 RETURN count(*) as count'
    );
    const duplicateCount = duplicateResult[0]?.count || 0;

    if (duplicateCount > 0) {
      warnings.push(`${duplicateCount} drug pairs have multiple interaction edges`);
    }

    const valid = errors.length === 0;

    logger.info(`Graph Integrity Check: ${nodeCount} nodes, ${edgeCount} edges, valid=${valid}`);

    return {
      valid,
      nodeCount,
      edgeCount,
      errors,
      warnings,
    };
  } catch (error) {
    errors.push(`Graph integrity check failed: ${error}`);
    return {
      valid: false,
      nodeCount: 0,
      edgeCount: 0,
      errors,
      warnings: [],
    };
  }
}

// ==================== Utility Functions ====================

/**
 * Create indexes for better query performance
 */
async function createIndexes(): Promise<void> {
  const indexes = [
    'CREATE INDEX drug_id IF NOT EXISTS FOR (d:Drug) ON (d.id)',
    'CREATE INDEX drug_name IF NOT EXISTS FOR (d:Drug) ON (d.name)',
    'CREATE INDEX interaction_severity IF NOT EXISTS FOR ()-[r:INTERACTS_WITH]-() ON (r.severity)',
  ];

  for (const indexCypher of indexes) {
    try {
      await neo4jService.writeQuery(indexCypher);
      logger.info(`Index created: ${indexCypher.substring(0, 50)}...`);
    } catch (error) {
      // Index may already exist, ignore error
      logger.debug(`Index creation (may already exist): ${indexCypher.substring(0, 50)}...`);
    }
  }
}

/**
 * Clear all drug and interaction data from the graph
 */
export async function clearGraph(): Promise<void> {
  const cypher = 'MATCH (d:Drug) DETACH DELETE d';
  await neo4jService.writeQuery(cypher);
  logger.info('Graph cleared');
}

/**
 * Get graph statistics
 */
export async function getGraphStats(): Promise<{
  drugCount: number;
  interactionCount: number;
  highSeverityCount: number;
  moderateSeverityCount: number;
  lowSeverityCount: number;
}> {
  const [drugResult, interactionResult, severityResult] = await Promise.all([
    neo4jService.readQuery<{ count: number }>('MATCH (d:Drug) RETURN count(d) as count'),
    neo4jService.readQuery<{ count: number }>(
      'MATCH (d1:Drug)-[r:INTERACTS_WITH]->(d2:Drug) RETURN count(r) as count'
    ),
    neo4jService.readQuery<{ severity: string; count: number }>(
      'MATCH (d1:Drug)-[r:INTERACTS_WITH]->(d2:Drug) RETURN r.severity as severity, count(r) as count'
    ),
  ]);

  const severityCounts = {
    high: 0,
    moderate: 0,
    low: 0,
  };

  if (severityResult && severityResult.length > 0) {
    for (const row of severityResult) {
      const sev = (row.severity as string)?.toLowerCase() || 'moderate';
      if (sev === 'high') severityCounts.high = row.count;
      else if (sev === 'moderate') severityCounts.moderate = row.count;
      else if (sev === 'low') severityCounts.low = row.count;
    }
  }

  return {
    drugCount: drugResult[0]?.count || 0,
    interactionCount: interactionResult[0]?.count || 0,
    highSeverityCount: severityCounts.high,
    moderateSeverityCount: severityCounts.moderate,
    lowSeverityCount: severityCounts.low,
  };
}

// ==================== Test Function ====================

/**
 * Test the graph builder
 */
export async function testGraphBuilder(): Promise<void> {
  logger.info('Testing Graph Builder...');

  // Test with sample interactions
  const { createSampleInteractions } = await import('../data/loaders/interaction.loader');
  const sampleInteractions = createSampleInteractions();

  // Extract drugs from interactions
  const drugMap = new Map<string, Drug>();
  for (const interaction of sampleInteractions) {
    if (!drugMap.has(interaction.drug1Id)) {
      drugMap.set(interaction.drug1Id, {
        id: interaction.drug1Id,
        name: interaction.drug1Name,
      });
    }
    if (!drugMap.has(interaction.drug2Id)) {
      drugMap.set(interaction.drug2Id, {
        id: interaction.drug2Id,
        name: interaction.drug2Name,
      });
    }
  }

  const drugs = Array.from(drugMap.values());
  logger.info(`Testing with ${drugs.length} drugs and ${sampleInteractions.length} interactions`);

  try {
    // Initialize Neo4j connection
    await neo4jService.initialize();
    const connected = await neo4jService.testConnection();

    if (!connected) {
      logger.error('Neo4j connection test failed - using mock mode');
      logger.info('Graph builder test completed in mock mode (no real Neo4j connection)');
      return;
    }

    // Clear and rebuild
    const result = await buildGraph(drugs, sampleInteractions, { clearExisting: true });

    logger.info('Test Result:', result);

    // Get stats
    const stats = await getGraphStats();
    logger.info('Graph Stats:', stats);

    // Verify integrity
    const integrity = await verifyGraphIntegrity();
    logger.info('Graph Integrity:', integrity);

    logger.info('Graph Builder Test Complete');
  } catch (error) {
    logger.error('Graph Builder Test Failed:', error);
  } finally {
    await neo4jService.close();
  }
}
