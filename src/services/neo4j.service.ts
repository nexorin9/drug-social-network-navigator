import neo4j, { Driver, Session } from 'neo4j-driver';
import { getNeo4jConfig, Neo4jConfig } from '../config/db';
import winston from 'winston';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ level, message, timestamp }) => {
      return `${timestamp} [${level.toUpperCase()}]: ${message}`;
    })
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'logs/neo4j.log' }),
  ],
});

class Neo4jService {
  private driver: Driver | null = null;
  private config: Neo4jConfig;

  constructor() {
    this.config = getNeo4jConfig();
  }

  /**
   * Initialize the Neo4j driver connection
   */
  public async initialize(): Promise<void> {
    try {
      this.driver = neo4j.driver(
        this.config.uri,
        neo4j.auth.basic(this.config.username, this.config.password),
        {
          maxConnectionPoolSize: 50,
          connectionAcquisitionTimeout: 10000,
        }
      );
      logger.info(`Neo4j driver initialized for ${this.config.uri}`);
    } catch (error) {
      logger.error('Failed to initialize Neo4j driver:', error);
      throw error;
    }
  }

  /**
   * Get a new session from the driver
   */
  public getSession(): Session {
    if (!this.driver) {
      throw new Error('Neo4j driver not initialized. Call initialize() first.');
    }
    return this.driver.session({
      database: this.config.database,
    });
  }

  /**
   * Test the Neo4j connection
   */
  public async testConnection(): Promise<boolean> {
    let session: Session | null = null;
    try {
      if (!this.driver) {
        await this.initialize();
      }

      session = this.getSession();
      const result = await session.run('RETURN 1 AS test');
      const record = result.records[0];
      const testValue = record.get('test');

      if (testValue === 1) {
        logger.info('Neo4j connection test successful');
        return true;
      }
      return false;
    } catch (error) {
      logger.error('Neo4j connection test failed:', error);
      return false;
    } finally {
      if (session) {
        await session.close();
      }
    }
  }

  /**
   * Execute a read query
   */
  public async readQuery<T>(cypher: string, params?: Record<string, unknown>): Promise<T[]> {
    const session = this.getSession();
    try {
      const result = await session.run(cypher, params);
      return result.records.map((record: any) => {
        const obj: Record<string, unknown> = {};
        record.keys.forEach((key: string) => {
          obj[key] = record.get(key);
        });
        return obj as T;
      });
    } finally {
      await session.close();
    }
  }

  /**
   * Execute a write query
   */
  public async writeQuery<T>(cypher: string, params?: Record<string, unknown>): Promise<T[]> {
    const session = this.getSession();
    try {
      const result = await session.run(cypher, params);
      return result.records.map((record: any) => {
        const obj: Record<string, unknown> = {};
        record.keys.forEach((key: string) => {
          obj[key] = record.get(key);
        });
        return obj as T;
      });
    } finally {
      await session.close();
    }
  }

  /**
   * Close the driver connection
   */
  public async close(): Promise<void> {
    if (this.driver) {
      await this.driver.close();
      this.driver = null;
      logger.info('Neo4j driver closed');
    }
  }

  /**
   * Check if driver is initialized
   */
  public isInitialized(): boolean {
    return this.driver !== null;
  }
}

export const neo4jService = new Neo4jService();
export default neo4jService;
