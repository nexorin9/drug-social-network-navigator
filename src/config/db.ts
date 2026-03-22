import dotenv from 'dotenv';
import { Driver, Session } from 'neo4j-driver';

dotenv.config();

export interface Neo4jConfig {
  uri: string;
  username: string;
  password: string;
  database?: string;
}

export const neo4jConfig: Neo4jConfig = {
  uri: process.env.NEO4J_URI || 'bolt://localhost:7687',
  username: process.env.NEO4J_USER || 'neo4j',
  password: process.env.NEO4J_PASSWORD || 'password',
  database: process.env.NEO4J_DATABASE || 'neo4j',
};

export function getNeo4jConfig(): Neo4jConfig {
  return neo4jConfig;
}

export function validateNeo4jConfig(): boolean {
  const config = getNeo4jConfig();
  return !!(
    config.uri &&
    config.username &&
    config.password
  );
}
