/**
 * Drug data model types for the Drug Social Network Navigator
 */

export interface Drug {
  id: string;
  name: string;
  genericName?: string;
  brandNames?: string[];
  drugClass?: string;
  category?: string;
  activeIngredients?: string[];
  rxNormId?: string;
  drugBankId?: string;
}

export interface DrugInteraction {
  id: string;
  drug1Id: string;
  drug1Name: string;
  drug2Id: string;
  drug2Name: string;
  severity: InteractionSeverity;
  description: string;
  mechanism?: string;
  recommendation?: string;
  source?: string;
}

export type InteractionSeverity = 'high' | 'moderate' | 'low';

export interface Patient {
  id: string;
  name?: string;
  medicalRecordNumber?: string;
  department?: string;
  orders: PatientOrder[];
}

export interface PatientOrder {
  id: string;
  patientId: string;
  drugId: string;
  drugName: string;
  dosage?: string;
  frequency?: string;
  route?: string;
  department?: string;
  prescriber?: string;
  orderDate?: Date;
}

export interface InteractionRisk {
  interaction: DrugInteraction;
  involvedOrders: PatientOrder[];
  riskLevel: InteractionSeverity;
  description: string;
  recommendation?: string;
}

export interface CrossDepartmentRisk {
  risks: InteractionRisk[];
  departments: string[];
  severity: InteractionSeverity;
  summary: string;
}
