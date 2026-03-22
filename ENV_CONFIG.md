# 环境变量配置说明

本文档详细说明了 Drug Social Network Navigator 项目中所有环境变量的用途和配置方法。

## 快速配置

1. 复制 `.env.example` 为 `.env`：
   ```bash
   cp .env.example .env
   ```

2. 根据您的环境填写必要的配置项

3. 不需要的配置项可以留空，系统会使用默认值

---

## Neo4j 配置

### NEO4J_URI

Neo4j 数据库连接地址。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 默认值 | `bolt://localhost:7687` |
| 示例 | `bolt://neo4j:7687` |

**Docker 环境示例：**
```env
NEO4J_URI=bolt://neo4j:7687
```

### NEO4J_USER

Neo4j 数据库用户名。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 默认值 | `neo4j` |

### NEO4J_PASSWORD

Neo4j 数据库密码。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 默认值 | 无（必填） |

**安全提示：** 请使用强密码，不要使用默认值或空密码。

### NEO4J_DATABASE

Neo4j 数据库名称（用于多数据库部署）。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 默认值 | `neo4j` |

---

## LLM 配置

### LLM_PROVIDER

选择 LLM 服务提供商。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 可选值 | `openai`、`anthropic` |
| 默认值 | `openai` |

**配置示例：**
```env
# 使用 OpenAI
LLM_PROVIDER=openai

# 使用 Anthropic
LLM_PROVIDER=anthropic
```

### OPENAI_API_KEY

