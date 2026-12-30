# 逐项交叉索引 · 2cc9ac0

O 指 [原文](xERP-Original-21-Section-20261230.md)，P 指 [计划](xERP-Codex-Plan.md) 第 05 节。§ 后为章节和行号。按业务含义关联，可一对多。P 的独立要求及差异另见 [TASKS](TASKS.md)。各行是验收单元，阶段文件逐条列出子条件。测试列是最近的复查入口，不能据此认定全部子条件已实现。

|原文及行号|目标|计划对应|实现或核查入口|关联测试|基线与缺口|
|---|---|---|---|---|---|
|[O-B01 · 368](stages/S0.md)|项目审计|B01|src/server.js|api|入口与数据库清单待动态比对|
|[O-B02 · 381](stages/S0.md)|测试基线|B02|src/server.js|api|历史全量见验收流水|
|[O-B03 · 402](stages/S0.md)|财务专项复现|B03|src/accounting.js|enterprise-close|探针有记录，MES真实提交待验|
|[O-B04 · 415](stages/S0.md)|建立浏览器 E2E 测试环境|B03|src/index.html|enterprise-recovery|关账恢复已冒烟，业务操作未覆盖|
|[O-F01 · 446](stages/S1.md)|期初现金余额修复|F01|src/accounting.js|enterprise-close|期初探针通过，跨期复核|
|[O-F02 · 448](stages/S1.md)|现金流量分类重构|F02|src/accounting.js|enterprise-close|借款探针通过，交易分类差异待审|
|[O-F03 · 450](stages/S1.md)|报表不平衡时禁止结账|F03|src/accounting.js|enterprise-close|未映射拒绝，复核全期间|
|[O-F04 · 452](stages/S1.md)|报表计算模块化|F04|src/accounting.js|enterprise-close|calculate与预检已有，累计与模板待验|
|[O-F05 · 454](stages/S1.md)|财务权限和岗位分离|F05|src/accounting.js|enterprise-close|关账回包已修，撤权及导出待验|
|[O-F06 · 456](stages/S1.md)|会计期间一致性|F04|src/accounting.js|enterprise-close|期间重验已有，检查所有业务日期写入口|
|[O-F07 · 458](stages/S1.md)|历史凭证及业务来源一致性|§04.80|src/accounting.js|enterprise-durability|逐行比对修订和冲回来源|
|[O-T01 · 460](stages/S1.md)|修复生产页面测试夹具并通过真实浏览器验证页面|T01|src/index.html|production|VM已修，补浏览器真实报工|
|[O-D01 · 550](stages/S2.md)|数据访问层及事务封装|D01|src/ledger-store.js|enterprise-store|同步事务已测，写入钩子仍在业务层|
|[O-D02 · 552](stages/S2.md)|数据库版本化迁移|D02|src/ledger-projection.js|enterprise-durability|分批回填已测，跨版本往返待验|
|[O-D03 · 554](stages/S2.md)|总账分录查询模型|D02|src/ledger-projection.js|enterprise-projection|凭证投影已测，核对全部报表口径|
|[O-D04 · 556](stages/S2.md)|库存分类账查询模型|L03/§04.99|src/server.js|stockflow|库存分录重建与关账保护待验|
|[O-D05 · 558](stages/S2.md)|业务事件及可靠消息机制|D03|src/ledger-projection.js|enterprise-durability|总账本地队列已测，其他事件待验|
|[O-D06 · 560](stages/S2.md)|幂等、重试、断点恢复|D03|src/gap-features.js|enterprise-projection|K09凭证重放已测，进程强退待验|
|[O-D07 · 562](stages/S2.md)|查询分页、索引和导出优化|D04|src/ledger-projection.js|enterprise-export-boundaries|百万行已测，异步导出待验|
|[O-D08 · 564](stages/S2.md)|权限统一及审计|F05/§04.83|src/security-config.js|security-audit|角色变更与跨公司审计联验|
|[O-D09 · 566](stages/S2.md)|SQLite 与 PostgreSQL 适配|§04.110|src/ledger-store.js|enterprise-store|单独验证PostgreSQL隔离和回滚|
|[O-D10 · 568](stages/S2.md)|前端模块化基础设施|§04.88|src/index.html|gap-ui|模块化与打包验证|
|[O-A01 · 647](stages/S3.md)|总账管理|A01/A04|src/accounting.js|enterprise-centers|模板已测，损益及年结待验|
|[O-A02 · 668](stages/S3.md)|应收应付|A02|src/open-items.js|enterprise-open-items|余额账龄已测，批量及坏账待验|
|[O-A03 · 682](stages/S3.md)|资金管理|A02/L04|src/server.js|enterprise-trade|余额调节已测，拆配和手续费见增量记录|
|[O-A04 · 696](stages/S3.md)|固定资产|A03|src/server.js|enterprise-cases|直线折旧已测，处置和减值待验|
|[O-A05 · 710](stages/S3.md)|成本与预算|A01/A04|src/cost-centers.js|enterprise-centers|成本中心已测，预算承接释放待验|
|[O-A06 · 722](stages/S3.md)|财务报表|F04/§02.25|src/accounting.js|enterprise-close|对比、累计、钻取和模板待验|
|[O-A07 · 734](stages/S3.md)|多币种|A05|src/currency.js|multi-currency|复核历史快照与重估|
|[O-A08 · 743](stages/S3.md)|税务与发票|§02.24|src/tax-money.js|gap-tax|进销项核对、红冲和授权接口待验|
|[O-L01 · 779](stages/S4.md)|采购管理|L01/L02|src/gap-features.js|gap-purchase-requests|请购到付款含质检和三单匹配待验|
|[O-L02 · 795](stages/S4.md)|销售管理|L01/L02|src/server.js|enterprise-trade|报价信用及预占和退货联验|
|[O-L03 · 810](stages/S4.md)|仓储管理|L03|src/server.js|stockflow|冻结、安全库存与批次追溯联验|
|[O-L04 · 827](stages/S4.md)|库存成本|L02/L03|src/server.js|enterprise-cases|FIFO和加权已有，历史重算待验|
|[O-M01 · 872](stages/S5.md)|BOM|M01|src/server.js|production|冻结旧单、版本生效与环检测|
|[O-M02 · 886](stages/S5.md)|物料需求计划 MRP|M02|src/gap-features.js|sales-ship-shortage|缺货转单不覆盖多级净需求|
|[O-M03 · 905](stages/S5.md)|生产管理|M03|src/server.js|production|产能日历和分批完工联验|
|[O-M04 · 924](stages/S5.md)|MES|M03|src/server.js|mes-work-report-175|HTTP已测，扫码报工至看板待验|
|[O-M05 · 938](stages/S5.md)|制造成本|M04|src/accounting.js|production|在制分摊和自动凭证待验|
|[O-M06 · 951](stages/S5.md)|委外加工|M04|src/server.js|production|发料收货付款已有入口，损耗与费用归集待验|
|[O-M07 · 962](stages/S5.md)|质量管理|M04|src/server.js|stockflow|检验、隔离和放行全流程待验|
|[O-G01 · 998](stages/S6.md)|集团基础|G01/G02|src/portal.js|portal|母子关系、成员授权及时效|
|[O-G02 · 1010](stages/S6.md)|跨公司业务|G03|src/portal.js|gap-accounting-portal|交易双方关联、冲销与差异|
|[O-G03 · 1020](stages/S6.md)|集团报表|G01/G02/G03|src/portal.js|gap-accounting-portal|验证折算、缺失阻断和批次失效|
|[O-G04 · 1033](stages/S6.md)|合并抵销|G03|src/portal.js|gap-accounting-portal|抵销及复核撤销不能改子账|
|[O-R01 · 1081](stages/S7.md)|数据迁移中心|R01|src/server.js|b03-legacy-multiline-migration|历史版本升级与厂商导入分验|
|[O-R02 · 1117](stages/S7.md)|自定义审批中心|R02|src/server.js|approval|指定人、会签、转交与超时联验|
|[O-R03 · 1133](stages/S7.md)|CRM|R02|src/server.js|gap-contracts|商机转单与漏斗待验|
|[O-R04 · 1145](stages/S7.md)|人力资源|R02|src/server.js|balanced-batchB-stmt-grain-hr-cat-inv135|薪资权限、成本与总账核验|
|[O-R05 · 1162](stages/S7.md)|设备管理|R02|src/server.js|repair-intake-218|客户维修用例不能替代自有设备保养|
|[O-R06 · 1173](stages/S7.md)|经营分析中心|R02|src/ecommerce-analytics.js|projects|统一指标、钻取和导出待验|
|[O-R07 · 1192](stages/S7.md)|AI 助手扩展|§01/原文独有|src/ai-helper.js|todo-batch-v2230-b5-ai|本地权限、外发默认关闭与来源追溯|
|[O-R08 · 1213](stages/S7.md)|系统管理及运维|R03|src/server.js|enterprise-recovery|整库恢复已测，异地加密和切回待验|
|[O-R09 · 1233](stages/S7.md)|部署及交付|R03/§06|src/portal.js|docker-package|核验多平台、安装、文档与源码包|
