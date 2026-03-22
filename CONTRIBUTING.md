# 贡献指南

感谢您对 Drug Social Network Navigator 项目的兴趣！我们欢迎各种形式的贡献。

## 如何贡献

### 报告问题

如果您发现 Bug 或有新功能建议，请通过 GitHub Issues 提交：

1. 搜索现有 Issues 确保问题未被报告
2. 创建新 Issue，选择合适的模板
3. 提供详细的复现步骤和预期行为

### 代码贡献

1. **Fork 仓库**
   ```bash
   git clone https://github.com/your-username/drug-social-network-navigator.git
   cd drug-social-network-navigator
   ```

2. **创建分支**
   ```bash
   git checkout -b feature/your-feature-name
   # 或
   git checkout -b fix/your-bug-fix
   ```

3. **安装依赖**
   ```bash
   npm install
   cd frontend && npm install
   ```

4. **进行开发**
   - 遵循项目的代码风格
   - 添加必要的测试
   - 确保所有测试通过

5. **提交更改**
   ```bash
   git commit -m "feat: 添加新功能描述"
   # 或
   git commit -m "fix: 修复问题描述"
   ```

6. **推送到远程**
   ```bash
   git push origin feature/your-feature-name
   ```

7. **创建 Pull Request**

## 开发环境设置

### 前置要求

- Node.js 18+
- Neo4j 4.4+ (或使用 Docker)
- npm 或 yarn

### 本地开发

```bash
# 克隆项目
git clone <repository-url>
cd drug-social-network-navigator

# 安装后端依赖
npm install

# 配置环境变量
cp .env.example .env
# 编辑 .env 填写必要的配置

# 启动后端开发服务器
npm run dev

# 另一个终端：启动前端开发服务器
cd frontend
npm install
npm run dev
```

### 运行测试

```bash
# 运行所有测试
npm test

# 运行测试并查看覆盖率
npm test -- --coverage

# 运行特定测试文件
npm test -- interaction.loader.test.ts
```

### 构建

```bash
# 构建后端
npm run build

# 构建前端
cd frontend
npm run build
```

## 代码规范

### TypeScript

- 使用严格的 TypeScript 配置
- 避免使用 `any` 类型
- 为所有公共 API 添加类型定义

### 命名规范

| 类型 | 规范 | 示例 |
|------|------|------|
| 类名 | PascalCase | `DrugInteraction` |
| 接口名 | PascalCase | `PatientOrder` |
| 函数名 | camelCase | `findDrugByName` |
| 常量 | UPPER_SNAKE_CASE | `MAX_RETRY_ATTEMPTS` |
| 文件名 | kebab-case | `drug-loader.ts` |

### Git 提交规范

遵循 [Conventional Commits](https://www.conventionalcommits.org/) 规范：

```
feat: 新功能
fix: 修复 bug
docs: 文档更新
style: 代码格式（不影响功能）
refactor: 重构
test: 测试相关
chore: 构建/工具变更
```

### 代码风格

- 使用 2 空格缩进
- 语句末尾添加分号
- 优先使用 `const`，其次使用 `let`
- 使用模板字符串代替字符串拼接
- 使用箭头函数

## 项目结构

```
drug-social-network-navigator/
├── src/                    # 后端源代码
│   ├── config/            # 配置文件
│   │   ├── db.ts          # Neo4j 配置
│   │   └── llm.ts         # LLM 配置
│   ├── data/              # 数据加载器
│   │   └── loaders/       # 各类数据解析模块
│   ├── graph/             # 图数据库相关
│   │   └── builder.ts     # 图谱构建器
│   ├── services/          # 业务服务
│   │   ├── neo4j.service.ts
│   │   ├── query.service.ts
│   │   ├── report.service.ts
│   │   ├── llm.service.ts
│   │   ├── alert.service.ts
│   │   └── cross-dept.service.ts
│   ├── routes/            # API 路由
│   │   ├── drugs.ts
│   │   ├── patients.ts
│   │   ├── reports.ts
│   │   └── health.ts
│   ├── types/             # TypeScript 类型定义
│   │   ├── drug.types.ts
│   │   ├── api.types.ts
│   │   └── graph.types.ts
│   ├── prompts/           # LLM Prompt 模板
│   │   └── interaction-report.prompt.ts
│   ├── middleware/        # Express 中间件
│   │   └── validation.ts
│   ├── app.ts             # Express 应用入口
│   └── index.ts           # 启动文件
├── frontend/              # React 前端
│   ├── src/
│   │   ├── components/    # React 组件
│   │   ├── pages/         # 页面组件
│   │   ├── hooks/         # 自定义 Hooks
│   │   └── types/         # 前端类型定义
│   └── ...
├── data/                  # 数据目录
│   └── sample/            # 示例数据
├── bin/
│   └── cli.ts             # CLI 工具入口
└── ...
```

## 测试指南

### 单元测试

测试文件位于 `src/__tests__/` 目录：

```typescript
// src/__tests__/example.test.ts
describe('Example Test Suite', () => {
  it('should pass basic assertion', () => {
    expect(1 + 1).toBe(2);
  });
});
```

### 运行测试

```bash
# 开发模式：监听文件变化
npm test -- --watch

# 生成覆盖率报告
npm test -- --coverage

# 运行特定测试
npm test -- interaction.loader.test.ts
```

### Mock 策略

对于外部依赖（Neo4j、LLM API），使用 Mock 模式：

```typescript
jest.mock('../services/neo4j.service', () => ({
  neo4jService: {
    initialize: jest.fn(),
    testConnection: jest.fn().mockResolvedValue(true),
    readQuery: jest.fn().mockResolvedValue({ records: [] }),
  },
}));
```

## 文档贡献

### 更新 API 文档

API 文档位于 `API.md`，更新时请确保：
- 添加所有新的 API 端点
- 提供请求/响应示例
- 说明错误码和异常处理

### 更新数据格式文档

数据格式说明位于 `DATA_FORMAT.md`，更新时请确保：
- 说明新增字段的含义
- 提供数据示例
- 更新验证规则

## 发布流程

1. 更新版本号（`package.json`）
2. 更新 `CHANGELOG.md`
3. 创建 Git Tag
4. 构建生产版本
5. 创建 Release

## 许可证

通过贡献代码，您同意将您的作品按照项目的 MIT 许可证发布。

## 联系方式

- GitHub Issues: [项目 Issues 页面](https://github.com/your-repo/issues)
- 邮箱: your-email@example.com

## 致谢

感谢所有贡献者的努力！
