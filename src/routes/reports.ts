/**
 * Report API Routes
 * Provides endpoints for generating drug social reports
 */

import { Router, Request, Response } from 'express';
import {
  generateSingleInteractionReport,
  generatePatientDrugSocialReport,
  generateAlternativeSuggestions,
  generateRiskSummary,
  generateStreamingSingleInteractionReport,
  generateStreamingPatientDrugSocialReport,
} from '../services/report.service';
import { DrugInteraction, InteractionRisk, PatientOrder } from '../types/drug.types';
import {
  validateDrugSocialReport,
  validateSingleInteractionReport,
  asyncHandler,
} from '../middleware/validation';

const router = Router();

/**
 * POST /api/reports/drug-social
 * Generate a comprehensive drug social report for a patient
 */
router.post(
  '/drug-social',
  validateDrugSocialReport,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const {
      patientId,
      drugNames,
      interactionRisks,
      reportType = 'patient',
      stream = false,
    } = req.body as {
      patientId?: string;
      drugNames?: string[];
      interactionRisks?: InteractionRisk[];
      reportType?: 'single' | 'patient' | 'batch';
      stream?: boolean;
    };

    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      try {
        if (reportType === 'single' && interactionRisks && interactionRisks.length > 0) {
          const risk = interactionRisks[0];
          for await (const chunk of generateStreamingSingleInteractionReport({
            interaction: risk.interaction,
            patientOrders: risk.involvedOrders,
          })) {
            res.write(`data: ${JSON.stringify({ content: chunk })}\n\n`);
          }
        } else if (reportType === 'patient' && interactionRisks) {
          for await (const chunk of generateStreamingPatientDrugSocialReport({
            patientId,
            drugs: interactionRisks.map(r => r.interaction),
            risks: interactionRisks,
            orders: interactionRisks.flatMap(r => r.involvedOrders),
          })) {
            res.write(`data: ${JSON.stringify({ content: chunk })}\n\n`);
          }
        }

        res.write('data: [DONE]\n\n');
        res.end();
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        res.write(`data: ${JSON.stringify({ error: errorMessage })}\n\n`);
        res.end();
      }
      return;
    }

    // Non-streaming response
    if (reportType === 'single' && interactionRisks && interactionRisks.length > 0) {
      const risk = interactionRisks[0];
      const result = await generateSingleInteractionReport({
        interaction: risk.interaction,
        patientOrders: risk.involvedOrders,
        stream: false,
      });

      res.json({
        success: result.success,
        report: result.report,
        stream: false,
        message: result.message,
      });
      return;
    }

    // Patient report
    const result = await generatePatientDrugSocialReport({
      patientId,
      drugs: interactionRisks?.map(r => r.interaction) || [],
      risks: interactionRisks || [],
      orders: interactionRisks?.flatMap(r => r.involvedOrders) || [],
      stream: false,
    });

    res.json({
      success: result.success,
      report: result.report,
      stream: false,
      message: result.message,
    });
  })
);

/**
 * POST /api/reports/single-interaction
 * Generate a report for a single drug interaction
 */
router.post(
  '/single-interaction',
  validateSingleInteractionReport,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const {
      drug1Name,
      drug2Name,
      severity,
      description,
      mechanism,
      recommendation,
      orders = [],
    } = req.body as {
      drug1Name: string;
      drug2Name: string;
      severity: 'high' | 'moderate' | 'low';
      description: string;
      mechanism?: string;
      recommendation?: string;
      orders?: PatientOrder[];
    };

    const interaction: DrugInteraction = {
      id: `int_${drug1Name}_${drug2Name}`,
      drug1Id: drug1Name,
      drug1Name,
      drug2Id: drug2Name,
      drug2Name,
      severity,
      description,
      mechanism,
      recommendation,
    };

    const result = await generateSingleInteractionReport({
      interaction,
      patientOrders: orders,
      stream: false,
    });

    res.json({
      success: result.success,
      report: result.report,
      message: result.message,
    });
  })
);

/**
 * POST /api/reports/alternatives
 * Generate alternative drug suggestions
 */
router.post(
  '/alternatives',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { originalDrug, interaction, patientOrder } = req.body as {
      originalDrug: string;
      interaction: DrugInteraction;
      patientOrder: PatientOrder;
    };

    if (!originalDrug || !interaction || !patientOrder) {
      res.status(400).json({
        success: false,
        error: 'originalDrug, interaction, and patientOrder are required',
      });
      return;
    }

    const result = await generateAlternativeSuggestions({
      originalDrug,
      interaction,
      patientOrder,
    });

    res.json({
      success: result.success,
      alternatives: result.alternatives,
      message: result.message,
    });
  })
);

/**
 * POST /api/reports/risk-summary
 * Generate a risk summary from interaction risks
 */
router.post(
  '/risk-summary',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { risks } = req.body as { risks: InteractionRisk[] };

    if (!risks || !Array.isArray(risks)) {
      res.status(400).json({
        success: false,
        error: 'risks array is required',
      });
      return;
    }

    const summary = generateRiskSummary(risks);

    res.json({
      success: true,
      data: summary,
    });
  })
);

export default router;
