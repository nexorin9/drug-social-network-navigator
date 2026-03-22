/**
 * Patient API Routes
 * Provides endpoints for patient risk assessment
 */

import { Router, Request, Response } from 'express';
import {
  findPatientInteractionRisks,
  findCrossDepartmentRisks,
} from '../services/query.service';
import { PatientOrder } from '../types/drug.types';
import {
  validatePatientRiskAssessment,
  asyncHandler,
} from '../middleware/validation';

const router = Router();

/**
 * POST /api/patients/risk-assessment
 * Assess drug interaction risks for a patient
 */
router.post(
  '/risk-assessment',
  validatePatientRiskAssessment,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { patientId, orders, includeCrossDepartment } = req.body as {
      patientId?: string;
      orders: PatientOrder[];
      includeCrossDepartment?: boolean;
    };

    const result = await findPatientInteractionRisks({
      patientId,
      orders,
      includeCrossDepartment,
    });

    if (result.success) {
      res.json({
        success: true,
        patientId: result.patientId,
        risks: result.risks,
        crossDepartmentRisks: result.crossDepartmentRisks,
        totalRisks: result.totalRisks,
        highRiskCount: result.highRiskCount,
        moderateRiskCount: result.moderateRiskCount,
        lowRiskCount: result.lowRiskCount,
        message: result.message,
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.message || 'Risk assessment failed',
        patientId,
      });
    }
  })
);

/**
 * POST /api/patients/cross-department-risks
 * Identify cross-department drug interaction risks
 */
router.post(
  '/cross-department-risks',
  validatePatientRiskAssessment,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { patientId, orders } = req.body as {
      patientId?: string;
      orders: PatientOrder[];
    };

    const result = await findCrossDepartmentRisks(patientId || 'unknown', orders);

    if (result.success) {
      res.json({
        success: true,
        patientId,
        risks: result.risks,
        totalCrossDeptRisks: result.totalCrossDeptRisks,
        message: result.message,
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.message || 'Cross-department risk analysis failed',
        patientId,
      });
    }
  })
);

/**
 * POST /api/patients/batch-risk-assessment
 * Batch assess risks for multiple patients
 */
router.post(
  '/batch-risk-assessment',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { patients, includeCrossDepartment } = req.body as {
      patients: Array<{
        patientId: string;
        orders: PatientOrder[];
      }>;
      includeCrossDepartment?: boolean;
    };

    if (!patients || !Array.isArray(patients) || patients.length === 0) {
      res.status(400).json({
        success: false,
        error: 'patients array is required and must not be empty',
      });
      return;
    }

    const results: Array<{
      patientId: string;
      risks: any[];
      crossDepartmentRisks?: any[];
      totalRisks: number;
    }> = [];

    let totalRisks = 0;
    let highRiskPatients = 0;

    for (const patient of patients) {
      const result = await findPatientInteractionRisks({
        patientId: patient.patientId,
        orders: patient.orders,
        includeCrossDepartment,
      });

      if (result.success) {
        results.push({
          patientId: result.patientId || patient.patientId,
          risks: result.risks,
          crossDepartmentRisks: result.crossDepartmentRisks,
          totalRisks: result.totalRisks,
        });

        totalRisks += result.totalRisks;
        if (result.highRiskCount > 0) {
          highRiskPatients++;
        }
      }
    }

    res.json({
      success: true,
      results,
      summary: {
        totalPatients: patients.length,
        totalRisks,
        highRiskPatients,
      },
    });
  })
);

export default router;
