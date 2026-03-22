import { useState, useCallback, useRef } from 'react';
import axios from 'axios';
import type { PatientOrder, InteractionRisk, CrossDepartmentRisk } from '../types/drug';
import './PatientRisk.css';

interface RiskAssessmentResult {
  patientId?: string;
  risks: InteractionRisk[];
  crossDepartmentRisks?: CrossDepartmentRisk[];
  totalRisks: number;
  highRiskCount: number;
  moderateRiskCount: number;
  lowRiskCount: number;
}

export default function PatientRisk() {
  const [orders, setOrders] = useState<PatientOrder[]>([]);
  const [patientId, setPatientId] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RiskAssessmentResult | null>(null);
  const [showResults, setShowResults] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setError(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const lines = text.trim().split('\n');
        const headers = lines[0].split(',').map(h => h.trim().toLowerCase());

        // Find column indices
        const colMap: Record<string, number> = {};
        headers.forEach((h, i) => {
          if (h.includes('patient') && h.includes('id')) colMap.patientId = i;
          else if (h.includes('drug') || h.includes('medication')) colMap.drugName = i;
          else if (h.includes('dosage') || h.includes('dose')) colMap.dosage = i;
          else if (h.includes('frequency') || h.includes('freq')) colMap.frequency = i;
          else if (h.includes('department') || h.includes('dept')) colMap.department = i;
          else if (h.includes('prescriber') || h.includes('doctor')) colMap.prescriber = i;
          else if (h.includes('date') || h.includes('time')) colMap.orderDate = i;
        });

        if (colMap.drugName === undefined) {
          setError('CSV 文件缺少药物名称列');
          return;
        }

        const parsedOrders: PatientOrder[] = [];
        const patientIdSet = new Set<string>();

        for (let i = 1; i < lines.length; i++) {
          const values = lines[i].split(',').map(v => v.trim());
          if (values.length < 2 || !values[colMap.drugName]) continue;

          const orderPatientId = colMap.patientId !== undefined ? values[colMap.patientId] : `P${String(i).padStart(3, '0')}`;
          patientIdSet.add(orderPatientId);

          parsedOrders.push({
            id: `order-${i}`,
            patientId: orderPatientId,
            drugName: values[colMap.drugName] || '',
            dosage: colMap.dosage !== undefined ? values[colMap.dosage] : '',
            frequency: colMap.frequency !== undefined ? values[colMap.frequency] : '',
            department: colMap.department !== undefined ? values[colMap.department] : '',
            prescriber: colMap.prescriber !== undefined ? values[colMap.prescriber] : '',
            orderDate: colMap.orderDate !== undefined ? values[colMap.orderDate] : new Date().toISOString().split('T')[0],
          });
        }

        setOrders(parsedOrders);
        if (patientIdSet.size === 1) {
          setPatientId([...patientIdSet][0]);
        }
      } catch {
        setError('文件解析失败，请检查 CSV 格式');
      }
    };
    reader.onerror = () => setError('文件读取失败');
    reader.readAsText(file);
  }, []);

  const handleManualAdd = useCallback(() => {
    const drugName = prompt('请输入药物名称：');
    if (!drugName) return;

    const dosage = prompt('请输入剂量（可选）：') || '';
    const frequency = prompt('请输入用药频率（可选）：') || '';
    const department = prompt('请输入科室（可选）：') || '';
    const prescriber = prompt('请输入处方医生（可选）：') || '';
    const orderDate = new Date().toISOString().split('T')[0];

    const newOrder: PatientOrder = {
      id: `order-${Date.now()}`,
      patientId: patientId || 'MANUAL',
      drugName,
      dosage,
      frequency,
      department,
      prescriber,
      orderDate,
    };

    setOrders(prev => [...prev, newOrder]);
  }, [patientId]);

  const handleRemoveOrder = useCallback((orderId: string) => {
    setOrders(prev => prev.filter(o => o.id !== orderId));
  }, []);

  const handleClearOrders = useCallback(() => {
    setOrders([]);
    setFileName('');
    setPatientId('');
    setResult(null);
    setShowResults(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleAssess = useCallback(async () => {
    if (orders.length === 0) {
      setError('请先上传医嘱数据或手动添加药物');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await axios.post<RiskAssessmentResult & { success: boolean; message?: string }>('/api/patients/risk-assessment', {
        patientId: patientId || undefined,
        orders,
        includeCrossDepartment: true,
      });

      if (response.data.success) {
        setResult({
          patientId: response.data.patientId,
          risks: response.data.risks,
          crossDepartmentRisks: response.data.crossDepartmentRisks,
          totalRisks: response.data.totalRisks,
          highRiskCount: response.data.highRiskCount,
          moderateRiskCount: response.data.moderateRiskCount,
          lowRiskCount: response.data.lowRiskCount,
        });
        setShowResults(true);
      } else {
        setError(response.data.message || '风险评估失败');
      }
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || err.response?.data?.message || err.message || '风险评估请求失败');
      } else {
        setError('风险评估请求失败');
      }
    } finally {
      setLoading(false);
    }
  }, [orders, patientId]);

  const handleFileInputClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const uniqueDepartments = [...new Set(orders.map(o => o.department).filter(Boolean))];

  return (
    <div className="patient-risk-page">
      <div className="page-header">
        <h1>患者风险评估</h1>
        <p className="subtitle">上传患者医嘱数据，检测药物相互作用风险</p>
      </div>

      <div className="upload-section">
        <div className="upload-card">
          <h2>医嘱数据上传</h2>

          <div className="file-upload-area" onClick={handleFileInputClick}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleFileUpload}
              style={{ display: 'none' }}
            />
            <div className="upload-icon">📁</div>
            <p className="upload-text">点击上传 CSV 文件</p>
            <p className="upload-hint">支持从 HIS 导出的患者医嘱数据</p>
            {fileName && <p className="file-name">已选择: {fileName}</p>}
          </div>

          <div className="divider">
            <span>或</span>
          </div>

          <button className="btn btn-secondary" onClick={handleManualAdd}>
            手动添加药物
          </button>
        </div>

        {orders.length > 0 && (
          <div className="orders-card">
            <div className="orders-header">
              <h3>已添加的药物 ({orders.length})</h3>
              <button className="btn btn-text" onClick={handleClearOrders}>
                清除全部
              </button>
            </div>

            {uniqueDepartments.length > 0 && (
              <div className="department-tags">
                <span className="department-label">涉及科室：</span>
                {uniqueDepartments.map(dept => (
                  <span key={dept} className="department-tag">{dept}</span>
                ))}
              </div>
            )}

            <div className="orders-list">
              {orders.map(order => (
                <div key={order.id} className="order-item">
                  <div className="order-info">
                    <span className="order-drug">{order.drugName}</span>
                    {order.dosage && <span className="order-dosage">{order.dosage}</span>}
                    {order.frequency && <span className="order-frequency">{order.frequency}</span>}
                    {order.department && <span className="order-department">{order.department}</span>}
                  </div>
                  <button
                    className="btn btn-icon"
                    onClick={() => handleRemoveOrder(order.id)}
                    title="移除"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <div className="patient-id-input">
              <label htmlFor="patientId">患者ID（可选）：</label>
              <input
                id="patientId"
                type="text"
                value={patientId}
                onChange={e => setPatientId(e.target.value)}
                placeholder="例如：P001"
              />
            </div>

            <button
              className="btn btn-primary btn-large"
              onClick={handleAssess}
              disabled={loading}
            >
              {loading ? '评估中...' : '开始风险评估'}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="error-message">
          <span className="error-icon">⚠️</span>
          {error}
        </div>
      )}

      {loading && (
        <div className="loading-indicator">
          <div className="spinner"></div>
          <span>正在进行风险评估...</span>
        </div>
      )}

      {showResults && result && (
        <div className="results-section">
          <div className="results-header">
            <h2>风险评估结果</h2>
            <div className="result-summary">
              <div className={`summary-badge badge-high ${result.highRiskCount === 0 ? 'zero' : ''}`}>
                <span className="badge-count">{result.highRiskCount}</span>
                <span className="badge-label">高风险</span>
              </div>
              <div className={`summary-badge badge-medium ${result.moderateRiskCount === 0 ? 'zero' : ''}`}>
                <span className="badge-count">{result.moderateRiskCount}</span>
                <span className="badge-label">中风险</span>
              </div>
              <div className={`summary-badge badge-low ${result.lowRiskCount === 0 ? 'zero' : ''}`}>
                <span className="badge-count">{result.lowRiskCount}</span>
                <span className="badge-label">低风险</span>
              </div>
            </div>
          </div>

          {result.risks.length === 0 ? (
            <div className="no-risks">
              <div className="no-risks-icon">✅</div>
              <h3>未发现药物相互作用风险</h3>
              <p>患者使用的药物组合安全，未检测到已知相互作用</p>
            </div>
          ) : (
            <div className="risks-list">
              <h3>检测到的相互作用风险</h3>
              {result.risks.map((risk, index) => (
                <RiskCard key={`${risk.drug1}-${risk.drug2}-${index}`} risk={risk} />
              ))}
            </div>
          )}

          {result.crossDepartmentRisks && result.crossDepartmentRisks.length > 0 && (
            <div className="cross-dept-section">
              <h3>跨科室风险分析</h3>
              <p className="cross-dept-hint">以下药物来自不同科室，可能存在额外风险</p>
              {result.crossDepartmentRisks.map((cdr, index) => (
                <div key={index} className="cross-dept-card">
                  <div className="cross-dept-header">
                    <span className="cross-dept-drugs">{cdr.drug1} ↔ {cdr.drug2}</span>
                    <span className="cross-dept-depts">
                      {cdr.departments.join(', ')}
                    </span>
                  </div>
                  <p className="cross-dept-description">{cdr.description}</p>
                  {cdr.suggestion && (
                    <p className="cross-dept-suggestion">
                      <strong>建议：</strong>{cdr.suggestion}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!showResults && orders.length === 0 && !loading && (
        <div className="empty-state">
          <div className="empty-icon">📋</div>
          <h2>上传患者医嘱数据</h2>
          <p>上传 CSV 文件或手动添加药物，开始风险评估</p>
          <div className="empty-tips">
            <h3>CSV 格式说明</h3>
            <p>支持包含以下列的 CSV 文件：patient_id, drug_name, dosage, frequency, department, prescriber, order_date</p>
          </div>
        </div>
      )}
    </div>
  );
}

function RiskCard({ risk }: { risk: InteractionRisk }) {
  const severityConfig = {
    high: { label: '高风险', className: 'risk-high', icon: '🔴' },
    medium: { label: '中风险', className: 'risk-medium', icon: '🟡' },
    low: { label: '低风险', className: 'risk-low', icon: '🟢' },
  };

  const config = severityConfig[risk.severity];

  return (
    <div className={`risk-card ${config.className}`}>
      <div className="risk-header">
        <div className="risk-drugs">
          <span className="risk-icon">{config.icon}</span>
          <span className="risk-drug-pair">{risk.drug1} ↔ {risk.drug2}</span>
        </div>
        <span className="risk-severity-badge">{config.label}</span>
      </div>
      <p className="risk-description">{risk.description}</p>
      {risk.departments && risk.departments.length > 0 && (
        <p className="risk-departments">
          <strong>涉及科室：</strong>{risk.departments.join(', ')}
        </p>
      )}
      {risk.suggestion && (
        <p className="risk-suggestion">
          <strong>建议：</strong>{risk.suggestion}
        </p>
      )}
    </div>
  );
}