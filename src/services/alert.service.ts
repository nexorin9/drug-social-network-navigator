/**
 * Alert Service
 * Handles high-risk drug interaction alerts via webhook notifications
 */

import dotenv from 'dotenv';
import winston from 'winston';
import { InteractionRisk, InteractionSeverity } from '../types/drug.types';

dotenv.config();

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
    new winston.transports.File({ filename: 'logs/alert-service.log' }),
  ],
});

// ==================== Alert Configuration ====================

export interface AlertThresholdConfig {
  highRiskThreshold: number;
  moderateRiskThreshold: number;
  enableHighRiskAlert: boolean;
  enableModerateRiskAlert: boolean;
  enableLowRiskAlert: boolean;
  webhookUrl: string;
  webhookTimeout: number;
  retryAttempts: number;
  retryDelayMs: number;
}

export interface AlertConfig extends AlertThresholdConfig {
  alertOnSeverity: {
    high: boolean;
    moderate: boolean;
    low: boolean;
  };
}

export const alertConfig: AlertConfig = {
  highRiskThreshold: parseInt(process.env.ALERT_HIGH_THRESHOLD || '1', 10),
  moderateRiskThreshold: parseInt(process.env.ALERT_MODERATE_THRESHOLD || '3', 10),
  enableHighRiskAlert: process.env.ALERT_ENABLE_HIGH !== 'false',
  enableModerateRiskAlert: process.env.ALERT_ENABLE_MODERATE === 'true',
  enableLowRiskAlert: process.env.ALERT_ENABLE_LOW === 'true',
  webhookUrl: process.env.ALERT_WEBHOOK_URL || '',
  webhookTimeout: parseInt(process.env.ALERT_WEBHOOK_TIMEOUT || '5000', 10),
  retryAttempts: parseInt(process.env.ALERT_RETRY_ATTEMPTS || '3', 10),
  retryDelayMs: parseInt(process.env.ALERT_RETRY_DELAY || '1000', 10),
  alertOnSeverity: {
    high: process.env.ALERT_ON_HIGH !== 'false',
    moderate: process.env.ALERT_ON_MODERATE === 'true',
    low: process.env.ALERT_ON_LOW === 'true',
  },
};

// ==================== Alert Types ====================

export interface Alert {
  id: string;
  timestamp: Date;
  patientId?: string;
  severity: InteractionSeverity;
  riskCount: number;
  message: string;
  risks: InteractionRisk[];
  webhookUrl?: string;
  status: AlertStatus;
  retryCount: number;
}

export type AlertStatus = 'pending' | 'sent' | 'failed' | 'retrying';

export interface AlertResult {
  success: boolean;
  alertId?: string;
  message: string;
  sentTo?: string;
}

// ==================== Alert Log ====================

interface AlertLogEntry {
  alertId: string;
  timestamp: Date;
  patientId?: string;
  severity: InteractionSeverity;
  riskCount: number;
  status: AlertStatus;
  webhookUrl?: string;
  error?: string;
}

const alertLog: AlertLogEntry[] = [];

// ==================== Core Functions ====================

/**
 * Determine if a risk level should trigger an alert based on thresholds
 */
export function shouldTriggerAlert(
  severity: InteractionSeverity,
  highRiskCount: number,
  moderateRiskCount: number
): boolean {
  switch (severity) {
    case 'high':
      return alertConfig.enableHighRiskAlert && highRiskCount >= alertConfig.highRiskThreshold;
    case 'moderate':
      return alertConfig.enableModerateRiskAlert && moderateRiskCount >= alertConfig.moderateRiskThreshold;
    case 'low':
      return alertConfig.enableLowRiskAlert;
    default:
      return false;
  }
}

/**
 * Determine alert priority based on severity
 */
export function getAlertPriority(severity: InteractionSeverity): 'critical' | 'warning' | 'info' {
  switch (severity) {
    case 'high':
      return 'critical';
    case 'moderate':
      return 'warning';
    case 'low':
      return 'info';
    default:
      return 'info';
  }
}

/**
 * Format alert message for webhook payload
 */
