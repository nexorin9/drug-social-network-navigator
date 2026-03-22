/**
 * Graph database node and edge types for Neo4j
 * Defines the structure of drug knowledge graph in the database
 */

import { InteractionSeverity } from './drug.types';

// Neo4j Node Types
export interface DrugNode {
  id: string;
  name: string;
  labels: string[];
  properties: DrugNodeProperties;
}

export interface DrugNodeProperties {
  drugId: string;
  name: string;
  genericName?: string;
  brandNames?: string[];
  drugClass?: string;
  category?: string;
  activeIngredients?: string[];
  rxNormId?: string;
  drugBankId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PatientNode {
  id: string;
  labels: string[];
  properties: PatientNodeProperties;
}

export interface PatientNodeProperties {
  patientId: string;
  name?: string;
  medicalRecordNumber?: string;
  department?: string;
  createdAt?: Date;
}

export interface DepartmentNode {
  id: string;
  labels: string[];
  properties: DepartmentNodeProperties;
}

export interface DepartmentNodeProperties {
  departmentId: string;
  name: string;
  code?: string;
}

// Neo4j Relationship Types
export interface DrugInteractionRelationship {
  id: string;
  type: 'INTERACTS_WITH' | 'HAS_INTERACTION';
  properties: InteractionRelationshipProperties;
  start: string; // Drug node id
  end: string; // Drug node id
}

export interface InteractionRelationshipProperties {
  interactionId: string;
  severity: InteractionSeverity;
  description: string;
  mechanism?: string;
  recommendation?: string;
  source?: string;
  evidenceLevel?: string;
  createdAt?: Date;
}

export interface PatientOrderRelationship {
  id: string;
  type: 'PRESCRIBED' | 'HAS_ORDER';
  properties: PatientOrderRelationshipProperties;
  start: string; // Patient node id
  end: string; // Drug node id
}

export interface PatientOrderRelationshipProperties {
  orderId: string;
  dosage?: string;
  frequency?: string;
  route?: string;
  department?: string;
  prescriber?: string;
  orderDate?: Date;
  createdAt?: Date;
}

export interface PatientDepartmentRelationship {
  id: string;
  type: 'TREATED_IN' | 'BELONGS_TO';
  properties: PatientDepartmentRelationshipProperties;
  start: string; // Patient node id
  end: string; // Department node id
}

export interface PatientDepartmentRelationshipProperties {
  admissionDate?: Date;
  dischargeDate?: Date;
  visitType?: string;
}

// Graph query result types
export interface GraphQueryResult<T> {
  success: boolean;
  data: T[];
  metadata?: {
    total: number;
    executionTime: number;
  };
  error?: string;
}

export interface DrugGraphResult {
  drug: DrugNode;
  interactions: Array<{
    interaction: DrugInteractionRelationship;
    relatedDrug: DrugNode;
  }>;
}

export interface PatientDrugGraphResult {
  patient: PatientNode;
  orders: Array<{
    order: PatientOrderRelationship;
    drug: DrugNode;
  }>;
  risks: Array<{
    patientDrug: DrugNode;
    interactingDrug: DrugNode;
    interaction: DrugInteractionRelationship;
  }>;
}

// Graph statistics
export interface GraphStatistics {
  totalDrugs: number;
  totalInteractions: number;
  totalPatients: number;
  totalDepartments: number;
  interactionsBySeverity: {
    high: number;
    moderate: number;
    low: number;
  };
}

// Path finding types
export interface DrugPathResult {
  success: boolean;
  path: DrugNode[];
  relationships: DrugInteractionRelationship[];
  totalCost?: number;
  message?: string;
}

// Graph export types
export interface GraphExportOptions {
  format: 'json' | 'csv' | 'graphml';
  includeMetadata?: boolean;
  nodeLabels?: string[];
  relationshipTypes?: string[];
}

export interface GraphExportResult {
  success: boolean;
  data: string;
  filename: string;
  mimeType: string;
}
