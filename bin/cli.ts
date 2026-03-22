/**
 * Drug Social Network Navigator - CLI Tool
 * Command-line interface for drug interaction checking and report generation
 */

import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import {
  findPatientInteractionRisks,
  findCrossDepartmentRisks,
  findDrugByName,
  findInteractionsByDrug,
} from '../src/services/query.service';
import {
  generatePatientDrugSocialReport,
  generateRiskSummary,
} from '../src/services/report.service';
import { loadOrdersFromFile, createSamplePatients, validateOrders } from '../src/data/loaders/order.loader';
import { PatientOrder, InteractionRisk } from '../src/types/drug.types';

const program = new Command();

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
};

function colorize(text: string, color: keyof typeof colors): string {
  return `${colors[color]}${text}${colors.reset}`;
}

// ==================== Helper Functions ====================

function printHeader(title: string): void {
  console.log(`\n${colorize('='.repeat(60), 'cyan')}`);
  console.log(colorize(`  ${title}`, 'bold'));
  console.log(colorize('='.repeat(60), 'cyan'));
}

function printRiskLevel(risk: InteractionRisk): void {
  const severity = risk.riskLevel;
  const color = severity === 'high' ? 'red' : severity === 'moderate' ? 'yellow' : 'green';

  console.log(`\n${colorize('[风险相互作用]', color)} ${risk.interaction.drug1Name} + ${risk.interaction.drug2Name}`);
  console.log(`  ${colorize('严重程度:', 'bold')} ${colorize(severity.toUpperCase(), color)}`);
  console.log(`  ${colorize('描述:', 'bold')} ${risk.description || '无'}`.substring(0, 100));

  if (risk.recommendation) {
    console.log(`  ${colorize('建议:', 'bold')} ${risk.recommendation}`.substring(0, 100));
  }

  // Show involved departments
  const depts = new Set(risk.involvedOrders.map(o => o.department).filter(Boolean));
  if (depts.size > 1) {
    console.log(`  ${colorize('涉及科室:', 'bold')} ${Array.from(depts).join(', ')}`);
  }
}

function formatPatientRiskResult(result: Awaited<ReturnType<typeof findPatientInteractionRisks>>): void {
  console.log(colorize('\n--- 风险评估结果 ---\n', 'bold'));

  if (!result.success) {
    console.log(colorize(`错误: ${result.message}`, 'red'));
    return;
  }

  if (result.totalRisks === 0) {
    console.log(colorize('✓ 未发现药物相互作用风险', 'green'));
    return;
  }

  console.log(`总风险数: ${result.totalRisks}`);
  console.log(`  ${colorize('高风险:', 'red')} ${result.highRiskCount}`);
  console.log(`  ${colorize('中风险:', 'yellow')} ${result.moderateRiskCount}`);
  console.log(`  ${colorize('低风险:', 'green')} ${result.lowRiskCount}`);

  console.log(colorize('\n--- 风险详情 ---\n', 'bold'));
  result.risks.forEach((risk, index) => {
    console.log(`\n${index + 1}. `);
    printRiskLevel(risk);
  });

  // Cross-department risks
  if (result.crossDepartmentRisks && result.crossDepartmentRisks.length > 0) {
    console.log(colorize('\n--- 跨科室风险 ---\n', 'bold'));
    result.crossDepartmentRisks.forEach((cr, index) => {
      console.log(`${index + 1}. ${cr.summary} (${colorize(cr.severity.toUpperCase(), cr.severity === 'high' ? 'red' : 'yellow')})`);
    });
  }
}