function formatAlertMessage(
  patientId: string | undefined,
  severity: InteractionSeverity,
  risks: InteractionRisk[]
): string {
  const severityText = severity === 'high' ? '高风险' : severity === 'moderate' ? '中风险' : '低风险';
  const patientInfo = patientId ? `患者 ${patientId}` : '某患者';
  const riskCount = risks.length;

  const drugPairs = risks
    .map(r => `${r.interaction.drug1Name} + ${r.interaction.drug2Name}`)
    .slice(0, 3)
    .join('、');

  return `${patientInfo}检测到${severityText}药物相互作用风险，共${riskCount}项。主要涉及：${drugPairs}${riskCount > 3 ? '...' : ''}`;
}

/**
 * Create an alert object
 */
export function createAlert(
  patientId: string | undefined,
  severity: InteractionSeverity,
  riskCount: number,
  risks: InteractionRisk[]
): Alert {
  return {
    id: `alert_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    timestamp: new Date(),
    patientId,
    severity,
    riskCount,
    message: formatAlertMessage(patientId, severity, risks),
    risks,
    webhookUrl: alertConfig.webhookUrl,
    status: 'pending',
    retryCount: 0,
  };
}

// ==================== Webhook Notification ====================

export interface WebhookPayload {
  alert: Alert;
  priority: 'critical' | 'warning' | 'info';
  timestamp: string;
  metadata: {
    system: string;
    version: string;
    environment: string;
  };
}

/**
 * Send alert notification via webhook
 */
export async function sendWebhookNotification(alert: Alert): Promise<boolean> {
  if (!alertConfig.webhookUrl) {
    logger.warn('Webhook URL not configured, skipping alert notification');
    return false;
  }

  const payload: WebhookPayload = {
    alert,
    priority: getAlertPriority(alert.severity),
    timestamp: alert.timestamp.toISOString(),
    metadata: {
      system: 'DrugSocialNetworkNavigator',
      version: '1.0.0',
      environment: process.env.NODE_ENV || 'development',
    },
  };

  for (let attempt = 0; attempt <= alertConfig.retryAttempts; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), alertConfig.webhookTimeout);

      const response = await fetch(alertConfig.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'DrugSocialNetworkNavigator/1.0',
          'X-Alert-ID': alert.id,
          'X-Alert-Priority': getAlertPriority(alert.severity),
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        logger.info(`Alert ${alert.id} sent successfully to webhook`);
        return true;
      }

      logger.warn(`Alert ${alert.id} webhook returned status ${response.status}`);
      if (attempt < alertConfig.retryAttempts) {
        await delay(alertConfig.retryDelayMs);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error(`Alert ${alert.id} webhook error (attempt ${attempt + 1}): ${errorMessage}`);
      if (attempt < alertConfig.retryAttempts) {
        await delay(alertConfig.retryDelayMs);
      }
    }
  }

  return false;
}

// ==================== Alert Log Functions ====================

/**
 * Record alert in log
 */
export function logAlert(entry: AlertLogEntry): void {
  alertLog.push(entry);
  logger.info(`Alert logged: ${entry.alertId} - ${entry.status}`);

  // Keep log size manageable (last 1000 entries)
  if (alertLog.length > 1000) {
    alertLog.shift();
  }
}

/**
 * Get recent alert logs
 */
export function getAlertLogs(limit: number = 100): AlertLogEntry[] {
  return alertLog.slice(-limit);
}

/**
 * Get alert statistics
 */
export function getAlertStats(): {
  total: number;
  sent: number;
  failed: number;
  pending: number;
} {
  return {
    total: alertLog.length,
    sent: alertLog.filter(e => e.status === 'sent').length,
    failed: alertLog.filter(e => e.status === 'failed').length,
    pending: alertLog.filter(e => e.status === 'pending' || e.status === 'retrying').length,
  };
}

// ==================== Main Alert Function ====================

/**
 * Process and send alert for high-risk drug interactions
 */
export async function sendRiskAlert(
  patientId: string | undefined,
  severity: InteractionSeverity,
  highRiskCount: number,
  moderateRiskCount: number,
  risks: InteractionRisk[]
): Promise<AlertResult> {
  if (!shouldTriggerAlert(severity, highRiskCount, moderateRiskCount)) {
    return {
      success: false,
      message: 'Alert threshold not reached, no notification sent',
    };
  }

  const alert = createAlert(patientId, severity, risks.length, risks);

  // Log the alert attempt
  logAlert({
    alertId: alert.id,
    timestamp: alert.timestamp,
    patientId,
    severity,
    riskCount: risks.length,
    status: 'pending',
    webhookUrl: alertConfig.webhookUrl,
  });

  // Send webhook notification
  const sent = await sendWebhookNotification(alert);

  // Update log status
  const logEntry = alertLog.find(e => e.alertId === alert.id);
  if (logEntry) {
    logEntry.status = sent ? 'sent' : 'failed';
    if (!sent) {
      logEntry.error = 'Failed to send webhook notification after all retries';
    }
  }

  alert.status = sent ? 'sent' : 'failed';

  return {
    success: sent,
    alertId: alert.id,
    message: sent
      ? `Alert sent successfully for ${severity} risk with ${risks.length} interaction(s)`
      : `Failed to send alert after ${alertConfig.retryAttempts} attempts`,
    sentTo: sent ? alertConfig.webhookUrl : undefined,
  };
}

// ==================== Utility Functions ====================

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Update alert configuration at runtime
 */
export function updateAlertConfig(updates: Partial<AlertThresholdConfig>): void {
  Object.assign(alertConfig, updates);
  if (updates.highRiskThreshold !== undefined) {
    alertConfig.highRiskThreshold = updates.highRiskThreshold;
  }
  if (updates.moderateRiskThreshold !== undefined) {
    alertConfig.moderateRiskThreshold = updates.moderateRiskThreshold;
  }
  logger.info('Alert configuration updated');
}

/**
 * Get current alert configuration
 */
export function getAlertConfig(): AlertConfig {
  return { ...alertConfig };
}

/**
 * Test webhook connectivity
 */
export async function testWebhook(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        test: true,
        timestamp: new Date().toISOString(),
        system: 'DrugSocialNetworkNavigator',
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

// ==================== Test Function ====================

/**
 * Test the alert service
 */
export async function testAlertService(): Promise<void> {
  logger.info('Testing Alert Service...');

  // Test configuration
  console.log('Current alert config:', getAlertConfig());

  // Test alert threshold judgment
  console.log('\n--- Testing shouldTriggerAlert ---');
  console.log('High risk (threshold=1):', shouldTriggerAlert('high', 1, 0));
  console.log('High risk (threshold=2, count=1):', shouldTriggerAlert('high', 1, 0));
  console.log('Moderate risk (threshold=3):', shouldTriggerAlert('moderate', 0, 3));

  // Test alert creation
  console.log('\n--- Testing createAlert ---');
  const sampleRisks: InteractionRisk[] = [
    {
      interaction: {
        id: 'int_001',
        drug1Id: 'drug_001',
        drug1Name: '华法林',
        drug2Id: 'drug_002',
        drug2Name: '阿司匹林',
        severity: 'high',
        description: '增加出血风险',
      },
      involvedOrders: [],
      riskLevel: 'high',
      description: '增加出血风险',
    },
  ];

  const alert = createAlert('patient_001', 'high', 1, sampleRisks);
  console.log('Created alert:', alert);

  // Test webhook (if configured)
  if (alertConfig.webhookUrl) {
    console.log('\n--- Testing webhook notification ---');
    const sent = await sendWebhookNotification(alert);
    console.log('Webhook test result:', sent ? 'SUCCESS' : 'FAILED');
  } else {
    console.log('\n--- Skipping webhook test (no URL configured) ---');
  }

  // Test alert log
  console.log('\n--- Testing alert log ---');
  console.log('Alert stats:', getAlertStats());
  console.log('Recent alerts:', getAlertLogs(5));

  logger.info('Alert Service Test Complete');
}
