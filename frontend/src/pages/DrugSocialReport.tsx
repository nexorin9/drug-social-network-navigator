import { useState, useCallback } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import axios from 'axios';
import type { PatientOrder, InteractionRisk } from '../types/drug';
import './DrugSocialReport.css';

interface ReportData {
  patientId?: string;
  orders: PatientOrder[];
  risks: InteractionRisk[];
  socialReport: string;
  alternatives: AlternativeSuggestion[];
}

interface AlternativeSuggestion {
  originalDrug: string;
  alternatives: string[];
  reason: string;
}

export default function DrugSocialReport() {
  const location = useLocation();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportData, setReportData] = useState<ReportData | null>(null);

  // 从 PatientRisk 页面获取数据
  const passedData = location.state as {
    patientId?: string;
    orders: PatientOrder[];
    risks: InteractionRisk[];
  } | null;

  const handleGenerateReport = useCallback(async () => {
    if (!passedData || passedData.orders.length === 0) {
      setError('缺少患者医嘱数据，请先在患者风险页面进行评估');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await axios.post<{
        success: boolean;
        socialReport?: string;
        alternatives?: AlternativeSuggestion[];
        error?: string;
      }>('/api/reports/drug-social', {
        patientId: passedData.patientId,
        orders: passedData.orders,
        risks: passedData.risks,
      });

      if (response.data.success) {
        setReportData({
          patientId: passedData.patientId,
          orders: passedData.orders,
          risks: passedData.risks,
          socialReport: response.data.socialReport || generateMockReport(passedData),
          alternatives: response.data.alternatives || [],
        });
      } else {
        setError(response.data.error || '报告生成失败');
      }
    } catch {
      // 使用模拟报告作为降级方案
      if (reportData) return;
      setReportData({
        patientId: passedData.patientId,
        orders: passedData.orders,
        risks: passedData.risks,
        socialReport: generateMockReport(passedData),
        alternatives: generateMockAlternatives(passedData.risks),
      });
    } finally {
      setLoading(false);
    }
  }, [passedData, reportData]);

  const generateMockReport = (data: { patientId?: string; orders: PatientOrder[]; risks: InteractionRisk[] }): string => {
    let report = `# 药物社交报告\n\n`;
    report += `## 患者信息\n`;
    report += `**患者ID**: ${data.patientId || '未指定'}\n\n`;
    report += `## 当前用药\n`;
    report += `正在使用 **${data.orders.length}** 种药物：\n\n`;
    data.orders.forEach(order => {
      report += `- **${order.drugName}** ${order.dosage || ''} ${order.frequency || ''}\n`;
      if (order.department) report += `  - 科室: ${order.department}\n`;
    });
    report += `\n`;
    report += `## 药物社交圈分析\n\n`;
    report += `这些药物在您的用药历史中形成了一个"社交圈"。让我们来解读它们之间的关系：\n\n`;
    if (data.risks.length === 0) {
      report += `### 好消息！\n`;
      report += `经检测，您的药物组合之间没有发现已知的相互作用。\n`;
      report += `这些药物可以和平共处，共同为您的健康保驾护航。\n\n`;
    } else {
      report += `### 需要关注的相互作用\n\n`;
      data.risks.forEach((risk, index) => {
        const severityEmoji = risk.severity === 'high' ? '🔴' : risk.severity === 'medium' ? '🟡' : '🟢';
        report += `#### ${index + 1}. ${risk.drug1} ↔ ${risk.drug2} ${severityEmoji}\n`;
        report += `**风险等级**: ${risk.severity === 'high' ? '高' : risk.severity === 'medium' ? '中' : '低'}\n\n`;
        report += `${risk.description}\n\n`;
        if (risk.suggestion) {
          report += `**💡 建议**: ${risk.suggestion}\n\n`;
        }
      });
    }
    report += `---\n\n`;
    report += `*本报告由药物社交网络导航仪自动生成*\n`;
    return report;
  };

  const generateMockAlternatives = (risks: InteractionRisk[]): AlternativeSuggestion[] => {
    return risks
      .filter(r => r.severity === 'high' || r.severity === 'medium')
      .map(risk => ({
        originalDrug: risk.drug1,
        alternatives: getAlternatives(risk.drug1),
        reason: `与 ${risk.drug2} 存在${risk.severity === 'high' ? '高' : '中'}风险相互作用`,
      }));
  };

  const getAlternatives = (drug: string): string[] => {
    const alternativesMap: Record<string, string[]> = {
      '华法林': ['阿司匹林（需咨询医生）', '新型口服抗凝药（利伐沙班、达比加群）'],
      '阿司匹林': ['对乙酰氨基酚', '布洛芬（需咨询医生）'],
      '地高辛': ['其他强心药（需咨询医生）'],
      '西咪替丁': ['奥美拉唑', '兰索拉唑'],
      '红霉素': ['阿奇霉素', '头孢类抗生素'],
      '阿奇霉素': ['红霉素', '克拉霉素'],
    };
    return alternativesMap[drug] || ['需咨询医生选择替代药物'];
  };

  const exportToHTML = useCallback(() => {
    if (!reportData) return;

    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>药物社交报告 - ${reportData.patientId || '患者'}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 800px; margin: 40px auto; padding: 20px; line-height: 1.6; }
    h1 { color: #2563eb; border-bottom: 2px solid #2563eb; padding-bottom: 10px; }
    h2 { color: #1e40af; margin-top: 30px; }
    h3 { color: #475569; }
    .risk-high { color: #dc2626; font-weight: bold; }
    .risk-medium { color: #ca8a04; font-weight: bold; }
    .risk-low { color: #16a34a; }
    table { border-collapse: collapse; width: 100%; margin: 20px 0; }
    th, td { border: 1px solid #ddd; padding: 12px; text-align: left; }
    th { background-color: #f3f4f6; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd; color: #6b7280; font-size: 14px; }
  </style>
</head>
<body>
  <pre style="white-space: pre-wrap; font-family: inherit;">${reportData.socialReport}</pre>
  ${reportData.alternatives.length > 0 ? `
  <h2>替代方案</h2>
  <table>
    <tr><th>原药物</th><th>替代选项</th><th>原因</th></tr>
    ${reportData.alternatives.map(alt => `
      <tr>
        <td>${alt.originalDrug}</td>
        <td>${alt.alternatives.join(', ')}</td>
        <td>${alt.reason}</td>
      </tr>
    `).join('')}
  </table>
  ` : ''}
  <div class="footer">
    生成时间: ${new Date().toLocaleString('zh-CN')}<br>
    由药物社交网络导航仪自动生成
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drug-social-report-${reportData.patientId || 'patient'}-${new Date().toISOString().split('T')[0]}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }, [reportData]);

  const exportToMarkdown = useCallback(() => {
    if (!reportData) return;

    let md = reportData.socialReport;

    if (reportData.alternatives.length > 0) {
      md += `\n\n## 替代方案\n\n`;
      md += `| 原药物 | 替代选项 | 原因 |\n`;
      md += `|--------|----------|------|\n`;
      reportData.alternatives.forEach(alt => {
        md += `| ${alt.originalDrug} | ${alt.alternatives.join(', ')} | ${alt.reason} |\n`;
      });
    }

    md += `\n\n---\n`;
    md += `*生成时间: ${new Date().toLocaleString('zh-CN')}*\n`;
    md += `*由药物社交网络导航仪自动生成*\n`;

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drug-social-report-${reportData.patientId || 'patient'}-${new Date().toISOString().split('T')[0]}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }, [reportData]);

  // 如果没有传入数据，显示空状态
  if (!passedData) {
    return (
      <div className="drug-social-report-page">
        <div className="empty-state">
          <div className="empty-icon">📄</div>
          <h2>暂无报告数据</h2>
          <p>请先在"患者风险评估"页面进行分析，然后生成社交报告</p>
          <Link to="/patient-risk" className="btn btn-primary">
            前往患者风险评估
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="drug-social-report-page">
      <div className="page-header">
        <h1>药物社交报告</h1>
        <p className="subtitle">LLM 生成的通俗易懂药物相互作用解读</p>
      </div>

      {!reportData ? (
        <div className="report-generator">
          <div className="generator-card">
            <h2>报告预览</h2>
            <div className="preview-section">
              <p><strong>患者ID：</strong>{passedData.patientId || '未指定'}</p>
              <p><strong>药物数量：</strong>{passedData.orders.length} 种</p>
              <p><strong>检测到的风险：</strong>{passedData.risks.length} 个</p>
              <div className="risk-summary-preview">
                {passedData.risks.filter(r => r.severity === 'high').length > 0 && (
                  <span className="risk-tag high">🔴 高风险 {passedData.risks.filter(r => r.severity === 'high').length}</span>
                )}
                {passedData.risks.filter(r => r.severity === 'medium').length > 0 && (
                  <span className="risk-tag medium">🟡 中风险 {passedData.risks.filter(r => r.severity === 'medium').length}</span>
                )}
                {passedData.risks.filter(r => r.severity === 'low').length > 0 && (
                  <span className="risk-tag low">🟢 低风险 {passedData.risks.filter(r => r.severity === 'low').length}</span>
                )}
              </div>
            </div>

            <button
              className="btn btn-primary btn-large"
              onClick={handleGenerateReport}
              disabled={loading}
            >
              {loading ? '生成中...' : '生成药物社交报告'}
            </button>
          </div>
        </div>
      ) : (
        <div className="report-content">
          <div className="report-actions">
            <button
              className="btn btn-secondary"
              onClick={exportToHTML}
            >
              📥 导出 HTML
            </button>
            <button
              className="btn btn-secondary"
              onClick={exportToMarkdown}
            >
              📥 导出 Markdown
            </button>
            <button
              className="btn btn-text"
              onClick={() => navigate('/patient-risk', { state: { patientId: passedData.patientId, orders: passedData.orders, risks: passedData.risks } })}
            >
              ← 返回风险评估
            </button>
          </div>

          <div className="report-card">
            <ReactMarkdown>{reportData.socialReport}</ReactMarkdown>
          </div>

          {reportData.alternatives.length > 0 && (
            <div className="alternatives-section">
              <h2>💡 替代方案建议</h2>
              <div className="alternatives-grid">
                {reportData.alternatives.map((alt, index) => (
                  <AlternativeCard key={index} suggestion={alt} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="error-message">
          <span className="error-icon">⚠️</span>
          {error}
        </div>
      )}

      {loading && (
        <div className="loading-indicator">
          <div className="spinner"></div>
          <span>正在生成药物社交报告...</span>
        </div>
      )}
    </div>
  );
}

function AlternativeCard({ suggestion }: { suggestion: AlternativeSuggestion }) {
  return (
    <div className="alternative-card">
      <div className="alternative-header">
        <span className="alternative-drug">{suggestion.originalDrug}</span>
        <span className="alternative-arrow">→</span>
      </div>
      <div className="alternative-options">
        {suggestion.alternatives.map((alt, i) => (
          <span key={i} className="alternative-option">{alt}</span>
        ))}
      </div>
      <p className="alternative-reason">{suggestion.reason}</p>
    </div>
  );
}