# 数据格式说明

本目录存放药物社交网络导航仪所需的各类数据文件。

## 目录结构

```
data/
├── 相互作用数据样例.csv    # 药物相互作用样例数据
├── 患者医嘱样例.csv        # 患者医嘱样例数据
└── 样例数据集.csv         # 完整样例数据集
```

---

## 1. 药物相互作用数据

### CSV 格式

**文件:** `相互作用数据样例.csv`

**必填字段:**

| 字段名 | 类型 | 说明 | 示例 |
|--------|------|------|------|
| id | string | 相互作用唯一标识 | `int_001` |
| drug1_id | string | 药物1的RxNorm ID | `rx_197361` |
| drug1_name | string | 药物1名称 | `华法林` |
| drug2_id | string | 药物2的RxNorm ID | `rx_197361` |
| drug2_name | string | 药物2名称 | `阿司匹林` |
| severity | string | 严重程度：`high`、`moderate`、`low` | `high` |
| description | string | 相互作用描述 | `华法林与阿司匹林联用会增加出血风险` |

**可选字段:**

| 字段名 | 类型 | 说明 |
|--------|------|------|
| mechanism | string | 机制说明 |
| recommendation | string | 建议措施 |
| source | string | 数据来源（RxNorm、DrugBank等） |

**示例数据:**

```csv
id,drug1_id,drug1_name,drug2_id,drug2_name,severity,description,mechanism,recommendation,source
int_001,rx_197361,华法林,rx_197361,阿司匹林,high,华法林与阿司匹林联用会增加出血风险,阿司匹林抑制血小板聚集，与华法林抗凝作用协同,避免合用，如必须使用需密切监测凝血功能,RxNorm
int_002,rx_310965,地高辛,rx_1049221,胺碘酮,high,胺碘酮增加地高辛血药浓度，可能导致地高辛中毒,胺碘酮抑制地高辛的肾脏排泄和胆汁排泄,合用时地高辛剂量减半，密切监测血药浓度,RxNorm
```

### JSON 格式

也支持 JSON 格式加载：

```json
{
  "format": "rxnorm",
  "interactions": [
    {
      "id": "int_001",
      "drug1": {
        "id": "rx_197361",
        "name": "华法林"
      },
      "drug2": {
        "id": "rx_197361",
        "name": "阿司匹林"
      },
      "severity": "high",
      "description": "华法林与阿司匹林联用会增加出血风险",
      "mechanism": "阿司匹林抑制血小板聚集，与华法林抗凝作用协同",
      "recommendation": "避免合用"
    }
  ]
}
```

### 数据来源

支持以下标准数据源格式：
- **RxNorm**: 美国国家医学图书馆的标准化药物命名
- **DrugBank**: 加拿大阿尔伯塔大学的药物数据库
- **自定义格式**: 用户可使用自定义 JSON 格式

### 严重程度说明

| 等级 | 说明 | 分值 |
|------|------|------|
| `high` | 高风险，需立即关注 | 10 |
| `moderate` | 中风险，需要监测 | 5 |
| `low` | 低风险，一般关注 | 1 |

---

## 2. 患者医嘱数据

### CSV 格式

**文件:** `患者医嘱样例.csv`

**必填字段:**

| 字段名 | 类型 | 说明 | 示例 |
|--------|------|------|------|
| order_id | string | 医嘱唯一标识 | `ORD001` |
| patient_id | string | 患者ID | `P001` |
| drug_id | string | 药物RxNorm ID | `rx_197361` |
| drug_name | string | 药物名称 | `华法林` |
| dosage | string | 剂量 | `3mg` |
| department | string | 开具科室 | `心内科` |

**可选字段:**

| 字段名 | 类型 | 说明 |
|--------|------|------|
| patient_name | string | 患者姓名（脱敏处理） |
| medical_record_number | string | 病历号（脱敏处理） |
| frequency | string | 用药频率 | `QD` |
| route | string | 用药途径 | `口服` |
| prescriber | string | 开具医生 | `李医生` |
| order_date | string | 开具日期 | `2024-01-15` |

**示例数据:**

