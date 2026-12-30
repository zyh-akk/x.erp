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
|S1 扩大回归|隔离工作副本 254 个测试文件，Node 24，5 并发|1557 项，1531 通过、23 失败、3 跳过|包含随后修复的 P3-41 旧夹具，不能据此宣布全绿|
|S2 D02/K09|XERP_GL_PROJECTION=1 node --test --test-concurrency=3 tests/{enterprise-*,docker-package,gap-accounting*,audit-v2182-accounting,feedback-batch6,audit-v2182-workflows,mes-work-report-175,production,i18n-*}.test.mjs|101/101 通过|含历史回填、同键 20 并发、异参冲突、第二行中断回滚、重试、重建、反记账、备份还原、重启及读路径切回。另跑原探针 3/3 通过|
|运费与既有故障复测|采购及关联财务 27 项，另跑原生、页面、网络与业务子集 177 项|27/27，177/177|两轮重叠。显式正运费总额按分与各行核对，零值兼容旧版自动求和。抹零测试先拒绝非法部分减免，再模拟旧账样本验证批付余额。盘点固定测试业务日，采购交期随测试日期。|
|环境限制|Java 21 jdk.compiler 模块，IPv6 实际环回套接字|原生 Java 编译运行通过，回环可用|沙箱不允许枚举网卡，未执行局域网地址连通性断言。图片下载使用专用离线测试传输器和模拟网卡，生产地址校验保持不变。|
|历史版本迁移|node --test tests/b03-legacy-multiline-migration.test.mjs tests/codex-rem-1p1-2p2-20261228.test.mjs|5/5 通过，无跳过|从 595b6d2、32a07fc、fb47dc6 实际源码创建临时 SQLite 库，停服后由当前版本启动。涵盖关联回填、同键异参、组合商品退货。|

历史用例优先调用 git archive。历史缺失时从目标仓库按 tests/helpers/legacy-hashes.json 中的完整 SHA 取出列明的 src 文件，放到 XERP_LEGACY_ROOT/<完整 SHA>/src 下。校验器只复制清单中 SHA-256 匹配的文件到一次性目录。此次实际下载了 44 个文件并在写清单前逐一核对 Git blob SHA。不要把测试库带入生产。

## 93a8e8ae 二轮回归与随后 D02–D04 增量

