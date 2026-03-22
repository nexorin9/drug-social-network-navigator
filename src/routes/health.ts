/**
 * Health Check API Routes
 * Provides endpoints for service health monitoring
 */

import { Router, Request, Response } from 'express';
import { neo4jService } from '../services/neo4j.service';
import { llmFactory } from '../services/llm.service';
import { asyncHandler } from '../middleware/validation';

const router = Router();
const VERSION = '1.0.0';

/**
 * GET /api/health
 * Basic health check
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    res.json({
      status: 'ok',
      timestamp: new Date(),
      version: VERSION,
    });
  })
);

/**
 * GET /api/health/detailed
 * Detailed health check including all services
 */
router.get(
  '/detailed',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    let dbStatus = false;
    let llmStatus = false;

    // Check Neo4j connection
    try {
      if (!neo4jService.isInitialized()) {
        await neo4jService.initialize();
      }
      dbStatus = await neo4jService.testConnection();
    } catch (error) {
      dbStatus = false;
    }

    // Check LLM connection
    try {
      llmStatus = llmFactory.configured;
    } catch (error) {
      llmStatus = false;
    }

    const allHealthy = dbStatus && llmStatus;
    const status = allHealthy ? 'healthy' : dbStatus ? 'degraded' : 'unhealthy';

    res.json({
      status,
      timestamp: new Date(),
      services: {
        database: dbStatus,
        llm: llmStatus,
      },
      version: VERSION,
    });
  })
);

/**
 * GET /api/health/db
 * Database connectivity check
 */
router.get(
  '/db',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    try {
      if (!neo4jService.isInitialized()) {
        await neo4jService.initialize();
      }

      const connected = await neo4jService.testConnection();

      res.json({
        success: connected,
        status: connected ? 'connected' : 'disconnected',
        timestamp: new Date(),
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      res.status(503).json({
        success: false,
        status: 'error',
        error: errorMessage,
        timestamp: new Date(),
      });
    }
  })
);

/**
 * GET /api/health/llm
 * LLM service check
 */
router.get(
  '/llm',
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const configured = llmFactory.configured;
    const provider = llmFactory.getProvider();

    res.json({
      success: configured,
      configured,
      provider,
      timestamp: new Date(),
    });
  })
);

export default router;
