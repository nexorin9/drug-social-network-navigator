# Drug Social Network Navigator

药物社交网络导航仪 - 构建药物相互作用知识图谱，聚合患者全院医嘱数据，检测跨科室开药风险，用 LLM 生成通俗易懂的"药物社交报告"，帮助医生理解联合用药的潜在风险并提供替代方案。

## 项目简介

本项目旨在通过图数据库和 LLM 技术，构建一个智能化的药物相互作用检测和报告系统。主要功能包括：

- **药物知识图谱**：基于 Neo4j 构建药物-药物相互作用网络
- **患者风险评估**：分析患者全院医嘱，检测药物相互作用风险
- **跨科室风险识别**：识别不同科室开具药物之间的潜在冲突
- **智能报告生成**：使用 LLM（GPT-4/Claude）生成通俗易懂的药物社交报告
- **可视化展示**：提供药物关系网络和风险报告的可视化界面
- **风险告警通知**：支持 Webhook 方式的高风险告警通知

## 技术栈

- **后端**：Node.js + TypeScript + Express
- **图数据库**：Neo4j（支持 Docker 部署）
- **前端**：React + Vite + TypeScript + D3.js
- **LLM**：OpenAI GPT-4 / Anthropic Claude
- **测试**：Jest + ts-jest

## 快速开始

### 环境要求

- Node.js 18+
- Neo4j 4.4+ (或 Docker)
- npm 或 yarn

### 安装依赖

```bash
npm install
```

### 配置环境

复制 `.env.example` 为 `.env`，填写必要的配置：

```bash
cp .env.example .env
```

编辑 `.env` 文件，主要配置项：

```env
# Neo4j 配置
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=your_password

# LLM 配置 (选择其一)
LLM_PROVIDER=openai
OPENAI_API_KEY=your_openai_api_key
# 或
ANTHROPIC_API_KEY=your_anthropic_api_key
```

详细配置说明请参考 [ENV_CONFIG.md](ENV_CONFIG.md)。

### 启动服务

#### 方式一：Docker Compose（推荐）

```bash
# 启动所有服务（后端 + Neo4j + 前端）
docker-compose up -d

# 查看服务状态
docker-compose ps
```

#### 方式二：本地开发

```bash
# 1. 启动 Neo4j（Docker）
docker run -d \
  --name neo4j \
  -p 7474:7474 -p 7687:7687 \
  -e NEO4J_AUTH=neo4j/your_password \
  neo4j:4.4

# 2. 启动后端
npm run dev

# 3. 启动前端（另一个终端）
cd frontend
npm run dev
```

#### 方式三：无外部依赖模式

项目支持 Mock 模式，无需 Neo4j 和 LLM API 即可运行演示：

```bash
# 使用 CLI 演示
npm run cli -- demo

# 启动 API（Mock 模式）
npm run dev:mock
```

### 构建生产版本

```bash
# 构建后端
npm run build

# 构建前端
cd frontend && npm run build
```

## CLI 工具

项目提供命令行工具，支持批量检测和报告生成：

```bash
# 查看帮助
npm run cli -- --help

# 检查单患者风险（Mock 模式）
npm run cli -- check --patient P001 --drugs "华法林,阿司匹林" --mock

# 批量检测
npm run cli -- batch --file data/患者医嘱样例.csv --mock

# 生成药物社交报告
npm run cli -- report --patient P001 --drugs "华法林,阿司匹林,胺碘酮" --mock

# 搜索药物
npm run cli -- search --name "华法林" --mock

# 演示模式
npm run cli -- demo
```

## API 文档

完整 API 文档请参考 [API.md](API.md)。

### 基础信息

- **Base URL**: `http://localhost:3000/api`
- **Content-Type**: `application/json`

### 主要端点

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/health | 健康检查 |
| GET | /api/drugs | 列出所有药物 |
| GET | /api/drugs/:name/interactions | 获取药物相互作用 |
| POST | /api/patients/risk-assessment | 患者风险评估 |
| POST | /api/patients/cross-department-risks | 跨科室风险分析 |
| POST | /api/reports/drug-social | 生成药物社交报告 |
| POST | /api/reports/alternatives | 生成替代药物建议 |