OpenAI API 密钥。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 获取方式 | [OpenAI Platform](https://platform.openai.com/api-keys) |

**获取步骤：**
1. 访问 [OpenAI Platform](https://platform.openai.com/)
2. 注册/登录账户
3. 进入 API Keys 页面
4. 创建新的 API Key
5. 复制到此处

### OPENAI_MODEL

OpenAI 模型名称。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 默认值 | `gpt-4` |
| 可选值 | `gpt-4`、`gpt-4-turbo`、`gpt-3.5-turbo` |

**推荐：** 使用 `gpt-4` 以获得最佳效果。

### OPENAI_ORG

OpenAI 组织 ID（可选）。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 说明 | 用于区分不同组织的 API 使用 |

### ANTHROPIC_API_KEY

Anthropic API 密钥（当 LLM_PROVIDER=anthropic 时使用）。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 获取方式 | [Anthropic Console](https://console.anthropic.com/) |

### ANTHROPIC_MODEL

Anthropic 模型名称。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 默认值 | `claude-3-sonnet-20240229` |
| 可选值 | `claude-3-opus-20240229`、`claude-3-sonnet-20240229` |

### ANTHROPIC_BASE_URL

Anthropic API 基础 URL。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 默认值 | `https://api.anthropic.com` |

### LLM_MAX_TOKENS

LLM 生成的最大 token 数量。

| 属性 | 值 |
|------|------|
| 类型 | number |
| 默认值 | `2048` |
| 说明 | 控制单次生成的最大长度 |

### LLM_TEMPERATURE

LLM 生成的随机性参数。

| 属性 | 值 |
|------|------|
| 类型 | number |
| 默认值 | `0.7` |
| 范围 | 0.0 - 2.0 |
| 说明 | 较低值产生更确定性的输出，较高值产生更随机的输出 |

---

## 服务器配置

### PORT

服务监听端口。

| 属性 | 值 |
|------|------|
| 类型 | number |
| 默认值 | `3000` |

### NODE_ENV

Node.js 运行环境。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 可选值 | `development`、`production`、`test` |
| 默认值 | `development` |

**说明：**
- `development`: 启用详细日志和错误堆栈
- `production`: 隐藏错误详情，记录简化日志
- `test`: 禁用日志输出

### CORS_ORIGIN

CORS 允许的来源（可选）。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 默认值 | `*`（允许所有来源） |
| 示例 | `http://localhost:5173` |

**生产环境建议：** 设置具体的域名而非 `*`。

---

## 告警配置

### ALERT_HIGH_THRESHOLD

触发高风险告警的阈值（高风险相互作用数量）。

| 属性 | 值 |
|------|------|
| 类型 | number |
| 默认值 | `1` |
| 说明 | 当高风险相互作用数量达到此值时触发告警 |

### ALERT_MODERATE_THRESHOLD

触发中风险告警的阈值（中风险相互作用数量）。

| 属性 | 值 |
|------|------|
| 类型 | number |
| 默认值 | `3` |

### ALERT_ENABLE_HIGH

是否启用高风险告警。

| 属性 | 值 |
|------|------|
| 类型 | boolean |
| 默认值 | `true` |

### ALERT_ENABLE_MODERATE

是否启用中风险告警。

| 属性 | 值 |
|------|------|
| 类型 | boolean |
| 默认值 | `false` |

### ALERT_ENABLE_LOW

是否启用低风险告警。

| 属性 | 值 |
|------|------|
| 类型 | boolean |
| 默认值 | `false` |

### ALERT_WEBHOOK_URL

告警 Webhook 通知地址。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 说明 | 告警信息将 POST 到此 URL |

**Webhook 通知格式：**
```json
{
  "priority": "critical",
  "patientId": "P001",
  "highRiskCount": 2,
  "moderateRiskCount": 1,
  "message": "检测到高风险药物相互作用"
}
```

### ALERT_WEBHOOK_TIMEOUT

Webhook 请求超时时间（毫秒）。

| 属性 | 值 |
|------|------|
| 类型 | number |
| 默认值 | `5000` |

### ALERT_RETRY_ATTEMPTS

Webhook 通知重试次数。

| 属性 | 值 |
|------|------|
| 类型 | number |
| 默认值 | `3` |

### ALERT_RETRY_DELAY

Webhook 重试间隔（毫秒）。

| 属性 | 值 |
|------|------|
| 类型 | number |
| 默认值 | `1000` |

### ALERT_ON_HIGH

是否在高风险时发送告警。

| 属性 | 值 |
|------|------|
| 类型 | boolean |
| 默认值 | `true` |

### ALERT_ON_MODERATE

是否在中风险时发送告警。

| 属性 | 值 |
|------|------|
| 类型 | boolean |
| 默认值 | `false` |

### ALERT_ON_LOW

是否在低风险时发送告警。

| 属性 | 值 |
|------|------|
| 类型 | boolean |
| 默认值 | `false` |

---

## 日志配置

### LOG_LEVEL

日志级别。

| 属性 | 值 |
|------|------|
| 类型 | string |
| 可选值 | `error`、`warn`、`info`、`http`、`debug` |
| 默认值 | `info` |

**生产环境建议：** 使用 `warn` 或 `error` 减少日志量。

### LOG_FILE

是否输出日志到文件。

| 属性 | 值 |
|------|------|
| 类型 | boolean |
| 默认值 | `false` |

---

## 测试配置

### TEST_MOCK_LLM

测试时是否使用 Mock LLM。

| 属性 | 值 |
|------|------|
| 类型 | boolean |
| 默认值 | `true` |

### TEST_MOCK_DB

测试时是否使用 Mock 数据库。

| 属性 | 值 |
|------|------|
| 类型 | boolean |
| 默认值 | `true` |

---

## Docker 部署配置

使用 Docker Compose 部署时，环境变量通过 `docker-compose.yml` 管理：

```yaml
services:
  backend:
    environment:
      - NEO4J_URI=bolt://neo4j:7687
      - NEO4J_USER=neo4j
      - NEO4J_PASSWORD=${NEO4J_PASSWORD}
      - LLM_PROVIDER=${LLM_PROVIDER}
      - OPENAI_API_KEY=${OPENAI_API_KEY}
```

---

## 完整配置示例

### 开发环境

```env
# Neo4j
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=dev_password
NEO4J_DATABASE=neo4j

# LLM
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-your-dev-key
OPENAI_MODEL=gpt-4

# Server
PORT=3000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173

# Alerts
ALERT_HIGH_THRESHOLD=1
ALERT_WEBHOOK_URL=
```

### 生产环境

```env
# Neo4j
NEO4J_URI=bolt://neo4j.production:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=${NEO4J_PASSWORD}
NEO4J_DATABASE=neo4j

# LLM
LLM_PROVIDER=anthropic
ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}
ANTHROPIC_MODEL=claude-3-opus-20240229
LLM_MAX_TOKENS=2048
LLM_TEMPERATURE=0.5

# Server
PORT=3000
NODE_ENV=production
CORS_ORIGIN=https://your-domain.com

# Alerts
ALERT_HIGH_THRESHOLD=1
ALERT_MODERATE_THRESHOLD=3
ALERT_ENABLE_HIGH=true
ALERT_WEBHOOK_URL=https://your-webhook.com/alerts
ALERT_WEBHOOK_TIMEOUT=5000
ALERT_RETRY_ATTEMPTS=3
```

---

## 配置优先级

环境变量加载顺序（后者覆盖前者）：

1. `.env` 文件
2. Docker 环境变量
3. 系统环境变量

**建议：** 生产环境使用系统环境变量或 Docker Secret，避免在文件中明文存储敏感信息。