// Mock risk assessment when Neo4j is not connected
function mockRiskAssessment(orders: PatientOrder[]): { risks: InteractionRisk[]; totalRisks: number; highRiskCount: number; moderateRiskCount: number; lowRiskCount: number } {
  const risks: InteractionRisk[] = [];

  // Predefined interaction pairs for demo
  const knownInteractions: Array<[string, string, 'high' | 'moderate' | 'low', string, string]> = [
    ['华法林', '阿司匹林', 'high', '华法林与阿司匹林合用会显著增加出血风险', '如需合用应降低华法林剂量并密切监测INR'],
    ['华法林', '布洛芬', 'high', '非甾体抗炎药可增强华法林的抗凝作用，增加出血风险', '建议使用对乙酰氨基酚替代'],
    ['华法林', '胺碘酮', 'moderate', '胺碘酮可抑制华法林代谢，增强其抗凝作用', '建议密切监测INR，必要时调整剂量'],
    ['地高辛', '胺碘酮', 'moderate', '胺碘酮可增加地高辛的血药浓度，可能导致地高辛中毒', '建议降低地高辛剂量'],
    ['氯吡格雷', '奥美拉唑', 'moderate', '奥美拉唑可能降低氯吡格雷的抗血小板作用', '建议使用其他PPI如泮托拉唑'],
  ];

  const drugNames = orders.map(o => o.drugName);

  for (const [drug1, drug2, severity, desc, rec] of knownInteractions) {
    const idx1 = drugNames.findIndex(n => n.includes(drug1) || drug1.includes(n));
    const idx2 = drugNames.findIndex(n => n.includes(drug2) || drug2.includes(n));

    if (idx1 !== -1 && idx2 !== -1) {
      risks.push({
        interaction: {
          id: `mock_${drug1}_${drug2}`,
          drug1Id: orders[idx1].drugId,
          drug1Name: orders[idx1].drugName,
          drug2Id: orders[idx2].drugId,
          drug2Name: orders[idx2].drugName,
          severity,
          description: desc,
          recommendation: rec,
        },
        involvedOrders: [orders[idx1], orders[idx2]],
        riskLevel: severity,
        description: desc,
        recommendation: rec,
      });
    }
  }

  return {
    risks,
    totalRisks: risks.length,
    highRiskCount: risks.filter(r => r.riskLevel === 'high').length,
    moderateRiskCount: risks.filter(r => r.riskLevel === 'moderate').length,
    lowRiskCount: risks.filter(r => r.riskLevel === 'low').length,
  };
}

// ==================== Check Command ====================

program
  .command('check')
  .description('检查单个患者的药物相互作用风险')
  .requiredOption('-p, --patient <id>', '患者ID')
  .requiredOption('-d, --drugs <drugs>', '药物列表（逗号分隔）', val => val.split(',').map(s => s.trim()))
  .option('-o, --orders <file>', '医嘱数据文件路径 (CSV/Excel)')
  .option('--mock', '使用模拟数据进行风险评估（无需Neo4j连接）', false)
  .action(async (options) => {
    printHeader('药物相互作用风险检查');

    console.log(colorize(`患者ID: ${options.patient}`, 'cyan'));
    console.log(colorize(`药物列表: ${options.drugs.join(', ')}`, 'cyan'));

    const orders: PatientOrder[] = options.drugs.map((drugName: string, idx: number) => ({
      id: `order_${idx + 1}`,
      patientId: options.patient,
      drugId: `drug_${idx + 1}`,
      drugName: drugName.trim(),
      department: '未知科室',
    }));

    try {
      if (options.mock || options.orders) {
        // Use mock data or file data for assessment
        const mockResult = mockRiskAssessment(orders);
        console.log(colorize('\n使用模拟数据模式（无需Neo4j连接）', 'yellow'));

        if (mockResult.totalRisks === 0) {
          console.log(colorize('\n✓ 未发现药物相互作用风险', 'green'));
        } else {
          console.log(`\n总风险数: ${mockResult.totalRisks}`);
          console.log(`  ${colorize('高风险:', 'red')} ${mockResult.highRiskCount}`);
          console.log(`  ${colorize('中风险:', 'yellow')} ${mockResult.moderateRiskCount}`);
          console.log(`  ${colorize('低风险:', 'green')} ${mockResult.lowRiskCount}`);

          console.log(colorize('\n--- 风险详情 ---\n', 'bold'));
          mockResult.risks.forEach((risk, index) => {
            console.log(`\n${index + 1}. `);
            printRiskLevel(risk);
          });
        }
      } else {
        // Use real Neo4j query
        console.log(colorize('\n连接图数据库进行查询...', 'cyan'));
        const result = await findPatientInteractionRisks({
          patientId: options.patient,
          orders,
          includeCrossDepartment: true,
        });
        formatPatientRiskResult(result);
      }

      console.log('\n');
    } catch (error) {
      console.error(colorize(`\n错误: ${error}`, 'red'));
      process.exit(1);
    }
  });

