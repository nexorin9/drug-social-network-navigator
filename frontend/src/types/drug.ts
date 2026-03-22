export interface Drug {
  id: string;
  name: string;
  genericName?: string;
  brandNames?: string[];
  drugClass?: string;
  category?: string;
  description?: string;
}

export interface DrugInteraction {
  id: string;
  drug1: string;
  drug2: string;
  severity: 'high' | 'medium' | 'low';
  description: string;
  mechanism?: string;
  suggestion?: string;
}

export interface PatientOrder {
  id: string;
  patientId: string;
  drugName: string;
  dosage: string;
  frequency: string;
  department: string;
  prescriber: string;
  orderDate: string;
}

export interface InteractionRisk {
  drug1: string;
  drug2: string;
  severity: 'high' | 'medium' | 'low';
  description: string;
  departments: string[];
  suggestion?: string;
}

export interface CrossDepartmentRisk {
  drug1: string;
  drug2: string;
  description: string;
  departments: string[];
  suggestion?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
