# 企业扩展基线 · S0

基线为 main 的 68ab365180eb642fec42e672ff3d0cb74580a419。Node 24.24.0、内置 SQLite、Linux。根路径未检出 AGENTS.md。当前执行环境通过 GitHub 按提交读取文件，无法枚举完整 Git 树。按测试导入和文件名检索到 252 个已有测试文件，不能据此认定覆盖所有分支或目录。

## 验收方法

在干净副本根目录运行。仅使用一次性账套，不连接真实业务库。

```sh
node --test --test-concurrency=5 --test-timeout=120000 tests/*.test.mjs
node --test tests/enterprise-recovery.test.mjs tests/mes-work-report-175.test.mjs tests/production.test.mjs
python tools/enterprise-smoke.py
```

最后一项要求 Python Playwright 和 Chromium。脚本自行启动环回地址，使用随机端口、临时目录和测试账号。此环境只有 Chromium 启动脚本，缺少浏览器本体，真实浏览器结果待验证。生产与 MES 可通过 HTTP 测试核查先后报工、跨仓权限和重试，不能替代浏览器结论。

## 运行边界

|入口|部署或权限|取证|
|---|---|---|
|单公司 src/server.js|每公司独立数据目录，SQLite erp.db|GET /api/ping，GET /api/data|
|多公司 src/portal.js|registry.db 维护公司入口，权限随公司切换|POST /api/portal/login，GET /api/portal/accounting/report|
|Dockerfile 与 docker-compose.yml|从当前源码构建，挂载 /data|重建前另存数据目录并演练恢复|
|Windows、飞牛、Android|分别依赖安装脚本、清单、签名环境|发行包校验与源码测试分开|
|备份与恢复|管理员|GET /api/backup，POST /api/restore|
|工序|生产权限和授权仓库|POST /api/mes/workorders/:id/report|
|总账|finance 或 gl.view、gl.edit、gl.audit、gl.post、gl.close 各分权，反结账限管理员|GET /api/accounting/books/:id/report，POST /api/accounting/vouchers/:id/actions/:action，POST /api/accounting/periods/:id/close|

## 原始结果和复现

首轮 253 文件含新增恢复用例，共 1550 项，1502 通过，45 失败，3 跳过。首次运行期间补取了依赖，缺文件失败必须复测。单独验证已记账 12345 分、已关期、备份后新增期间、恢复并重启。余额表、期间、凭证、科目与成本层均与备份一致。

- 2025 年 12 月，期初借 1002 贷 4001 共 100000 分，原实现期初现金为零。再借 1002 贷 2501 共 200000 分，原实现列经营流入。借 6501 贷 1002 共 3000 分，试算为零，资产 297000 分，负债权益 300000 分，仍允许关账。责任模块为 src/accounting.js 的 statements 和 close。
- tests/production.test.mjs 的页面 VM 缺少 ui、tabs、prodSearchOpts。发布校验测试依赖已经发布的清单。切换维护仓库后缺少多语言条目。以上由 S1 回归覆盖。
- 测试失败按下表定位。以文件名配合 node --test tests/文件名 可复跑。不要用系统日期修饰真实单据，也不要改低性能门槛。历史升级需要完整 Git 提交，网络和 Java 检查要求系统支持网卡枚举、JDK 与相应 SDK。

|原始失败文件|项数|
|---|---:|
|agri-grain-ui-20261204.test.mjs|1|
|android-pdf-preview.test.mjs|1|
|api.test.mjs|1|
|audit-19-fixes.test.mjs|1|
|audit-2211.test.mjs|3|
|audit-38-fixes.test.mjs|2|
|audit-v2180-cloud.test.mjs|4|
|audit-v2182-native.test.mjs|1|
|audit-v2187-native.test.mjs|1|
|audit-v2187-ui.test.mjs|1|
|batch-2203.test.mjs|1|
|bigseller-extension-176.test.mjs|1|
|category-3level-unified-stats.test.mjs|1|
|codex-audit-122-128-32.test.mjs|1|
|codex-audit-v2230-fixes.test.mjs|1|
|codex-rem-1p1-2p2-20261228.test.mjs|2|
|codex-v310-audit-p2p3-proj-exp-io-sec.test.mjs|1|
|docker-package.test.mjs|1|
|ecommerce-analytics.test.mjs|1|
|ecommerce-images.test.mjs|7|
|four-feature-integration-ui.test.mjs|1|
|harmony-prototype-220.test.mjs|1|
|i18n-en.test.mjs|1|
|i18n-tier3-198.test.mjs|1|
|i18n-zh-tw.test.mjs|1|
|plugin-1688-price-sync.test.mjs|1|
|production.test.mjs|1|
|public-ipv6-setting.test.mjs|2|
|sales-purchase-linkage.test.mjs|1|
|todo-batch-b6-d.test.mjs|1|
|ux-v2188-ui.test.mjs|1|

首轮失败文件补取依赖后独立重跑 313 项，284 通过，29 失败。两轮分母不同，不能把两轮通过数相加。剩余项含原生构建环境、网卡枚举、历史提交、扩展资源、翻译、生产表单、负库存提示、盘点、抹零、图片导入和交期断言。基线记录用于区分遗留故障与新回归，不构成上线批准。