// ==================== Batch Command ====================

program
  .command('batch')
  .description('批量检测多个患者的药物相互作用风险')
  .requiredOption('-f, --file <path>', '患者医嘱数据文件路径 (CSV/Excel)')
  .option('--mock', '使用模拟数据进行风险评估（无需Neo4j连接）', false)
  .option('-o, --output <file>', '结果输出文件路径')
  .option('--min-severity <level>', '最小严重程度过滤 (high/moderate/low)', 'low')
  .action(async (options) => {
    printHeader('批量药物相互作用风险检测');

    console.log(colorize(`数据文件: ${options.file}`, 'cyan'));

    if (!fs.existsSync(options.file)) {
      console.error(colorize(`\n错误: 文件不存在 - ${options.file}`, 'red'));
      process.exit(1);
    }

    try {
      const patients = loadOrdersFromFile(options.file);
      const validation = validateOrders(patients);

      console.log(`\n加载患者数: ${validation.totalPatients}`);
      console.log(`总医嘱数: ${validation.totalOrders}`);

      if (validation.warnings.length > 0) {
        console.log(colorize('\n警告:', 'yellow'));
        validation.warnings.slice(0, 5).forEach(w => console.log(`  - ${w}`));
        if (validation.warnings.length > 5) {
          console.log(`  ... 还有 ${validation.warnings.length - 5} 条警告`);
        }
      }

      printHeader('开始批量分析');

      const allResults: Array<{ patientId: string; result: ReturnType<typeof mockRiskAssessment> }> = [];
      let totalHighRisk = 0;
      let totalModerateRisk = 0;
      let totalLowRisk = 0;
      let patientsWithRisks = 0;

      for (const patient of patients) {
        process.stdout.write(`分析患者 ${patient.id} (${patient.orders.length} 个药物)... `);

        let result: ReturnType<typeof mockRiskAssessment>;

        if (options.mock) {
          result = mockRiskAssessment(patient.orders);
        } else {
          const neo4jResult = await findPatientInteractionRisks({
            patientId: patient.id,
            orders: patient.orders,
            includeCrossDepartment: true,
          });
          // Convert Neo4j result to mock format for unified processing
          result = {
            risks: neo4jResult.risks,
            totalRisks: neo4jResult.totalRisks,
            highRiskCount: neo4jResult.highRiskCount,
            moderateRiskCount: neo4jResult.moderateRiskCount,
            lowRiskCount: neo4jResult.lowRiskCount,
          };
        }

        if (result.totalRisks > 0) {
          patientsWithRisks++;
          totalHighRisk += result.highRiskCount;
          totalModerateRisk += result.moderateRiskCount;
          totalLowRisk += result.lowRiskCount;

          // Filter by min severity
          const minSeverity = options.minSeverity;
          if (result.totalRisks > 0) {
            allResults.push({ patientId: patient.id, result });
            console.log(colorize(`发现 ${result.totalRisks} 个风险`, result.highRiskCount > 0 ? 'red' : 'yellow'));
          } else {
            console.log(colorize('无风险', 'green'));
          }
        } else {
          console.log(colorize('无风险', 'green'));
        }
      }

      printHeader('批量分析结果汇总');

      console.log(`\n分析患者总数: ${patients.length}`);
      console.log(`有风险患者数: ${patientsWithRisks}`);
      console.log(`\n${colorize('风险统计:', 'bold')}`);
      console.log(`  ${colorize('高风险:', 'red')} ${totalHighRisk}`);
      console.log(`  ${colorize('中风险:', 'yellow')} ${totalModerateRisk}`);
      console.log(`  ${colorize('低风险:', 'green')} ${totalLowRisk}`);

      // Show top risky patients
      if (allResults.length > 0) {
        printHeader('高风险患者列表');
        allResults
          .filter(r => r.result.highRiskCount > 0)
          .sort((a, b) => b.result.highRiskCount - a.result.highRiskCount)
          .slice(0, 10)
          .forEach((r, idx) => {
            console.log(`${idx + 1}. 患者 ${r.patientId}: ${colorize(`${r.result.highRiskCount} 高风险`, 'red')}, ${colorize(`${r.result.moderateRiskCount} 中风险`, 'yellow')}`);
          });
      }

      // Output to file if specified
      if (options.output) {
        const outputContent = JSON.stringify({
          summary: {
            totalPatients: patients.length,
            patientsWithRisks,
            highRiskCount: totalHighRisk,
            moderateRiskCount: totalModerateRisk,
            lowRiskCount: totalLowRisk,
          },
          results: allResults.map(r => ({
            patientId: r.patientId,
            risks: r.result.risks.map(risk => ({
              drug1: risk.interaction.drug1Name,
              drug2: risk.interaction.drug2Name,
              severity: risk.riskLevel,
              description: risk.description,
            })),
          })),
        }, null, 2);

        fs.writeFileSync(options.output, outputContent, 'utf-8');
        console.log(colorize(`\n结果已保存到: ${options.output}`, 'green'));
      }

      console.log('\n');
    } catch (error) {
      console.error(colorize(`\n错误: ${error}`, 'red'));
      process.exit(1);
    }
  });

