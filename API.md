# Drug Social Network Navigator - API 文档

药物社交网络导航仪后端 REST API 完整文档。

## 基础信息

- **Base URL**: `http://localhost:3000/api`
- **Content-Type**: `application/json`
- **认证**: 暂无（开发版本）

---

## 目录

1. [健康检查](#健康检查)
2. [药物管理](#药物管理)
3. [患者风险评估](#患者风险评估)
4. [报告生成](#报告生成)

---

## 健康检查

### GET /api/health

基础健康检查。

**响应示例:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-20T10:30:00.000Z",
  "version": "1.0.0"
}
```

---

### GET /api/health/detailed

详细健康检查，包含数据库和 LLM 服务状态。

**响应示例:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-20T10:30:00.000Z",
  "services": {
    "database": true,
    "llm": true
  },
  "version": "1.0.0"
}
```

| status 值 | 说明 |
|-----------|------|
| `healthy` | 所有服务正常 |
| `degraded` | 数据库正常，LLM 未配置 |
| `unhealthy` | 数据库连接失败 |

---

### GET /api/health/db

数据库连接检查。

**响应示例:**
```json
{
  "success": true,
  "status": "connected",
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

---

### GET /api/health/llm

LLM 服务检查。

**响应示例:**
```json
{
  "success": true,
  "configured": true,
  "provider": "openai",
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

---

## 药物管理

### GET /api/drugs

列出所有药物，支持分页和过滤。

**查询参数:**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| q | string | 否 | 搜索关键词（药品名称） |
| drugClass | string | 否 | 药物类别过滤 |
| category | string | 否 | 药物分类过滤 |
| limit | number | 否 | 返回数量限制（默认 100） |
| offset | number | 否 | 偏移量（默认 0） |

**响应示例:**
```json
{
  "success": true,
  "data": [
    {
      "id": "rx_197361",
      "name": "华法林",
      "drugClass": "抗凝血药",
      "category": " anticoagulant"
    }
  ],
  "total": 36
}
```

---

### GET /api/drugs/severe/interactions

获取所有高严重程度的药物相互作用。

**响应示例:**
```json
{
  "success": true,
  "data": {
    "high": 15,
    "moderate": 35,
    "low": 10
  }
}
```

---

### GET /api/drugs/stats

获取药物图谱统计信息。

**响应示例:**
```json
{
  "success": true,
  "data": {
    "severityDistribution": {
      "high": 15,
      "moderate": 35,
      "low": 10
    }
  }
}
```

---

### GET /api/drugs/:name

根据名称获取特定药物详情。

**路径参数:**

| 参数 | 类型 | 说明 |
|------|------|------|
| name | string | 药品名称 |

**响应示例:**
```json
{
  "success": true,
  "data": {
    "id": "rx_197361",
    "name": "华法林",
    "drugClass": "抗凝血药",
    "category": "anticoagulant"
  }
}
```

**错误响应 (404):**
```json
{
  "success": false,
  "error": "Drug not found: 华法林"
}
```

---

### GET /api/drugs/:name/interactions

获取特定药物的所有相互作用关系。

**路径参数:**

| 参数 | 类型 | 说明 |
|------|------|------|
| name | string | 药品名称 |

**响应示例:**
```json
{
  "success": true,
  "data": [
    {
      "id": "int_001",
      "drug1Name": "华法林",
      "drug2Name": "阿司匹林",
      "severity": "high",
      "description": "华法林与阿司匹林联用会增加出血风险",
      "mechanism": "阿司匹林抑制血小板聚集，与华法林抗凝作用协同",
      "recommendation": "避免合用，如必须使用需密切监测凝血功能"
    }
  ],
  "drug": {
    "id": "rx_197361",
    "name": "华法林"
  },
  "total": 5
}
```

---

## 患者风险评估

### POST /api/patients/risk-assessment

评估患者的药物相互作用风险。

**请求体:**

```json
{
  "patientId": "P001",
  "orders": [
    {
      "orderId": "ORD001",
      "patientId": "P001",
      "drugId": "rx_197361",
      "drugName": "华法林",
      "dosage": "3mg",
      "frequency": "QD",
      "route": "口服",
      "department": "心内科",
      "prescriber": "李医生",
      "orderDate": "2024-01-15"
    }
  ],
  "includeCrossDepartment": true
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| patientId | string | 否 | 患者ID |
| orders | array | **是** | 患者医嘱列表 |
| includeCrossDepartment | boolean | 否 | 是否包含跨科室风险（默认 true） |

**响应示例:**
```json
{
  "success": true,
  "patientId": "P001",
  "risks": [
    {
      "interaction": {
        "id": "int_002",
        "drug1Name": "地高辛",
        "drug2Name": "胺碘酮",
        "severity": "high",
        "description": "胺碘酮增加地高辛血药浓度，可能导致地高辛中毒"
      },
      "involvedOrders": ["ORD002", "ORD003"],
      "riskScore": 10
    }
  ],
  "crossDepartmentRisks": [
    {
      "departments": ["心内科", "消化内科"],
      "risks": [...]
    }
  ],
  "totalRisks": 3,
  "highRiskCount": 1,
  "moderateRiskCount": 1,
  "lowRiskCount": 1
}
```

---

### POST /api/patients/cross-department-risks

识别跨科室药物相互作用风险。

**请求体:**

```json
{
  "patientId": "P001",
  "orders": [...]
}
```

**响应示例:**
```json
{
  "success": true,
  "patientId": "P001",
  "risks": [
    {
      "departments": ["心内科", "消化内科"],
      "drugs": ["氯吡格雷", "奥美拉唑"],
      "riskLevel": "moderate",
      "description": "奥美拉唑可能降低氯吡格雷的抗血小板效果"
    }
  ],
  "totalCrossDeptRisks": 1
}
```

---

### POST /api/patients/batch-risk-assessment

批量评估多个患者的药物相互作用风险。

**请求体:**

```json
{
  "patients": [
    {
      "patientId": "P001",
      "orders": [...]
    },
    {
      "patientId": "P002",
      "orders": [...]
    }
  ],
  "includeCrossDepartment": true
}
```

**响应示例:**
```json
{
  "success": true,
  "results": [
    {
      "patientId": "P001",
      "risks": [...],
      "totalRisks": 3
    },
    {
      "patientId": "P002",
      "risks": [...],
      "totalRisks": 1
    }
  ],
  "summary": {
    "totalPatients": 2,
    "totalRisks": 4,
    "highRiskPatients": 1
  }
}
```

---

## 报告生成

### POST /api/reports/drug-social

生成患者综合药物社交报告。

**请求体:**

```json
{
  "patientId": "P001",
  "interactionRisks": [
    {
      "interaction": {
        "id": "int_002",
        "drug1Name": "地高辛",
        "drug2Name": "胺碘酮",
        "severity": "high",
        "description": "胺碘酮增加地高辛血药浓度"
      },
      "involvedOrders": [
        {
          "orderId": "ORD002",
          "drugName": "地高辛",
          "department": "心内科"
        }
      ]
    }
  ],
  "reportType": "patient",
  "stream": false
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| patientId | string | 否 | 患者ID |
| interactionRisks | array | **是** | 相互作用风险列表 |
| reportType | string | 否 | 报告类型：`single`、`patient`、`batch`（默认 `patient`） |
| stream | boolean | 否 | 是否使用流式输出（默认 false） |

**流式响应:**

当 `stream: true` 时，响应类型为 `text/event-stream`。

```
data: {"content": "## 药物社交报告\n"}

data: {"content": "### 患者 P001 的药物相互作用分析\n"}
...
data: [DONE]
```

**非流式响应示例:**
```json
{
  "success": true,
  "report": "## 药物社交报告\n\n### 患者 P001 的药物相互作用分析\n\n...",
  "stream": false,
  "message": "报告生成成功"
}
```

---

### POST /api/reports/single-interaction

生成单个药物相互作用的详细报告。

**请求体:**

```json
{
  "drug1Name": "华法林",
  "drug2Name": "阿司匹林",
  "severity": "high",
  "description": "华法林与阿司匹林联用会增加出血风险",
  "mechanism": "阿司匹林抑制血小板聚集，与华法林抗凝作用协同",
  "recommendation": "避免合用，如必须使用需密切监测凝血功能",
  "orders": []
}
```

**响应示例:**
```json
{
  "success": true,
  "report": "## 药物相互作用报告\n\n### 🔴 高风险：华法林 + 阿司匹林\n\n...",
  "message": "报告生成成功"
}
```

---

### POST /api/reports/alternatives

生成替代药物建议。

**请求体:**

```json
{
  "originalDrug": "华法林",
  "interaction": {
    "drug1Name": "华法林",
    "drug2Name": "阿司匹林",
    "severity": "high",
    "description": "华法林与阿司匹林联用会增加出血风险"
  },
  "patientOrder": {
    "orderId": "ORD001",
    "drugName": "华法林",
    "dosage": "3mg",
    "department": "心内科"
  }
}
```

**响应示例:**
```json
{
  "success": true,
  "alternatives": [
    {
      "drugName": "利伐沙班",
      "reason": "新型口服抗凝药，与阿司匹林联用出血风险较低",
      "dosageRecommendation": "20mg QD"
    }
  ],
  "message": "替代建议生成成功"
}
```

---

### POST /api/reports/risk-summary

从风险列表生成风险概览统计。

**请求体:**

```json
{
  "risks": [
    {
      "interaction": {
        "severity": "high"
      },
      "riskScore": 10
    },
    {
      "interaction": {
        "severity": "moderate"
      },
      "riskScore": 5
    }
  ]
}
```

**响应示例:**
```json
{
  "success": true,
  "data": {
    "totalRisks": 2,
    "highRiskCount": 1,
    "moderateRiskCount": 1,
    "lowRiskCount": 0,
    "totalRiskScore": 15,
    "riskLevel": "high"
  }
}
```

---

## 错误响应

所有 API 错误响应遵循以下格式：

```json
{
  "success": false,
  "error": "错误描述信息"
}
```

### 常见 HTTP 状态码

| 状态码 | 说明 |
|--------|------|
| 200 | 请求成功 |
| 400 | 请求参数错误 |
| 404 | 资源不存在 |
| 500 | 服务器内部错误 |

---

## 数据类型定义

### DrugInteraction

```typescript
interface DrugInteraction {
  id: string;
  drug1Id: string;
  drug1Name: string;
  drug2Id: string;
  drug2Name: string;
  severity: 'high' | 'moderate' | 'low';
  description: string;
  mechanism?: string;
  recommendation?: string;
  source?: string;
}
```

### PatientOrder

```typescript
interface PatientOrder {
  orderId: string;
  patientId: string;
  drugId: string;
  drugName: string;
  dosage: string;
  frequency?: string;
  route?: string;
  department: string;
  prescriber?: string;
  orderDate: string;
}
```

### InteractionRisk

```typescript
interface InteractionRisk {
  interaction: DrugInteraction;
  involvedOrders: PatientOrder[];
  riskScore: number;
}
```
