/**
 * Request Validation Middleware
 * Provides validation functions for API requests
 */

import { Request, Response, NextFunction } from 'express';
import { z, ZodError } from 'zod';

/**
 * Error response type
 */
export interface ValidationError {
  success: false;
  error: string;
  details?: Record<string, string[]>;
  timestamp: Date;
}

/**
 * Generic validation error handler
 */
export function handleZodError(error: ZodError): ValidationError {
  const details: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const path = issue.path.join('.');
    if (!details[path]) {
      details[path] = [];
    }
    details[path].push(issue.message);
  }
  return {
    success: false,
    error: 'Validation failed',
    details,
    timestamp: new Date(),
  };
}

/**
 * Validation schema for drug search query
 */
const drugSearchSchema = z.object({
  query: z.string().optional(),
  drugClass: z.string().optional(),
  category: z.string().optional(),
  limit: z.coerce.number().min(1).max(1000).optional(),
  offset: z.coerce.number().min(0).optional(),
});

/**
 * Validation schema for drug interaction query
 */
const drugInteractionSchema = z.object({
  name: z.string().min(1, 'Drug name is required'),
});

/**
 * Validation schema for patient order
 */
const patientOrderSchema = z.object({
  id: z.string().min(1),
  patientId: z.string().min(1),
  drugId: z.string().min(1),
  drugName: z.string().min(1),
  dosage: z.string().optional(),
  frequency: z.string().optional(),
  route: z.string().optional(),
  department: z.string().optional(),
  prescriber: z.string().optional(),
  orderDate: z.string().optional(),
});

/**
 * Validation schema for patient risk assessment request
 */
const patientRiskAssessmentSchema = z.object({
  patientId: z.string().optional(),
  orders: z.array(patientOrderSchema).min(1, 'At least one order is required'),
  includeCrossDepartment: z.boolean().optional(),
});

/**
 * Validation schema for drug social report request
 */
const drugSocialReportSchema = z.object({
  patientId: z.string().optional(),
  drugNames: z.array(z.string().min(1)).optional(),
  interactionRisks: z.array(z.object({
    interaction: z.object({
      id: z.string(),
      drug1Id: z.string(),
      drug1Name: z.string(),
      drug2Id: z.string(),
      drug2Name: z.string(),
      severity: z.enum(['high', 'moderate', 'low']),
      description: z.string(),
      mechanism: z.string().optional(),
      recommendation: z.string().optional(),
      source: z.string().optional(),
    }),
    involvedOrders: z.array(patientOrderSchema),
    riskLevel: z.enum(['high', 'moderate', 'low']),
    description: z.string(),
    recommendation: z.string().optional(),
  })).optional(),
  reportType: z.enum(['single', 'patient', 'batch']).optional(),
  stream: z.boolean().optional(),
});

/**
 * Validation schema for single interaction report
 */
const singleInteractionReportSchema = z.object({
  drug1Name: z.string().min(1),
  drug2Name: z.string().min(1),
  severity: z.enum(['high', 'moderate', 'low']),
  description: z.string(),
  mechanism: z.string().optional(),
  recommendation: z.string().optional(),
  orders: z.array(patientOrderSchema).optional(),
});

/**
 * Parsed drug search query type
 */
export interface ParsedDrugSearchQuery {
  query?: string;
  drugClass?: string;
  category?: string;
  limit?: number;
  offset?: number;
}

/**
 * Middleware to validate drug search query
 */
export function validateDrugSearch(req: Request, res: Response, next: NextFunction): void {
  try {
    const parsed = drugSearchSchema.parse(req.query);
    // Attach parsed query to request for type safety
    (req as Request & { parsedQuery: ParsedDrugSearchQuery }).parsedQuery = parsed;
    next();
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json(handleZodError(error));
    } else {
      res.status(500).json({
        success: false,
        error: 'Internal validation error',
        timestamp: new Date(),
      });
    }
  }
}

/**
 * Middleware to validate drug interaction query
 */
export function validateDrugInteraction(req: Request, res: Response, next: NextFunction): void {
  try {
    drugInteractionSchema.parse(req.params);
    next();
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json(handleZodError(error));
    } else {
      res.status(500).json({
        success: false,
        error: 'Internal validation error',
        timestamp: new Date(),
      });
    }
  }
}

/**
 * Middleware to validate patient risk assessment request
 */
export function validatePatientRiskAssessment(req: Request, res: Response, next: NextFunction): void {
  try {
    patientRiskAssessmentSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json(handleZodError(error));
    } else {
      res.status(500).json({
        success: false,
        error: 'Internal validation error',
        timestamp: new Date(),
      });
    }
  }
}

/**
 * Middleware to validate drug social report request
 */
export function validateDrugSocialReport(req: Request, res: Response, next: NextFunction): void {
  try {
    drugSocialReportSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json(handleZodError(error));
    } else {
      res.status(500).json({
        success: false,
        error: 'Internal validation error',
        timestamp: new Date(),
      });
    }
  }
}

/**
 * Middleware to validate single interaction report request
 */
export function validateSingleInteractionReport(req: Request, res: Response, next: NextFunction): void {
  try {
    singleInteractionReportSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json(handleZodError(error));
    } else {
      res.status(500).json({
        success: false,
        error: 'Internal validation error',
        timestamp: new Date(),
      });
    }
  }
}

/**
 * Generic async handler wrapper to catch errors
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
