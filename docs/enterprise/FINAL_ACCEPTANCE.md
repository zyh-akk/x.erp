# 企业 ERP 验收记录 · IN_PROGRESS

截至 2026-12-30，允许在隔离环境继续验证。企业试运行和生产使用均未签收。以下区分版本基线与专项增量。后续执行结果见 [验收流水](ACCEPTANCE.md) 和 [当前断点](CURRENT_STATE.md)。

## 版本及证据

- 恢复基准为 `2cc9ac0e740218fce6d9b71f935e5e6a2f854d64`。交接记录对应 [Node](https://github.com/zyh-akk/x.erp/actions/runs/52621276556) 1599 项，通过 1599、失败 0、跳过 0，[Chromium 冒烟](https://github.com/zyh-akk/x.erp/actions/runs/52621276835) 与 [Docker](https://github.com/zyh-akk/x.erp/actions/runs/52621276631) 成功。这些结果不能覆盖新变更。
- 历史 SQLite 百万行回填 17978.373 ms，100 行查询 p50/p95/p99 为 0.556/1.533/2.689 ms，峰值 RSS 153952 KiB，写竞争等待 42.428 ms。仍需库存、报表、导出与持续负载的独立数据。
- 原有中文操作入口、单公司及多公司、SQLite、购销存、生产、MES 和财务模块继续保留。同步事务已抽取，账表规则、可选投影、成本中心、开放项和银行余额调节均有专项证据。[修改历史](CHANGELOG.md) · [完整需求](FEATURE_MATRIX.md) · [测试设计](TEST_MATRIX.md)

## 阶段边界

|阶段|已有证据|仍需核验|
|---|---|---|
|S0|临时库、回归基线、浏览器登录与恢复|全角色操作及截图、接口与状态机清单|
|S1|期初、借款、报表和关账阻断、历史分类预览|全期间保护与历史来源一致性|
|S2|分录投影、断点、队列及大库游标；[PostgreSQL 独立验证](POSTGRES.md)|库存投影与跨业务查询一致性|
|S3|手工分配、账龄、中心和折旧|资产处置、预算、跨年与汇兑|
|S4|分批购销、退货、FIFO 与移动加权|质检、信用、暂估和成本重建|
|S5|生产、MES 既有用例|多级 MRP、质量隔离、制造及委外结算|
|S6|网关独立公司与账簿查询|三公司交易、汇率、快照和抵销撤销|
|S7|备份还原与历史版本用例|厂商导入、扩展模块、全平台安装和容灾切回|

## 场景结果

- K01–K04 的 HTTP 样例通过，直线折旧样例未覆盖资产完整处置。K05–K08 未完整验收。K09 已测凭证重放，K10 已测预检后插入草稿，独立会话并发仍需专项证据。
- K11、K12 的分批履约、发票和收付核销已有用例。请购及检验、报价及信用预占尚未全链核验。K13–K17 保留待验。
- K18、K19 在合成账套通过提交前后进程异常退出及旧版升级回退再升级，实际断言见 [恢复演练](RECOVERY.md)。K20 [独立双公司四用户](CONCURRENCY.md) 并发通过，门户和同库多进程另验。

## 复验及交付条件

在完整 Git 工作树配置 Node 24、JDK 和 Playwright Chromium。仅向临时目录启动网关，避免使用默认业务目录。部署配置见根目录 Dockerfile、docker-compose.yml 与 [部署安全选项](../SECURITY_HARDENING.md)，本轮不部署。

```sh
export TZ=Asia/Shanghai XERP_STATS_URL='' XERP_FEEDBACK_URL=''
node tools/xERP-GL-Probe.mjs
node --test --test-concurrency=3 --test-timeout=180000 tests/*.test.mjs
python tools/enterprise-smoke.py
node tools/ledger-benchmark.mjs --large
node src/portal.js --host 127.0.0.1 --data "$(mktemp -d)" --port 8686
```

[架构](ARCHITECTURE.md) · [数据变更](DATABASE.md) · [接口](API.md) · [权限](PERMISSIONS.md) · [迁移](MIGRATIONS.md) · [备份及回退](ROLLBACK.md) · [许可核对](LICENSE_REVIEW.md)

全量浏览器操作、干净安装、新版本 Docker 及最终回归须绑定对应提交。详见 [问题登记](ISSUES.md)。真实厂商与税务授权、硬件及签名环境另验。企业仍需确认 [核算口径](ACCOUNTING_RULES.md) 中的确认节点、折旧、汇兑、税务和集团规则。
本轮银行与恢复并发增量在独立目录回归 1605/1605，零失败、零跳过。银行 UI 和 PostgreSQL 投影专项通过。后续资产变更需独立回归。

88d1bfe 本地 1605/1605，远端 1604/1605。锁竞争复现与处理见 ISSUES.md 的 CI-429-01。
