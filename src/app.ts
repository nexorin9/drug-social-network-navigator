/**
 * Express Application Entry
 * Drug Social Network Navigator
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import routes from './routes';

/**
 * Create and configure Express application
 */
export function createApp(): express.Application {
  const app = express();

  // CORS middleware - allow cross-origin requests
  app.use(cors({
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  }));

  // JSON parsing middleware
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Request logging middleware
  app.use((req: Request, _res: Response, next: NextFunction) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
  });

  // Health check endpoint at root
  app.get('/', (_req: Request, res: Response) => {
    res.json({
      name: 'Drug Social Network Navigator',
      version: '1.0.0',
      status: 'running',
      timestamp: new Date().toISOString(),
    });
  });

  // Mount API routes
  app.use('/api', routes);

  // 404 handler
  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: 'Endpoint not found',
      timestamp: new Date().toISOString(),
    });
  });

  // Global error handling middleware
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(`[ERROR] ${err.message}`, err.stack);

    // Don't leak error details in production
    const isProduction = process.env.NODE_ENV === 'production';

    res.status(500).json({
      success: false,
      error: isProduction ? 'Internal server error' : err.message,
      timestamp: new Date().toISOString(),
      ...(isProduction ? {} : { stack: err.stack }),
    });
  });

  return app;
}

export default createApp;
