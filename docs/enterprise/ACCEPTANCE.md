# 验收流水

|范围|环境和命令|结果|证据与边界|
|---|---|---|---|
|S0 原始基线|Node 24.24.0，见 BASELINE.md|1550 项，1502 通过，45 失败，3 跳过|检索副本，非完整 Git 工作树|
|S0 补依赖复跑|首轮失败文件的独立子集|313 项，284 通过，29 失败|不可将两轮数值相加|
|S0 恢复与重启|node --test tests/enterprise-recovery.test.mjs|上轮通过|一次性 SQLite 账套，非生产备份|
|S0 浏览器|python tools/enterprise-smoke.py|未通过|/usr/bin/chromium 仅为包装器，/usr/lib/chromium 指向空缺的 /opt/codex/browsers/chromium；无真实页面证据|
|S0 本轮复核|恢复测试和 MES 测试各 1 项，原始探针与浏览器单独运行|2 通过，探针 3 项复现，浏览器启动失败|见 S0 基线。原件 SHA-256 分别为 b7e2579ebbddd50aa7096bccbb88baf50cdf3a603a640df223e094ea6ea53d6f7、7cc1ae1ca2426f5dc417df6eb1b62363be09aaec01a274a86b8f40c5ac9452a4|
|S1 账表与关账接口|node tools/xERP-GL-Probe.mjs|3/3 通过|期初 100000 分、筹资 200000 分、6501 未映射时 409|
|S1 原任务书 03 节选测|10 文件 Node 24.24.0|59/59 通过|原 S0 生产页面 VM 夹具失败已修复|
|S1 接口和页面脚本回归|node --test --test-concurrency=3 tests/{enterprise-*,production,mes-work-report-175,gap-accounting*,audit-v2182-accounting,feedback-batch6,i18n-*,four-feature-integration-ui,web-feedback-b5-gl-grain-fincat-171-173-174}.test.mjs|106/106 通过|与上一行有重叠。含写入竞态、现金流行分类、权限、恢复和多语种，未覆盖实际浏览器|
|S1 凭证与发版回归|node --test tests/audit-v2182-workflows.test.mjs tests/codex-v310-audit-p2p3-proj-exp-io-sec.test.mjs|12/12 通过|修正测试用 DOM 将摘要错传为现金流活动的夹具，增加活动持久化断言。未发版时必须拒绝空清单，另用临时制品走完整校验。|