- TZ=Asia/Shanghai，XERP_LEGACY_ROOT 指向已核验的三版历史源码，XERP_JAVA_HOME 指向带 jdk.compiler 的 Java，关闭统计与反馈地址。node --test --test-concurrency=4 --test-timeout=150000 tests/*.test.mjs 覆盖 255 个文件，1563/1563 通过，0 跳过，197.457 秒。含真实临时 SQLite 和 HTTP，外部图片请求使用离线适配，未覆盖真实公网、局域网或浏览器。
- 随后加入分批回填和本地发件队列，XERP_GL_PROJECTION=1 专项 106/106。注入批次中断、校验码漂移、事务失败、延迟重试与旧事件重放。上述全量结果不含该增量。
- node tools/ledger-benchmark.mjs 临时库 2 万行 40 批 345.111 ms，读取 100 行 p50/p95/p99 分别 1.271/2.272/5.282 ms，峰值 RSS 59672 KiB，借贷各 1000000 分。主动持锁设置 40 ms 超时，第二写者等待 41.62 ms。仅作本环境测量。

## K01–K04 与 A03 折旧增量（基于 a241f67a）

node --test --test-concurrency=3 $(grep -l 'fixed-assets' tests/*.test.mjs) tests/i18n-*.test.mjs 共 100/100。独立账套运行 enterprise-cases.test.mjs 共六例。销售发出后应收 830，收款清零，开票后收入 1000、税 130、成本 600。采购退货建单未过账库存仍为 10，按原行过账后 8 件、库存 800、进项 104、应付 904。FIFO 与移动平均分别出库 74、77，作废后恢复 10 件价值 110。折旧 12 次各 950，净值 600，已报废资产不计提。新增同月两批改挂测试在修复前第二笔账户为空，修复后两笔均更新并可统一撤销。100 元三期末期 33.34，撤回末期后净值 33.34。已提折旧资产禁止删除及改写计提基础。尚未验收完整处置损益。

## D01、D04 与 F05 增量

- 三轮 Node 测试，沿用二轮环境与命令，258 文件 1573/1573 通过，0 跳过，181.781 秒。含 K01–K04、事务抽取、导出上限实现和导出权限测试。用例验证多公司连接隔离、重复键回滚、异步拒绝、嵌套拒绝、单次 CSV 合计和摘要、筛选、公式前缀处理和只读人员禁止导出。413 阈值尚需独立大数据测试。
- 随后给仅 gl.close 的账号补测，复现响应泄露 closing 字段，修复后 node --test tests/enterprise-close.test.mjs 5/5，原始 GL 探针 3/3。未将新增第 5 例计入上述 1573。
- Python --api-only 本地通过。Playwright 缓存 chromium-1234 缺失，系统包装器退出 127。1e2d63ef 的 GitHub Actions 52571157250 HTTP 通过，浏览器依赖不支持默认 Ubuntu 26.04，812a4cec 固定 24.04 后重试。

8f964ba6 后执行 node --test tests/enterprise-export-boundaries.test.mjs，1/1。单独向临时只读模型注入数据，10000 行完整返回，10001 行或数据行大于 8 MiB 均 HTTP 413。未动真实凭证。

## 浏览器首条成功证据

fcf9be87 的 [GitHub Actions 52571967529](https://github.com/zyh-akk/x.erp/actions/runs/52571967529/job/162666139329) 独立 HTTP 和真实浏览器均通过。日志显示 /usr/bin/chromium Chromium 158.0.8127.0。此轮只覆盖登录、生产页面、MES 页签、总账、关账确认框。后续脚本增加期初凭证、真正关账、整库下载、添加第二期、恢复、重登录并验证第一期和借贷 12345 分。加强版仅本地 API 已通过，待新 CI。

## 历史科目分类

基于 7d5dbb57 执行 node --test --test-concurrency=3 tests/{enterprise-*,gap-accounting*,i18n-*,audit-v2182-accounting}.test.mjs 72/72。原探针 3/3。GET /api/accounting/subjects/:id/classification-preview?reportClass=expense 返回整个账簿已记账凭证按新旧规则的计算结果与受影响凭证 ID，预览不落账。已用科目改分类在 PUT 与旧 POST 两条入口均需最新 confirmWatermark，改动留存确认者、时间、规则版本、前后分类。并发新记账时旧确认返回 409。UI 新建要求选择分类，历史 API 为兼容原始探针仍接受未分类新科目，关账检查仍会阻断无规则的 6501。分类弹窗和 JSON 下载待浏览器专项。

## 关账与整库浏览器恢复

[7d5dbb57 的独立 CI](https://github.com/zyh-akk/x.erp/actions/runs/52572367248/job/162667518800) 和 565dc3cd 的 52572660183 通过。真实 Chromium 158 运行期初记账、关账、下载 SQLite、创建额外期间、上传临时归档、重新登录、检查仅还原原已关期间及借贷各 12345 分。生产和 MES 进入页签，未实际提交报工。

## A01 成本中心与模板

测试 enterprise-centers.test.mjs 通过。跨账簿无效引用、只读越权、循环、重复、停用、版本冲突、历史部门映射预览、分摊尾差、停用后冲回和模板还原均验证。首轮扩展选择 123 项中 Java 工具路径缺失 1 项，设置 XERP_JAVA_HOME=/tmp/erp-jdk 后 node --test --test-concurrency=3 tests/{enterprise-*,gap-accounting*,i18n-*,audit-v2182-*,docker-package}.test.mjs 123/123。新浏览器步骤另验。成本中心和模板随 glBooks 备份，旧部门只提供匹配建议，新录入凭证冻结中心名称。模板从已记账普通凭证生成，套用后仍走草稿、审核、记账。分摊按万分比最大余数法，同余时按输入顺序。

## D04 百万行增量

node --test tests/enterprise-{projection,durability,export-boundaries}.test.mjs 5/5。node tools/ledger-benchmark.mjs --large 在临时 SQLite 完成 1000000 行 2000 批回填，17978.373 ms。100 行游标页 p50/p95/p99 为 0.556/1.533/2.689 ms，峰值 RSS 153952 KiB，主动设置写竞争 40 ms 超时实测 42.428 ms，借贷各 50000000 分。合成同日数据，不代表真实生产吞吐。

## A01 远程证据与 A02 初次验证

eea2829e 浏览器 52620181243、Docker 52620181254 成功。浏览器以 Chromium 158 真实创建两个中心、检查两个分摊输入框，完成关账、下载、恢复、重登录、核实借贷和中心数量。未在浏览器实际保存分摊。dd633930 为 D04 百万行提交。
A02 增量执行 node --test --test-concurrency=4 tests/{enterprise-*,audit-v2182-workflows,i18n-*,docker-package,gap-accounting*}.test.mjs。首次编辑测试夹具将行摘要误作到期日，修改选择器并断言到期日保留后 73/73。应收、应付各一套临时公司 API 用例，测试日期账龄、异人阻断、超额、只读、双用户竞争只成功一次、核销后禁止直接冲回、撤销去重、备份恢复和缺表保护。账龄基于已过账分录和账簿币种，无到期日回退凭证日。仅提供手工分配；业务自动关联与银行调节仍待实现。

## ae40e38b 复核和 K11、K12 增量

- Docker 52620794411 成功。浏览器 52620794454 成功，日志确认 Chromium 158 下载历史分类差异，验证 6501 余额差额从 -500 分到 0 并确认分类，打开账龄窗口。完整关账和整库恢复继续通过。
- 本地临时工作树 node --test --test-concurrency=4 --test-timeout=180000 tests/*.test.mjs 共 1580，1577 通过，缺历史 595b6d2、32a07fc 两项失败，fb47dc6 一项跳过。不能算全量通过。完整历史远程执行见 52620794427。
- 随后 node --test --test-concurrency=3 tests/{enterprise-trade,ux-v2188-*,code-ui-20261204-*,i18n-*,v2203-codex-16-*}.test.mjs 152/152。K11、K12 各跑含税订单、4+6 分批履约、发票、300+830 分批收付、多行分配、幂等重试、异参冲突、库存和总账对账。银行余额调节表按账户跨导入批次，以手填期初和区间流水推算，列出双方未匹配项，差额为零仍有未匹配项不可判定已勾对。支持多笔账面匹配一条银行记录。手续费作为未匹配记录，未自动生成费用凭证。未验单笔资金拆配多条银行流水。

## 2cc9ac0e 后增量 · 2026-12-30

- 已恢复原文 20417 字符。P-A02、O-A03 两项银行测试先失败，原因为整笔占用和未处理费用请求。修复后银行及购销关联 21/21。跨批次拆分保留原金额快照，撤销释放额度，改动后转待复核。独立支出明确确认后在勾对事务内生成费用，经现有制证审核流程入账。未自动判定净额结算中的隐含手续费。
- Linux、Playwright、Chromium 143.0.7499.0 实际操作登录、生产、MES、成本中心、关账、备份恢复、历史分类及账龄。刷新后从财务打开账单，100 元流水分别勾对 40、60，确认新增 2.01 元费用，银行与账面余额均 9799 分，三行均已勾对。[界面](evidence/bank.png)。执行 XERP_SCREEN_DIR=/tmp/screens python tools/enterprise-smoke.py。
- [PostgreSQL 16.16](POSTGRES.md) 独立总账投影 1/1。[K18 和 K19](RECOVERY.md) 关联 16/16。[K20](CONCURRENCY.md) 两个独立公司库关联 14/14。专项相互重叠，不相加。
- 首轮全量 1604 项，1595 通过、7 失败、2 跳过。补 .dockerignore 与三语词库，调用 JDK 21 内置 jdk.compiler/com.sun.tools.javac.Main 还原缺少的 javac 命令。Java 与隔离打包重测 20/20。Docker 本机无守护进程，镜像构建需核对同提交 Actions。
- 用 git checkout-index 导出独立干净目录，Git 历史仅供旧版本提取，Node 24.24.0、TZ=Asia/Shanghai、--test-concurrency=6 --test-timeout=180000 重跑 tests/*.test.mjs，含 K20 在内 1605/1605，0 失败、0 跳过，138751.885145 ms。该轮不含后续资产计划变更。

- CI-429-01 见 ISSUES.md。88d1bfe 远端 Node 为 1604/1605，1 失败，0 跳过。本地通过不覆盖远端失败。该提交 Docker 52712257765 和浏览器 52712257745 成功。
- CI-429-01 干净归档复测 Node 24.24.0、TZ=Asia/Shanghai、--test-concurrency=6 --test-timeout=180000：1605 项全部通过、失败 0、跳过 0，129920.004944 ms。未包含下一批资产及 MRP 增量。
