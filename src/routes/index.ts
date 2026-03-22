/**
 * Routes Index
 * Exports all route modules
 */

import { Router } from 'express';
import drugsRouter from './drugs';
import patientsRouter from './patients';
import reportsRouter from './reports';
import healthRouter from './health';

const router = Router();

// Mount routes
router.use('/drugs', drugsRouter);
router.use('/patients', patientsRouter);
router.use('/reports', reportsRouter);
router.use('/health', healthRouter);

export default router;