// ==================== Report Command ====================

program
  .command('report')
  .description('生成药物社交报告')
  .requiredOption('-p, --patient <id>', '患者ID')
  .requiredOption('-d, --drugs <drugs>', '药物列表（逗号分隔）', val => val.split(',').map(s => s.trim()))
  .option('--mock', '使用模拟数据进行风险评估（无需Neo4j连接）', false)
  .option('-o, --output <file>', '报告输出文件路径 (默认: 控制台输出)')
  .option('--format <format>', '输出格式 (text/markdown/json)', 'text')
  .action(async (options) => {
    printHeader('药物社交报告生成');

    console.log(colorize(`患者ID: ${options.patient}`, 'cyan'));
    console.log(colorize(`药物列表: ${options.drugs.join(', ')}`, 'cyan'));

    const orders: PatientOrder[] = options.drugs.map((drugName: string, idx: number) => ({
      id: `order_${idx + 1}`,
      patientId: options.patient,
      drugId: `drug_${idx + 1}`,
      drugName: drugName.trim(),
      department: '未知科室',
    }));

    try {
      let riskResult: ReturnType<typeof mockRiskAssessment>;

      if (options.mock) {
        console.log(colorize('\n使用模拟数据模式（无需Neo4j连接）', 'yellow'));
        riskResult = mockRiskAssessment(orders);
      } else {
        console.log(colorize('\n连接图数据库进行查询...', 'cyan'));
        const neo4jResult = await findPatientInteractionRisks({
          patientId: options.patient,
          orders,
          includeCrossDepartment: true,
        });
        riskResult = {
          risks: neo4jResult.risks,
          totalRisks: neo4jResult.totalRisks,
          highRiskCount: neo4jResult.highRiskCount,
          moderateRiskCount: neo4jResult.moderateRiskCount,
          lowRiskCount: neo4jResult.lowRiskCount,
        };
      }

      // Generate report
      console.log(colorize('\n正在生成药物社交报告...', 'cyan'));

      const reportResult = await generatePatientDrugSocialReport({
        patientId: options.patient,
        drugs: riskResult.risks.map(r => r.interaction),
        risks: riskResult.risks,
        orders,
      });

      if (!reportResult.success) {
        console.error(colorize(`\n报告生成失败: ${reportResult.message}`, 'red'));
        process.exit(1);
      }

      // Build report content
      let reportContent = '';

      if (options.format === 'markdown' || options.format === 'text') {
        const summary = generateRiskSummary(riskResult.risks);

        reportContent = `# 药物社交报告

**患者ID**: ${options.patient}
**生成时间**: ${new Date().toLocaleString('zh-CN')}
**药物数量**: ${orders.length}

## 执行摘要

${summary.summaryText}

## 风险概览

| 风险等级 | 数量 |
|---------|------|
| ${colorize('高风险', 'red')} | ${summary.highRiskCount} |
| ${colorize('中风险', 'yellow')} | ${summary.moderateRiskCount} |
| ${colorize('低风险', 'green')} | ${summary.lowRiskCount} |

## 详细风险分析

${riskResult.risks.length === 0 ? '未发现药物相互作用风险。' : riskResult.risks.map((risk, idx) => `

### ${idx + 1}. ${risk.interaction.drug1Name} + ${risk.interaction.drug2Name}

- **严重程度**: ${risk.riskLevel === 'high' ? colorize('高风险', 'red') : risk.riskLevel === 'moderate' ? colorize('中风险', 'yellow') : colorize('低风险', 'green')}
- **描述**: ${risk.description || '无'}
- **建议**: ${risk.recommendation || '无'}
- **涉及科室**: ${Array.from(new Set(risk.involvedOrders.map(o => o.department))).join(', ') || '未知'}

`).join('\n')}

---

*本报告由 Drug Social Network Navigator 自动生成*
`;
      } else {
        // JSON format
        reportContent = JSON.stringify({
          patientId: options.patient,
          generatedAt: new Date().toISOString(),
          drugCount: orders.length,
          summary: generateRiskSummary(riskResult.risks),
          risks: riskResult.risks.map(risk => ({
            drug1: risk.interaction.drug1Name,
            drug2: risk.interaction.drug2Name,
            severity: risk.riskLevel,
            description: risk.description,
            recommendation: risk.recommendation,
            departments: Array.from(new Set(risk.involvedOrders.map(o => o.department))),
          })),
          llmReport: reportResult.report,
        }, null, 2);
      }

      // Output
      if (options.output) {
        fs.writeFileSync(options.output, reportContent, 'utf-8');
        console.log(colorize(`\n报告已保存到: ${options.output}`, 'green'));
      } else {
        console.log(reportContent);
      }

      console.log('\n');
    } catch (error) {
      console.error(colorize(`\n错误: ${error}`, 'red'));
      process.exit(1);
    }
  });