### API 示例

#### 患者风险评估

```bash
curl -X POST http://localhost:3000/api/patients/risk-assessment \
  -H "Content-Type: application/json" \
  -d '{
    "patientId": "P001",
    "orders": [
      {
        "orderId": "ORD001",
        "patientId": "P001",
        "drugId": "rx_197361",
        "drugName": "华法林",
        "dosage": "3mg",
        "department": "心内科"
      }
    ]
  }'
```

#### 生成药物社交报告

```bash
curl -X POST http://localhost:3000/api/reports/drug-social \
  -H "Content-Type: application/json" \
  -d '{
    "patientId": "P001",
    "interactionRisks": [
      {
        "interaction": {
          "drug1Name": "地高辛",
          "drug2Name": "胺碘酮",
          "severity": "high",
          "description": "胺碘酮增加地高辛血药浓度"
        },
        "involvedOrders": []
      }
    ]
  }'
```

## 数据格式

详细数据格式说明请参考 [DATA_FORMAT.md](DATA_FORMAT.md)。

### 药物相互作用数据 (CSV)

```csv
id,drug1_id,drug1_name,drug2_id,drug2_name,severity,description
int_001,rx_197361,华法林,rx_197361,阿司匹林,high,增加出血风险
```

### 患者医嘱数据 (CSV)

```csv
order_id,patient_id,drug_id,drug_name,dosage,department
ORD001,P001,rx_197361,华法林,3mg,心内科
```

## 项目结构

```
drug-social-network-navigator/
├── src/
│   ├── config/           # 配置文件（db.ts, llm.ts）
│   ├── data/
│   │   └── loaders/       # 数据加载器（interaction.loader.ts, order.loader.ts）
│   ├── graph/
│   │   └── builder.ts     # 图谱构建器
│   ├── services/         # 业务服务
│   │   ├── neo4j.service.ts      # Neo4j 连接服务
│   │   ├── query.service.ts      # 图数据库查询服务
│   │   ├── report.service.ts     # 报告生成服务
│   │   ├── llm.service.ts        # LLM 服务
│   │   ├── alert.service.ts      # 告警服务
│   │   └── cross-dept.service.ts # 跨科室分析服务
│   ├── routes/           # API 路由
│   │   ├── drugs.ts      # 药物相关路由
│   │   ├── patients.ts   # 患者相关路由
│   │   ├── reports.ts    # 报告相关路由
│   │   └── health.ts     # 健康检查路由
│   ├── types/            # TypeScript 类型定义
│   ├── prompts/          # LLM Prompt 模板
│   ├── middleware/       # Express 中间件
│   ├── app.ts            # Express 应用入口
│   └── index.ts          # 启动文件
├── frontend/              # React 前端
│   ├── src/
│   │   ├── components/   # React 组件
│   │   ├── pages/        # 页面组件
│   │   └── hooks/        # 自定义 Hooks
│   └── ...
├── data/                 # 数据目录
│   ├── 相互作用数据样例.csv
│   ├── 患者医嘱样例.csv
│   └── 样例数据集.csv
├── bin/
│   └── cli.ts            # CLI 工具入口
├── API.md                # API 文档
├── DATA_FORMAT.md        # 数据格式说明
├── CONTRIBUTING.md       # 贡献指南
└── ...
```

## 测试

```bash
# 运行所有测试
npm test

# 运行测试并生成覆盖率报告
npm test -- --coverage

# 监听文件变化
npm test -- --watch
```

## 环境变量配置

详细环境变量说明请参考 [ENV_CONFIG.md](ENV_CONFIG.md)。

主要配置项：

| 变量 | 说明 | 默认值 |
|------|------|--------|
| NEO4J_URI | Neo4j 连接地址 | bolt://localhost:7687 |
| NEO4J_USER | Neo4j 用户名 | neo4j |
| NEO4J_PASSWORD | Neo4j 密码 | - |
| LLM_PROVIDER | LLM 提供商 | openai |
| OPENAI_API_KEY | OpenAI API Key | - |
| ANTHROPIC_API_KEY | Anthropic API Key | - |
| PORT | 服务端口 | 3000 |

## License

MIT

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
