# 企业开发恢复索引

先核对 git status、main 与远程 SHA，再读 [当前断点](CURRENT_STATE.md)、[验收流水](ACCEPTANCE.md) 和 [任务表](TASKS.md)。最新授权只允许向自有 main 快进。附件中旧的分支和禁止推送设置已覆盖，生产访问和部署仍禁止。

[21 节原文](xERP-Original-21-Section-20261230.md) 共 20,417 字符，SHA-256 为 `75ed7beb670962af439d384de21fd096b21b7156afb335f21d1b7224d2579efb`。原文编号记作 O，计划编号记作 P。例如 P-D04 包含翻页和性能，O-D04 是库存分类账。P-A03 对应 O-A04 资产，P-R03 对应 O-R08、O-R09，O-R03 的 CRM 在 P-R02。

|章节|原文行|主题|核查入口|
|---|---|---|---|
|1|20–32|目标与范围|[FEATURE_MATRIX](FEATURE_MATRIX.md)|
|2|33–65|授权边界|[DECISIONS](DECISIONS.md)|
|3|66–135|源码与基线|[BASELINE](BASELINE.md)|
|4|136–198|执行与复核|[MASTER_PLAN](MASTER_PLAN.md)|
|5|199–286|恢复记录|[CURRENT_STATE](CURRENT_STATE.md)|
|6|287–360|技术约束|[ARCHITECTURE](ARCHITECTURE.md)|
|7|361–438|基线及审计|[stages/S0](stages/S0.md)|
|8|439–506|账表正确性|[stages/S1](stages/S1.md)|
|9|507–639|数据基础|[stages/S2](stages/S2.md)|
|10|640–771|财务|[stages/S3](stages/S3.md)|
|11|772–863|供应链|[stages/S4](stages/S4.md)|
|12|864–990|制造|[stages/S5](stages/S5.md)|
|13|991–1075|集团|[stages/S6](stages/S6.md)|
|14|1076–1261|扩展与交付|[stages/S7](stages/S7.md)|
|15|1262–1332|测试门禁|[ACCEPTANCE](ACCEPTANCE.md)|
|16|1333–1472|业务场景|[TEST_MATRIX](TEST_MATRIX.md)|
|17|1473–1517|修复闭环|[ISSUES](ISSUES.md)|
|18|1518–1561|阶段验收|[FINAL_ACCEPTANCE](FINAL_ACCEPTANCE.md)|
|19|1562–1612|版本控制|[CHANGELOG](CHANGELOG.md)|
|20|1613–1699|最终核查|[FINAL_ACCEPTANCE](FINAL_ACCEPTANCE.md)|
|21|1700–1778|继续执行|[CURRENT_STATE](CURRENT_STATE.md)|

每个任务按 [功能矩阵](FEATURE_MATRIX.md) 的 O 编号、[计划任务表](TASKS.md) 的 P 行和阶段依赖定位。记录实际修改文件、迁移影响、问题编号和复现、验证命令、失败修复、通过数与对应提交。不将候选入口、用例名称或部分通过折算成整项验收。

## 既有开发文档

以下为基准提交下的逐文档复核入口。修复记录描述各自历史版本，保留对应测试目标。

|来源|行数|关联主题|
|---|---:|---|
|[RELEASE_CHECKLIST.md](../RELEASE_CHECKLIST.md)|17|R09|
|[SECURITY_HARDENING.md](../SECURITY_HARDENING.md)|26|D08、R08|
|[audit-v2182.md](../audit-v2182.md)|115|B01、B02、B04、D08|
|[audit-v2187-fixes.md](../audit-v2187-fixes.md)|126|B01、B02、B04、D08|
|[audit-v2208-fixes.md](../audit-v2208-fixes.md)|225|B01、B02、B04、D08|
|[category-3-level.md](../category-3-level.md)|39|L03|
|[code-ui-check-20261204-fixes.md](../code-ui-check-20261204-fixes.md)|110|B01、B02、B04、D08|
|[code-ui-check-20261204.md](../code-ui-check-20261204.md)|237|B01、B02、B04、D08|
|[ecommerce-import.md](../ecommerce-import.md)|202|R01、L02|
|[fix-category-todo-batch.md](../fix-category-todo-batch.md)|100|B01、B02、B04、D08|
|[fix-v2203-codex-16.md](../fix-v2203-codex-16.md)|70|B01、B02、B04、D08|
|[gap-fill.md](../gap-fill.md)|93|A01、L01、L02|
|[i18n-en.md](../i18n-en.md)|28|D10|
|[multi-currency.md](../multi-currency.md)|28|A07|
|[multi-platform-import-validation.md](../multi-platform-import-validation.md)|85|R01、L02|
|[multi-platform-order-import-guide.md](../multi-platform-order-import-guide.md)|133|R01、L02|
|[open-api.md](../open-api.md)|171|D06、D08、R09|
|[project-management.md](../project-management.md)|92|A05、R04|
|[v2.20.4.md](../releases/v2.20.4.md)|37|R09|
|[v2.20.7.md](../releases/v2.20.7.md)|34|R09|
|[sales-ship-shortage.md](../sales-ship-shortage.md)|93|L02、M02|
|[taobao-order-import-guide.md](../taobao-order-import-guide.md)|241|R01、L02|
|[ux-check-20261203.md](../ux-check-20261203.md)|64|B01、B02、B04、D08|
|[ux-v2188-fixes.md](../ux-v2188-fixes.md)|149|B01、B02、B04、D08|
