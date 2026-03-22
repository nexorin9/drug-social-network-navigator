/**
 * API request and response types for the Drug Social Network Navigator
 */

import { Drug, DrugInteraction, PatientOrder, InteractionRisk, CrossDepartmentRisk } from './drug.types';

// Drug API types
export interface DrugSearchParams {
  query?: string;
  drugClass?: string;
  category?: string;
  limit?: number;
  offset?: number;
}

export interface DrugSearchResponse {
  success: boolean;
  data: Drug[];
  total: number;
  message?: string;
}

export interface DrugInteractionParams {
  drugName: string;
}

export interface DrugInteractionResponse {
  success: boolean;
  data: DrugInteraction[];
  drug: Drug;
  message?: string;
}

// Patient API types
export interface PatientRiskAssessmentParams {
  patientId?: string;
  orders: PatientOrder[];
  includeCrossDepartment?: boolean;
}

export interface PatientRiskAssessmentResponse {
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

// Report API types
export interface DrugSocialReportParams {
  patientId?: string;
  drugNames: string[];
  interactionRisks: InteractionRisk[];
  reportType?: 'single' | 'patient' | 'batch';
  stream?: boolean;
}

export interface DrugSocialReportResponse {
  success: boolean;
  report?: string;
  stream?: boolean;
  alternatives?: AlternativeSuggestion[];
  message?: string;
}

export interface AlternativeSuggestion {
  originalDrug: string;
  alternatives: string[];
  reason: string;
}

// Alert API types
export interface AlertConfig {
  highRiskThreshold: number;
  moderateRiskThreshold: number;
  webhookUrl?: string;
  enableEmail?: boolean;
  enableWebhook?: boolean;
}

export interface AlertPayload {
  riskLevel: 'high' | 'moderate' | 'low';
  patientId?: string;
  risks: InteractionRisk[];
  timestamp: Date;
}

// Batch API types
export interface BatchRiskAssessmentParams {
  patients: Array<{
    patientId: string;
    orders: PatientOrder[];
  }>;
  includeCrossDepartment?: boolean;
}

export interface BatchRiskAssessmentResponse {
  success: boolean;
  results: Array<{
    patientId: string;
    risks: InteractionRisk[];
    crossDepartmentRisks?: CrossDepartmentRisk[];
    totalRisks: number;
  }>;
  summary: {
    totalPatients: number;
    totalRisks: number;
    highRiskPatients: number;
  };
  message?: string;
}

// Generic API response wrapper
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp: Date;
}

// Health check response
export interface HealthCheckResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: Date;
  services: {
    database: boolean;
    llm: boolean;
  };
  version: string;
}
