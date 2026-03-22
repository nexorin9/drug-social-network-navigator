# Drug Social Network Navigator

A tool for constructing drug interaction knowledge graphs, aggregating patient-wide prescription data, detecting cross-department prescription risks, and generating easy-to-understand "Drug Social Reports" using LLM. Helps doctors understand potential risks of combined medications and provides alternative options.

## Project Overview

This project aims to build an intelligent drug interaction detection and reporting system using graph databases and LLM technology. Main features include:

- **Drug Knowledge Graph**: Drug-drug interaction network based on Neo4j
- **Patient Risk Assessment**: Analyze patient-wide prescriptions to detect drug interaction risks
- **Cross-Department Risk Identification**: Identify potential conflicts between drugs prescribed by different departments
- **Intelligent Report Generation**: Generate easy-to-understand Drug Social Reports using LLM (GPT-4/Claude)
- **Visualization**: Provide visualization interface for drug relationship networks and risk reports
- **Risk Alert Notifications**: Support high-risk alert notifications via Webhook

## Tech Stack

- **Backend**: Node.js + TypeScript + Express
- **Graph Database**: Neo4j (Docker deployment supported)
- **Frontend**: React + Vite + TypeScript + D3.js
- **LLM**: OpenAI GPT-4 / Anthropic Claude
- **Testing**: Jest + ts-jest

## Quick Start

### Environment Requirements

- Node.js 18+
- Neo4j 4.4+ (or Docker)
- npm or yarn

### Install Dependencies

```bash
npm install
```

### Environment Configuration

Copy `.env.example` to `.env` and fill in the necessary configuration:

```bash
cp .env.example .env
```

Edit the `.env` file, main configuration items:

```env
# Neo4j Configuration
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=your_password

# LLM Configuration (choose one)
LLM_PROVIDER=openai
OPENAI_API_KEY=your_openai_api_key
# or
ANTHROPIC_API_KEY=your_anthropic_api_key
```

For detailed configuration instructions, please refer to [ENV_CONFIG.md](ENV_CONFIG.md).

### Start Services

#### Method 1: Docker Compose (Recommended)

```bash
# Start all services (backend + Neo4j + frontend)
docker-compose up -d

# Check service status
docker-compose ps
```

#### Method 2: Local Development

```bash
# 1. Start Neo4j (Docker)
docker run -d \
  --name neo4j \
  -p 7474:7474 -p 7687:7687 \
  -e NEO4J_AUTH=neo4j/your_password \
  neo4j:4.4

# 2. Start backend
npm run dev

# 3. Start frontend (another terminal)
cd frontend
npm run dev
```

#### Method 3: No External Dependencies Mode

The project supports Mock mode, allowing demos without Neo4j and LLM API:

```bash
# Use CLI demo
npm run cli -- demo

# Start API (Mock mode)
npm run dev:mock
```

### Build Production Version

```bash
# Build backend
npm run build

# Build frontend
cd frontend && npm run build
```

## CLI Tool

The project provides a command-line tool supporting batch detection and report generation:

```bash
# View help
npm run cli -- --help

# Check single patient risk (Mock mode)
npm run cli -- check --patient P001 --drugs "华法林,阿司匹林" --mock

# Batch detection
npm run cli -- batch --file data/患者医嘱样例.csv --mock

# Generate Drug Social Report
npm run cli -- report --patient P001 --drugs "华法林,阿司匹林,胺碘酮" --mock

# Search drug
npm run cli -- search --name "华法林" --mock

# Demo mode
npm run cli -- demo
```

## API Documentation

For complete API documentation, please refer to [API.md](API.md).

### Basic Information

- **Base URL**: `http://localhost:3000/api`
- **Content-Type**: `application/json`

### Main Endpoints

| Method | Path | Description |
|------|------|------|
| GET | /api/health | Health check |
| GET | /api/drugs | List all drugs |
| GET | /api/drugs/:name/interactions | Get drug interactions |
| POST | /api/patients/risk-assessment | Patient risk assessment |
| POST | /api/patients/cross-department-risks | Cross-department risk analysis |
| POST | /api/reports/drug-social | Generate Drug Social Report |
| POST | /api/reports/alternatives | Generate alternative drug suggestions |

### API Examples

#### Patient Risk Assessment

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

#### Generate Drug Social Report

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

## Data Format

For detailed data format specifications, please refer to [DATA_FORMAT.md](DATA_FORMAT.md).

### Drug Interaction Data (CSV)

```csv
id,drug1_id,drug1_name,drug2_id,drug2_name,severity,description
int_001,rx_197361,华法林,rx_197361,阿司匹林,high,增加出血风险
```

### Patient Prescription Data (CSV)

```csv
order_id,patient_id,drug_id,drug_name,dosage,department
ORD001,P001,rx_197361,华法林,3mg,心内科
```

## Project Structure

```
drug-social-network-navigator/
├── src/
│   ├── config/           # Configuration files (db.ts, llm.ts)
│   ├── data/
│   │   └── loaders/       # Data loaders (interaction.loader.ts, order.loader.ts)
│   ├── graph/
│   │   └── builder.ts     # Graph builder
│   ├── services/         # Business services
│   │   ├── neo4j.service.ts      # Neo4j connection service
│   │   ├── query.service.ts      # Graph database query service
│   │   ├── report.service.ts     # Report generation service
│   │   ├── llm.service.ts        # LLM service
│   │   ├── alert.service.ts      # Alert service
│   │   └── cross-dept.service.ts # Cross-department analysis service
│   ├── routes/           # API routes
│   │   ├── drugs.ts      # Drug-related routes
│   │   ├── patients.ts   # Patient-related routes
│   │   ├── reports.ts    # Report-related routes
│   │   └── health.ts     # Health check routes
│   ├── types/            # TypeScript type definitions
│   ├── prompts/          # LLM Prompt templates
│   ├── middleware/       # Express middleware
│   ├── app.ts            # Express application entry
│   └── index.ts          # Startup file
├── frontend/              # React frontend
│   ├── src/
│   │   ├── components/   # React components
│   │   ├── pages/        # Page components
│   │   └── hooks/        # Custom Hooks
│   └── ...
├── data/                 # Data directory
│   ├── 相互作用数据样例.csv
│   ├── 患者医嘱样例.csv
│   └── 样例数据集.csv
├── bin/
│   └── cli.ts            # CLI tool entry
├── API.md                # API documentation
├── DATA_FORMAT.md        # Data format specification
├── CONTRIBUTING.md       # Contributing guide
└── ...
```

## Testing

```bash
# Run all tests
npm test

# Run tests with coverage report
npm test -- --coverage

# Watch for file changes
npm test -- --watch
```

## Environment Variables Configuration

For detailed environment variable instructions, please refer to [ENV_CONFIG.md](ENV_CONFIG.md).

Main configuration items:

| Variable | Description | Default Value |
|------|------|--------|
| NEO4J_URI | Neo4j connection address | bolt://localhost:7687 |
| NEO4J_USER | Neo4j username | neo4j |
| NEO4J_PASSWORD | Neo4j password | - |
| LLM_PROVIDER | LLM provider | openai |
| OPENAI_API_KEY | OpenAI API Key | - |
| ANTHROPIC_API_KEY | Anthropic API Key | - |
| PORT | Service port | 3000 |

## License

MIT

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
