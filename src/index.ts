/**
 * Application Startup
 * Drug Social Network Navigator
 */

import dotenv from 'dotenv';
import { createApp } from './app';
import neo4jService from './services/neo4j.service';

// Load environment variables
dotenv.config();

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';

/**
 * Graceful shutdown handler
 */
async function shutdown(signal: string): Promise<void> {
  console.log(`\n[${signal}] Received shutdown signal. Closing gracefully...`);

  try {
    // Close Neo4j connection
    if (neo4jService.isInitialized()) {
      await neo4jService.close();
      console.log('[SHUTDOWN] Neo4j connection closed');
    }

    console.log('[SHUTDOWN] Server shutdown complete');
    process.exit(0);
  } catch (error) {
    console.error('[SHUTDOWN] Error during shutdown:', error);
    process.exit(1);
  }
}

/**
 * Start the server
 */
async function start(): Promise<void> {
  try {
    // Initialize Neo4j connection
    console.log('[STARTUP] Initializing Neo4j connection...');
    await neo4jService.initialize();

    // Test the connection
    const connected = await neo4jService.testConnection();
    if (connected) {
      console.log('[STARTUP] Neo4j connection established successfully');
    } else {
      console.warn('[STARTUP] Neo4j connection test returned false, but continuing...');
    }

    // Create Express app
    const app = createApp();

    // Start HTTP server
    const server = app.listen(Number(PORT), HOST, () => {
      console.log(`[STARTUP] Drug Social Network Navigator running at http://${HOST}:${PORT}`);
      console.log(`[STARTUP] API available at http://${HOST}:${PORT}/api`);
      console.log(`[STARTUP] Health check at http://${HOST}:${PORT}/api/health`);
    });

    // Handle graceful shutdown
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      console.error('[ERROR] Uncaught Exception:', error);
      shutdown('uncaughtException');
    });

    process.on('unhandledRejection', (reason, promise) => {
      console.error('[ERROR] Unhandled Rejection at:', promise, 'reason:', reason);
    });

  } catch (error) {
    console.error('[STARTUP] Failed to start server:', error);
    process.exit(1);
  }
}

// Start the application
start();