// ==================== Drug Search Command ====================

program
  .command('search')
  .description('搜索药物及其相互作用')
  .requiredOption('-n, --name <name>', '药物名称')
  .option('--mock', '使用模拟数据进行搜索（无需Neo4j连接）', false)
  .action(async (options) => {
    printHeader('药物搜索');

    console.log(colorize(`搜索药物: ${options.name}`, 'cyan'));

    try {
      if (options.mock) {
        // Mock drug search
        console.log(colorize('\n使用模拟数据模式（无需Neo4j连接）', 'yellow'));

        const mockDrugs = [
          { name: options.name, genericName: '模拟通用名', category: '抗凝药', drugClass: '维生素K拮抗剂' },
          { name: `${options.name}缓释片`, genericName: '模拟通用名', category: '抗凝药', drugClass: '维生素K拮抗剂' },
        ];

        console.log(`\n找到 ${mockDrugs.length} 个相关药物:\n`);
        mockDrugs.forEach((drug, idx) => {
          console.log(`${idx + 1}. ${drug.name} (${drug.genericName})`);
          console.log(`   类别: ${drug.category}`);
          console.log(`   分类: ${drug.drugClass}`);
          console.log('');
        });

        // Show some known interactions
        console.log(colorize('\n已知相互作用 (模拟):', 'bold'));
        console.log(`- ${options.name} + 阿司匹林: ${colorize('高风险', 'red')} - 增加出血风险`);
        console.log(`- ${options.name} + 布洛芬: ${colorize('高风险', 'red')} - 增加出血风险`);
        console.log(`- ${options.name} + 胺碘酮: ${colorize('中风险', 'yellow')} - 影响代谢`);
      } else {
        console.log(colorize('\n连接图数据库进行搜索...', 'cyan'));
        const drugResult = await findDrugByName(options.name);

        if (!drugResult.success || !drugResult.drug) {
          console.log(colorize(`\n未找到药物: ${options.name}`, 'yellow'));
          return;
        }

        console.log(`\n找到药物: ${drugResult.drug.name}`);
        console.log(`通用名: ${drugResult.drug.genericName || '未知'}`);
        console.log(`类别: ${drugResult.drug.category || '未知'}`);
        console.log(`分类: ${drugResult.drug.drugClass || '未知'}`);

        const interactionResult = await findInteractionsByDrug(options.name);
        console.log(`\n发现 ${interactionResult.total} 个相互作用:\n`);

        interactionResult.interactions.slice(0, 10).forEach((int, idx) => {
          const color = int.severity === 'high' ? 'red' : int.severity === 'moderate' ? 'yellow' : 'green';
          console.log(`${idx + 1}. ${int.drug1Name} + ${int.drug2Name}`);
          console.log(`   严重程度: ${colorize(int.severity.toUpperCase(), color)}`);
          console.log(`   描述: ${int.description || '无'}`);
          console.log('');
        });
      }

      console.log('\n');
    } catch (error) {
      console.error(colorize(`\n错误: ${error}`, 'red'));
      process.exit(1);
    }
  });

