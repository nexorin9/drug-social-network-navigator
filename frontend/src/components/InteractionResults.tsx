import type { Drug, DrugInteraction } from '../types/drug';
import './InteractionResults.css';

interface InteractionResultsProps {
  drug: Drug;
  interactions: DrugInteraction[];
}

function SeverityBadge({ severity }: { severity: 'high' | 'medium' | 'low' }) {
  const config = {
    high: { label: '高风险', className: 'severity-high' },
    medium: { label: '中风险', className: 'severity-medium' },
    low: { label: '低风险', className: 'severity-low' },
  };
  const { label, className } = config[severity];
  return <span className={`severity-badge ${className}`}>{label}</span>;
}

export default function InteractionResults({ drug, interactions }: InteractionResultsProps) {
  const highSeverity = interactions.filter((i) => i.severity === 'high');
  const mediumSeverity = interactions.filter((i) => i.severity === 'medium');
  const lowSeverity = interactions.filter((i) => i.severity === 'low');

  return (
    <div className="interaction-results">
      <div className="drug-info-card">
        <h2 className="drug-name">{drug.name}</h2>
        {drug.genericName && <p className="drug-generic">通用名：{drug.genericName}</p>}
        {drug.brandNames && drug.brandNames.length > 0 && (
          <p className="drug-brands">品牌：{drug.brandNames.join('、')}</p>
        )}
        {drug.drugClass && <p className="drug-class">药物类别：{drug.drugClass}</p>}
        {drug.category && <p className="drug-category">分类：{drug.category}</p>}
        {drug.description && <p className="drug-description">{drug.description}</p>}
      </div>

      <div className="interactions-summary">
        <h3>相互作用概览</h3>
        <div className="summary-stats">
          <div className="stat-item stat-high">
            <span className="stat-count">{highSeverity.length}</span>
            <span className="stat-label">高风险</span>
          </div>
          <div className="stat-item stat-medium">
            <span className="stat-count">{mediumSeverity.length}</span>
            <span className="stat-label">中风险</span>
          </div>
          <div className="stat-item stat-low">
            <span className="stat-count">{lowSeverity.length}</span>
            <span className="stat-label">低风险</span>
          </div>
        </div>
      </div>

      {interactions.length === 0 ? (
        <div className="no-interactions">
          <p>未发现该药物的相互作用记录</p>
        </div>
      ) : (
        <div className="interactions-list">
          <h3>相互作用详情</h3>
          {interactions.map((interaction) => (
            <div key={interaction.id} className={`interaction-card severity-${interaction.severity}`}>
              <div className="interaction-header">
                <span className="interaction-drugs">
                  {interaction.drug1} ↔ {interaction.drug2}
                </span>
                <SeverityBadge severity={interaction.severity} />
              </div>
              <p className="interaction-description">{interaction.description}</p>
              {interaction.mechanism && (
                <p className="interaction-mechanism">
                  <strong>机制：</strong>{interaction.mechanism}
                </p>
              )}
              {interaction.suggestion && (
                <p className="interaction-suggestion">
                  <strong>建议：</strong>{interaction.suggestion}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
