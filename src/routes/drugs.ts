/**
 * Drug API Routes
 * Provides endpoints for drug search and interaction queries
 */

import { Router, Request, Response } from 'express';
import {
  findDrugByName,
  findAllDrugs,
  findInteractionsByDrug,
  getSeverityDistribution,
} from '../services/query.service';
import {
  validateDrugSearch,
  validateDrugInteraction,
  asyncHandler,
  ParsedDrugSearchQuery,
} from '../middleware/validation';

const router = Router();

/**
 * GET /api/drugs
 * List all drugs with optional filtering
 */
router.get(
  '/',
  validateDrugSearch,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { query, drugClass, category, limit, offset } = (req as Request & { parsedQuery: ParsedDrugSearchQuery }).parsedQuery;

    // If there's a query string, try to find a specific drug
    if (query) {
      const drugResult = await findDrugByName(query);
      if (drugResult.success && drugResult.drug) {
        res.json({
          success: true,
          data: [drugResult.drug],
          total: 1,
          message: `Found drug: ${drugResult.drug.name}`,
        });
        return;
      }
    }

    // Otherwise, list all drugs with optional filters
    const result = await findAllDrugs({
      limit,
      offset,
      drugClass,
      category,
    });

    res.json({
      success: result.success,
      data: result.data,
      total: result.metadata?.total || 0,
      message: result.success ? undefined : result.error,
    });
  })
);

/**
 * GET /api/drugs/severe/interactions
 * Get high-severity interactions across all drugs
 */
router.get(
  '/severe/interactions',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const distribution = await getSeverityDistribution();

    res.json({
      success: distribution.success,
      data: distribution.distribution,
      message: distribution.success ? undefined : distribution.message,
    });
  })
);

/**
 * GET /api/drugs/stats
 * Get drug graph statistics
 */
router.get(
  '/stats',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const distribution = await getSeverityDistribution();

    res.json({
      success: distribution.success,
      data: {
        severityDistribution: distribution.distribution,
      },
      message: distribution.success ? undefined : distribution.message,
    });
  })
);

/**
 * GET /api/drugs/:name/interactions
 * Get all interactions for a specific drug
 */
router.get(
  '/:name/interactions',
  validateDrugInteraction,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { name } = req.params;

    const result = await findInteractionsByDrug(name);

    res.json({
      success: result.success,
      data: result.interactions,
      drug: result.drug,
      total: result.total,
      message: result.message,
    });
  })
);

/**
 * GET /api/drugs/:name
 * Get a specific drug by name
 */
router.get(
  '/:name',
  validateDrugInteraction,
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { name } = req.params;

    const result = await findDrugByName(name);

    if (result.success && result.drug) {
      res.json({
        success: true,
        data: result.drug,
      });
    } else {
      res.status(404).json({
        success: false,
        error: result.message || `Drug not found: ${name}`,
      });
    }
  })
);

export default router;