// ==================== Demo Command ====================

program
  .command('demo')
  .description('使用示例数据进行演示')
  .option('--mock', '使用模拟数据模式（无需Neo4j连接）', false)
  .action(async (options) => {
    printHeader('药物社交网络导航仪 - 演示模式');

    console.log(`
${colorize('欢迎使用 Drug Social Network Navigator!', 'bold')}
${colorize('='.repeat(50), 'cyan')}

这是一个演示模式，使用示例患者数据展示系统功能。

将分析以下示例患者:
- P001: 张三 (心内科) - 使用华法林、地高辛、胺碘酮
- P002: 李四 (内分泌科) - 使用二甲双胍、胰岛素、阿司匹林
- P003: 王五 (消化内科) - 使用氯吡格雷、奥美拉唑
- P004: 赵六 (骨科) - 使用布洛芬、华法林

`);

    const patients = createSamplePatients();

    for (const patient of patients) {
      console.log(colorize(`\n分析患者: ${patient.name} (ID: ${patient.id})`, 'bold'));
      console.log(`科室: ${patient.department}`);
      console.log(`药物: ${patient.orders.map(o => o.drugName).join(', ')}`);

      const result = mockRiskAssessment(patient.orders);

      if (result.totalRisks > 0) {
        console.log(colorize(`\n发现 ${result.totalRisks} 个风险:`, 'yellow'));
        result.risks.forEach((risk, idx) => {
          const color = risk.riskLevel === 'high' ? 'red' : risk.riskLevel === 'moderate' ? 'yellow' : 'green';
          console.log(`  ${idx + 1}. ${risk.interaction.drug1Name} + ${risk.interaction.drug2Name}: ${colorize(risk.riskLevel.toUpperCase(), color)}`);
        });
      } else {
        console.log(colorize('  ✓ 未发现风险', 'green'));
      }
    }

    printHeader('演示完成');

    console.log(`
如需对真实患者数据进行分析，请:
1. 准备 CSV/Excel 格式的医嘱数据文件
2. 使用 batch 命令进行批量分析
3. 使用 report 命令生成详细报告

更多命令请使用 --help 查看。
`);
  });

// ==================== Main ====================

program
  .name('drug-navigator')
  .description('Drug Social Network Navigator - 药物相互作用检测与报告生成工具')
  .version('1.0.0');

program.on('command:*', () => {
  console.error(colorize(`\n无效的命令: ${program.args.join(' ')}`, 'red'));
  console.error('使用 --help 查看可用命令。\n');
  process.exit(1);
});

async function main() {
  await program.parseAsync(process.argv);
}

main().catch((error) => {
  console.error(colorize(`\nFatal error: ${error}`, 'red'));
  process.exit(1);
});