```csv
order_id,patient_id,patient_name,medical_record_number,drug_id,drug_name,dosage,frequency,route,department,prescriber,order_date
ORD001,P001,张三,MRN-2024-000123,rx_197361,华法林,3mg,QD,口服,心内科,李医生,2024-01-15
ORD002,P001,张三,MRN-2024-000123,rx_310965,地高辛,0.25mg,QD,口服,心内科,李医生,2024-01-15
ORD003,P001,张三,MRN-2024-000123,rx_1049221,胺碘酮,200mg,BID,口服,心内科,王医生,2024-01-20
```

### Excel 格式

支持 `.xlsx` 格式的 Excel 文件，字段与 CSV 相同。

### 数据脱敏

加载患者数据时，系统会自动进行脱敏处理：

| 原始字段 | 脱敏后示例 |
|----------|------------|
| patient_name: 张三 | [REDACTED] |
| medical_record_number: MRN-2024-000123 | MRN-2024-****123 |
| prescriber: 李医生 | [REDACTED] |

**注意:** 脱敏功能默认开启，可通过配置关闭用于测试。

### 用药频率代码

| 代码 | 说明 |
|------|------|
| QD | 每日一次 |
| BID | 每日两次 |
| TID | 每日三次 |
| QID | 每日四次 |
| QN | 每晚一次 |
| PRN | 按需 |
| Q2H | 每2小时一次 |
| Q4H | 每4小时一次 |
| Q6H | 每6小时一次 |
| Q8H | 每8小时一次 |
| Q12H | 每12小时一次 |

### 用药途径代码

| 代码 | 说明 |
|------|------|
| 口服 | 口服给药 |
| 皮下 | 皮下注射 |
| 肌内 | 肌肉注射 |
| 静脉 | 静脉注射/滴注 |
| 外用 | 外部使用 |
| 吸入 | 吸入给药 |
| 舌下 | 舌下含服 |
| 直肠 | 直肠给药 |

---

## 3. 完整样例数据集

**文件:** `样例数据集.csv`

包含 36 种药物和 60 条相互作用记录的综合数据集，用于：
- 功能测试
- 演示和培训
- 批量导入参考

**数据集统计:**

| 类型 | 数量 |
|------|------|
| 药物种类 | 36 |
| 相互作用记录 | 60 |
| 高风险相互作用 | 15 |
| 中风险相互作用 | 35 |
| 低风险相互作用 | 10 |

---

## 4. 数据导入

### 通过 CLI 导入

```bash
# 导入药物相互作用数据
npm run cli -- import --type interactions --file data/相互作用数据样例.csv

# 导入患者医嘱数据
npm run cli -- import --type orders --file data/患者医嘱样例.csv
```

### 通过 API 导入

参见 [API.md](API.md) 中的相关接口。

### 数据验证

加载数据时会自动进行验证：

1. **必填字段检查**: 确保所有必填字段存在
2. **格式验证**: 检查字段格式是否符合规范
3. **重复检查**: 检测重复的相互作用记录
4. **一致性检查**: 验证药物ID与名称的一致性

---

## 5. 自定义数据格式

### 添加新的数据源

1. 在 `src/data/loaders/` 目录下创建新的加载器
2. 实现 `parseXxx` 方法
3. 在 `interaction.loader.ts` 或 `order.loader.ts` 中注册新格式

### 示例：自定义 CSV 格式

```typescript
import { parseInteractionCSV } from './interaction.loader';

const customCSV = `drug_a,drug_b,level,effect
华法林,阿司匹林,高,增加出血风险
地高辛,胺碘酮,高,地高辛中毒`;

const interactions = parseInteractionCSV(customCSV, {
  drug1Column: 'drug_a',
  drug2Column: 'drug_b',
  severityColumn: 'level',
  descriptionColumn: 'effect'
});
```

---

## 6. 常见问题

### Q: 药物名称不匹配怎么办？

系统支持模糊匹配，但建议使用标准药物名称（RxNorm）以获得最佳匹配效果。

### Q: 如何处理自定义严重程度？

在 `severity` 字段中使用 `high`、`moderate`、`low` 三种值。系统会自动将其转换为对应的风险分值。

### Q: 数据导入失败怎么排查？

1. 检查 CSV 文件编码（建议使用 UTF-8）
2. 确认必填字段都有值
3. 检查日期格式是否正确（YYYY-MM-DD）
4. 查看服务端日志获取详细错误信息
