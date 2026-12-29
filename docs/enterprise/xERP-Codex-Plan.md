# x.erp 企业化扩展｜源码对照、验收样例与 Codex 任务书

2026-12-29 · 适用范围为国内多公司制造企业，第一期按人民币、单一法人、单账簿试点设计。集团先做管理汇总，法定合并另行验收。未获取企业真实数据、科目表、税务政策或现有软件接口。本文是技术方案，不构成财税或法律鉴证。

## 01　结论与范围

保留 x.erp 的业务录入、中文界面、扫码、打印、多公司网关和生产订单。第一项投资放在账表一致性、期间控制与可追溯性。第一阶段继续使用 Node.js 和 SQLite。先运行一家公司一个已结月份的脱敏业务副本，逐项核对到账套、科目、往来单位、仓库和订单。保留航天信息、用友或现有财务系统作为试点对照，将心作为生产数据来源候选。接口和授权尚未核实，先支持只读文件交换。

固定 GitHub 参照，后文 X 和 E 均指这些快照。ERPNext 选取开发分支了解能力边界，不把开发分支当作生产发行版。

- [X · Zyc009234/x.erp main](https://github.com/Zyc009234/x.erp/tree/0fbe322ccd847f648d7ec7da2f903c39e23e83bb)
- [E · frappe/erpnext develop](https://github.com/frappe/erpnext/tree/a977ceec41084537d2151acb4f57fc2eeecc9abd)

证据按“代码”表示读取过实现或模型，“测试”表示存在具体用例，“目录”仅确认有模块。标为“未见”的能力，指所查路径没有足够证据，需在目标版本全局查找后再建表。源码审阅不覆盖每个文件、客户端和扩展。

## 02　业务能力对照

|业务|X 已有证据|E 参照|开发决定和验证条件|
|---|---|---|---|
|组织和权限|portal.js 的 companies、members、sessions 与公司独立进程和数据库|GL Entry 有 company、finance_book，合并报表遍历子公司|保留隔离。增加集团只读授权、公司树有效期和报表批次。普通公司用户不得看到兄弟公司|
|科目和辅助核算|accounting.js 的 linesOf 校验末级、启用、必填维度，支持客户、供应商、项目、部门、仓库、账户|GL Entry 记录 cost_center、project、party 等，general_ledger.py 支持分配|补有版本的科目属性与成本中心树。部门文本迁移成主数据 ID，保留历史名称|
|凭证|手工、期初、审核、记账、反记账、冲回，独立审核可关闭|Journal Entry 测试涵盖跨公司、冲回、多币种|保留原流程。企业模式禁直接改已过账事实，纠错追加反向分录和关联原因|
|自动制证|capture → glEvents → desired → deltaLines → glVouchers，glMappings 按账簿和事件去重|销售和采购发票的 on_submit、make_gl_entries 进入统一总账处理|明确发货、签收、开票、收款谁确认收入。按业务行跟踪，防止发货与开票重复计收入|
|税价|tax-money.js 以 BigInt 定点换算、分配尾差，gap-features.js 分批拆税|Sales / Purchase Invoice 有单独凭证构建逻辑|保留金额核心，明确折扣、运费、退货和尾差顺序。税额计算、发票登记、税局接口分别验收|
|报表|report 汇总已记账凭证，statements 已有利润、资产负债、现金流量三表|financial_statements、custom_financial_statement、cash_flow 等目录|改造分类与行次映射，支持来源下钻、上期数、累计数、版本锁定和未分类告警|
|结账|检查未过账凭证、业务异常和试算，管理员倒序反结账|Period Closing Voucher 检查以后期间、结转账户、库存关账新鲜度|独立设计期间锁和损益结转。避免结转凭证把经营利润冲成零|
|收付核销|partyPayments、finance 与预收预付分开，部分核销可生成分录|Payment Ledger Entry 独立维护原单、对单、往来、到期日、解除关联。Payment Reconciliation 分配核销|增加开放项及分配流水。核销后可逆、按截止日重算账龄，与总账逐客户对平|
|银行|server.js 26243 起已有账单、候选匹配和一行多流水勾对|Bank Transaction、Bank Statement Import、Bank Reconciliation Tool 目录|加渠道唯一流水、拆分匹配、手续费和余额调节表。重复导入不增加余额|
|固定资产|20566 起已有卡片、状态、残值、使用月数、直线折旧、撤销，非现金费用入账|Asset 有可使用日期、多账簿、折旧方法、处置日期，测试覆盖处置退回和重过账|补按资产逐期计划、变动、处置损益、减值和追溯。折旧起算政策由财务确定|
|外币|自动制证限 CNY/PHP，事件保存汇率快照|GL Entry 区分交易币、科目币、报告币，已有重估模块目录|先冻结历史汇率，补汇兑损益和重估。未支持币种必须提示并阻断自动过账|
|预算|pmBudget 和 pmBudgetApprove 已有项目预算|总账分配逻辑及 Budget、Budget Variance Report 目录|补年度、期间、成本中心、科目控制。申请占用、订单承接、入账释放不能重复扣减|
|销售|订单、分批履约、退货、客户信用额度、合同、缺货转请购|Sales Invoice 有独立提交和总账生成，Pricing Rule 目录|保留履约。补订单行到出库、发票、回款的余量表及信用超限审批|
|采购|请购、审批、转采购、计划到货核销、多行发票关联|Purchase Receipt、Purchase Invoice 与未开票收货报表|补订单、收货、发票三单匹配，超差暂停付款并留审批记录|
|库存|moveStock、stockDocs、stockLogs、cost_layers，FIFO 与移动加权，批次仓位|Stock Ledger Entry 保存数量、结余、估值、价值差、原单行，stock_ledger.py 有后续重算|先生成可重建库存分录。回溯调整需识别受影响的调拨、生产、销售和已关期间|
|BOM|产品材料行、生产订单冻结快照。4109、4118 明确限制序列号|BOM 有 exploded_items、routing、工序、损耗、副产物和半成品|增加版本、生效区间、多级展开和环检测。旧单始终引用原快照|
|物料计划|采购计划核销、销售缺货转请购和生产订单|Production Plan 关联销售需求、子装配、预留、工单和外协采购|未见等价的分时段多级净需求运算。按需求行追溯供应建议，重复运行不重复下单|
|车间|MES 工序顺序报工、生产领料、完工、在制、人工与制造费用、外协发料收货付款|Work Order 的 WIP、工序、计划实际工时成本，Job Card、Workstation；测试覆盖部分完工和超产|扩展工作日历、工位负荷、部分完工、返工和报废。每次完工须校验累计耗料和在制余额|
|质量|在抽查的服务端未见等价的通用检验规则和隔离放行闭环|Quality Inspection 控制器校验读数和提交，BOM 支持检验模板|补进料、工序、成品三类检验；待检与拒收库存排除出可用量|
|项目、人事、客户|已有项目成本、考勤、工资生成与发放、客户跟进|projects、crm 目录。所查 ERPNext 核心目录未见独立薪资模块|保留工资。项目实际成本接成本中心，商机阶段按需求增加。不要把独立 HR 应用算作 ERPNext 核心|
|集团|独立公司库，未见跨公司抵销工作底稿|合并报表有公司列、汇率折算、差额和父级汇总|先做授权汇总。内部往来、交易、存货未实现利润抵销另建底稿，不能由汇总报表推定自动抵销|

## 03　实测记录与问题定位

仅使用 GitHub 读取的 X 固定提交文件，放在独立临时目录，未修改仓库。Node v24.24.0，Linux，TZ=Asia/Shanghai，使用测试内建临时库。选取 10 个测试文件，补齐缺失的繁体词库后重跑得到 **59 个测试，58 通过，1 失败，0 跳过**。第一轮额外的词库压缩失败来自抽取时缺少静态资源，已排除。未运行整仓、浏览器、手机、部署包、真实并发或 ERPNext 的 Bench 测试。下述三项额外探针不计入 59 项。

从可信 X 副本根目录运行，脚本放在仓库以外。探针依赖原仓库 tests/helpers/open-api.mjs，仅操作临时服务，不传入真实数据库。固定样例关闭独立审核以便单用户复现，正式验收需补双人审核。测试脚本可能启动本地端口。

```bash
git rev-parse HEAD
git status --porcelain
node --version
TZ=Asia/Shanghai XERP_STATS_URL='' node --test --test-concurrency=3 tests/{audit-v2182-accounting,db-scaling,gap-accounting-portal,gap-accounting,gap-purchase-requests,gap-tax,mes-work-report-175,phase2-plan-reconcile-board,production,stockflow}.test.mjs
# 在 Bash 中运行。将路径换成实际下载位置
node "$HOME/Downloads/xERP-GL-Probe.mjs"
```

探针输出金额单位为分。退出 1 代表触发风险断言，2 表示测试流程未完成，0 仅表示这些样例满足预期。若新版本要求建科目时强制映射，原脚本可能返回 2，应补测“未映射直接拒绝”和“映射后可过账”，不应把任意报错视为通过。

|编号|输入及实测|原因与验收|
|---|---|---|
|F01|2025-12-01 期初借 1002、贷 4001 各 1,000 元，查询整个 12 月。期初 0，筹资流入 1,000|statements 通过日期区分期初，未剔除同日起账的 opening。首期期初应为 1,000，净增加 0，期末 1,000。次月不得再加一次|
|F02|同账簿新建 2501 长期借款，借银行贷借款 2,000 元。增量落入经营流入，筹资增量为 0|第 352 行按 16、权益或 20 前缀分类，其他默认经营。按交易性质和显式项目映射，普通企业取得该借款应增加筹资流入 2,000。单独核对还本、利息及复合分录|
|F03|新增 6501 自定义损益测试科目，借该科目贷银行 30 元。试算差为 0，净利润 0，资产 2,970，负债和权益 3,000，balanced=false，结账 HTTP 200，复核状态 closed|这是人为构造的未映射科目，并非推荐编码。319–324 行按角色和前缀选取，376 行起结账只核对试算等。未映射要明确列出并阻止正式关账，映射为费用后净利 −30，报表平衡再允许结账|
|T01|production.test.mjs 350–364 的 VM 在 pageProduction() 报 ui is not defined|index.html 3938 起使用 ui.prodTab、tabs。测试上下文没有提供对应依赖。检查真实浏览器后修测试夹具，保留原 BOM 入口、权限和无激活断言。仅凭 VM 结果不能断定生产页面打不开|

### 两边的测试分别能证明什么

- X 的会计测试覆盖收款冲应收、已记账来源变动、异常阻止结账、独立复核、多公司缺账簿提示。税价测试覆盖分次收货、尾差和退货。生产测试覆盖 FIFO 实耗、缺料事务回滚、重复请求、恢复后重试。db-scaling 主要测压缩和缓存失效，没有测得容量上限。
- E 的 test_journal_entry.py 包含往来类型、账户公司不一致、跨公司、外币、反向分录与重新过账。test_work_order.py 包含部分完工预留、转料不足、工序未完成、损耗和产能。test_stock_entry.py 覆盖半分调拨和重算，test_asset.py 覆盖处置退回和折旧。这些只用于提炼测试情景，未执行，也不据此宣称 E 全部通过。
- 对 X 迁移测试的优先级依次为关账与报表、余额核销、库存重算、部分完工、资产处置、跨公司权限。每项都要同时校验响应、持久化结果、流水条数、金额和重启后的结果。

## 04　数据库与架构取舍

**X 当前结构。** registry.db 管公司、账号、成员、会话，公司进程持有各自 erp.db。server.js 约 1.73 MB，index.html 约 2.62 MB。SQLite 开启 WAL，tx 使用同步 BEGIN IMMEDIATE。docs 以 (col,id) 为主键存 JSON，另有 cost_layers、audit、电商专表和项目表及表达式索引。list(col) 取出整个集合并逐条解析。glBooks、glSubjects、glPeriods、glEvents、glMappings、glVouchers 都是逻辑集合，不能当独立 SQL 表直接查询。现有 portal.js 529–542 支持 1–20 家、同账簿编码、逐家读取、返回 incomplete 与 consolidated:false，值得复用。

**E 的参照模型。** Frappe 的 DocType JSON 描述字段、链接、子表和权限，Python 控制器承担校验与提交。这是逻辑模型审查，没有连接实际数据库检查物理索引。GL Entry 以凭证、原单行、公司、科目、维度和币种记录金额。Payment Ledger Entry 单独表示核销关系。Stock Ledger Entry 记录逐笔数量和价值差。三类分录提供不同查询口径，必须按同一来源核对。X 保持现有凭证作为初期事实来源，增建可重建查询表，避免出现两个可独立编辑的总账。

|结构性风险|应先做的改造|证明方式|
|---|---|---|
|generate 每次调用 backfillSources，全量扫描事件和凭证，部分路径再扫描关联单据|正常路径按事务序号记录变化，补录只用于首次迁移、修复和离线重建。处理乱序、删除和旧版记录|同一批事件重放两次，金额和凭证数量不变。停机恢复后比较全量重建|
|report 遍历历史凭证、排序、收集明细，statements 再扫描，长查询可能占用同步线程|索引化分录、按期汇总、游标明细、独立只读导出进程|比较 1 万、10 万、100 万行的查询计划、峰值内存、写延迟与事件循环延迟|
|金额核心有整数分，其他路径仍有 REAL、round2 和 Number 累加|数量按单位精度、金额按币种最小单位、汇率定点存储。禁止从历史四舍五入单价反推原成本|小数数量、负向退款、跨币尾差、大额汇总与 FIFO 层逐分核对|
|finance 通用权限优先于细分 gl 权限，独立审核可配|先导出实际角色矩阵，拆分配置、制单、审核、记账、关账和反关账，保留管理员受控应急审计|测试普通、财务、只读、管理员四类身份，加同人制审、撤权后会话和跨公司导出|
|网关按公司串行查询，不同时间点结果可能混合|生成同报告期、同规则版本、逐公司带水位的快照，有缺失时禁止发布|模拟一家公司超时、重开、换汇率、缺账簿和成员撤权|

### 建议的模块与表契约

保留 portal、旧 API 和前端入口。逐步新增 src/domains/{ledger,treasury,assets,stock,planning,manufacturing,quality,group}、src/platform/{db,auth,audit,jobs}。旧路由只负责校验请求并调用应用服务。同一业务命令内完成权限、版本、期间、幂等、业务写入和事件写入。外部通知放在提交后的 outbox。现有同步 tx 不能直接包异步 Promise。前端先抽出报表、资产、计划三个独立页面，按需引入 TypeScript，保持离线打包。无须第一期引入微服务、Redis 或全量 Vue 重写。

以下均为建议新增模型。公司库以本库为公司边界，跨库导出必须带 company_id。所有 ID 使用稳定值，键中明确 book_id。历史联接禁止仅靠名称或单号。

|表或对象|字段、约束与用途|
|---|---|
|schema_migrations / projection_state|版本、校验值、应用时间；按投影和账簿记录最后提交序号及重建状态，禁止越过失败事件|
|posting_event / outbox|source_type、source_id、revision、event_id、sequence、payload_hash、payload。来源与版本唯一，按事件和消费者去重，保留撤销标记|
|gl_entry_projection|book_id、voucher_id、posting_revision、line_id 唯一，另存 period_id、date、subject_id、debit_minor、credit_minor、currency、aux、source_line、状态。索引 (book_id,subject_id,date,sequence) 和来源键。只投影有效过账，反记账后旧版失效，冲回按独立凭证计|
|report_rule / cash_allocation|账簿、模板版本、有效期、科目、行次、符号、现金流项目、优先级。同一基础分类不得重叠。混合凭证按行分配，分配总额须对平，内部转账剔除|
|open_item / settlement_allocation|往来、原单行、到期日、币种、原值；收付款行、被核销行、分配额、反向引用。并发更新须校验未清余额，禁止跨公司冲销|
|stock_entry_projection|物料、仓、批次、来源行、方向、数量、价值差、过账顺序、成本层引用。索引 (item,warehouse,posting_time,sequence)，同一来源动作不可重复|
|asset_schedule / asset_event|资产、账簿、期间、方案版本、期初净值、折旧、残值、处置、凭证行。每个有效期间只允许一份有效计提|
|bom_revision / bom_component / demand_supply_link|版本、生效区间、子件版本、耗量、单位、损耗、工序。需求行与计划供应行多对多，保留运行批次与输入指纹|
|operation_run / inspection / inventory_hold|工单、工序、工位、起止、合格与报废数、批号、检验模板版本、放行人。报工唯一键防重复，冻结量不可发料|
|group_snapshot / group_map / elimination_entry|集团独立库。记录批次、公司、账簿、期间、来源水位、规则、汇率、双方交易行、抵销及反向引用。子公司原账只读|

### 迁移和回退

1. 先做可恢复的整库快照，涵盖 registry.db、各公司库、附件、配置和版本。使用 SQLite 一致性备份，避免直接复制活动主文件遗漏 WAL。另机恢复并比对控制总数。
2. 在临时库执行新增表和索引迁移，逐批从旧凭证建立投影，记录断点。并行比较旧报表和新报表，区分已确认旧错误与意外差异。历史规则用原版本，无法映射的进入异常单。
3. 按公司打开新读路径开关。旧数据仍为唯一写源时可关闭开关回退。新表已独立接受业务写入后，回退需要冻结、导出差量、反向迁移并核对，禁止仅恢复旧快照覆盖新增单据。
4. 压测仍达不到约定指标，或需要多实例写入、高可用时，再做 PostgreSQL 试点。先抽仓储接口与事务边界，处理同步转异步、唯一约束、锁顺序、序列、JSON、金额精度和迁移断点。两库跑同一套契约测试。切换时单写，冻结旧库后追平差量，禁止长期双主写入。

## 05　分阶段任务单

以下为建议顺序。每个编号独立交付，拆成小范围变更。阶段通过以业务验收为准，不用代码行数或测试数量推算进度。每次新增页面必须同时交付 API、权限、错误反馈、审计、导出及回归用例。所有新增端点保留旧接口，路径在目标仓库核查后确定。

|阶段与依赖|任务编号与交付物|退出条件|
|---|---|---|
|S0 基线|B01 固定 SHA、AGENTS.md、运行环境、部署清单、角色矩阵和接口索引。B02 执行选测及全量测试并分类失败。B03 用临时库回放三笔凭证，录制前端报工、备份恢复和关账路径|已知失败具备复现命令、实际值与责任模块。重启和还原后控制总数不变|
|S1 财务正确性，依赖 S0|F01–03 同上。F04 抽取无副作用的报表计算函数，新增关账预检和规则版本。T01 修复生产页面夹具及浏览器冒烟。F05 测试通用权限与细分权限的组合|三笔样例按预期处理，试算、报表、现金与未映射全部检查。相同输入和规则版本可复算。既有测试无新增失败|
|S2 基础设施，依赖 S1|D01 抽事务和数据访问。D02 建分录投影和版本迁移。D03 幂等收件、发件、重放及失败重试。D04 查询分页、导出、备份演练、压测|故障注入后重试无重复，投影重建差异为零。新旧读路径可切换，记录 p50/p95/p99、内存及锁等待|
|S3 单公司财务，依赖 S2|A01 成本中心、分配、凭证模板。A02 往来开放项、账龄、银行调节。A03 资产计划和处置。A04 年结、损益结转、预算。A05 外币重估按需启用|连续两期及一次跨年模拟对账，期初期末衔接。每个差额都有原单、科目、责任人和处理结果|
|S4 采购、销售、库存，依赖 S2 和 A02|L01 行级履约、开票匹配与信用控制。L02 收货暂估、价差、退货。L03 成本重算和关账保护。L04 银行与业务单据对账|分次到货、跨期发票、部分退货、分仓调拨、重放和冲销后库存及往来对平|
|S5 制造，依赖 S4|M01 版本化多级 BOM、单位与损耗。M02 分期净需求、采购建议、计划工单。M03 工位日历、排程、报工及部分完工。M04 质检、返工、外协、在制分摊|逐订单对平材料、人工、制造费、委外费、完工与在制。缺料、环、重复报工、检验拒收不得产生错误出库|
|S6 集团，依赖 S3，涉及存货抵销再依赖 S4|G01 对接现有跨公司报告并固化快照。G02 统一科目、币种、期间与内部单位。G03 配对、抵销、复核、发布和重开失效|缺账簿、未映射、子公司重开或汇率缺失时阻止发布。抵销借贷平衡，可回钻至双方原单且不改子公司账|
|S7 推广与扩展，按实际需求|R01 旧系统导入与并行对账。R02 自定义审批、CRM、设备维护、经营分析、人事成本。R03 容灾和许可证材料验收|试点负责人签署差异清单，至少演练一次整库恢复和切回。逐公司启用，不一次切换全部法人|

如集团经营汇总最急，可在 S1 后先做 G01 的只读原型，明确显示未抵销、缺失公司及快照日期。法定合并另需确认控制范围、持股变动、少数股东权益、购买日差异和递延税等，不能用简化抵销样例代替。

### S1 可直接实现的接口契约

- 保持 GET /api/accounting/books/:id/statements 原字段。增量输出 ruleVersion、unmappedSubjects、ambiguousMappings、cashflowUnassigned、balanceDifferenceCents、cashDifferenceCents 和每个问题的来源凭证 ID。金额差额带符号，禁止用“其他”自动补平。
- 新增 GET /api/accounting/periods/:id/precheck。返回 periodVersion、ruleVersion、sourceWatermark、blockingIssues、warnings 和各项控制总数。只读预检不生成凭证。问题包含 code、count、sampleIds、修复提示，明细服从账簿权限。
- POST /api/accounting/periods/:id/close 在原事务内重新检查版本、水位、未记账、异常事件、试算、分类完整性、报表平衡和现金勾稽。失败按原接口风格返回 409 和机器可读原因，期间保持 open。以关账截止日和本期为准，未来草稿不得污染本期检查。反结账使对应快照和集团批次失效。
- 历史账簿兼容先提供规则预览、差异下载和人工确认入口。新建科目要求明确类别，现金流按交易性质分配，避免一科目固定一个活动分类。对历史 6501 不能猜测企业含义，应阻止发布并要求指定。已关期保留旧报告和规则快照。

### 数据验收样例

以下金额以元表示，测试中用整数分。税率和折旧政策只为构造确定输入。

|编号|输入|必须断言|
|---|---|---|
|K01|含税销售 1,130，测试税率 13%，成本 600，先收 300 定金，全部发出并核销，尾款 830|净收入 1,000，税额 130，毛利 400，核销后应收 830，尾款到账后应收和预收清零，再开票不重复确认|
|K02|含税采购 10 件共 1,130，可抵扣 130，分 4、6 件收货，退 2 件|最终库存增加 8 件、价值 800，进项净额 104，应付 904。未付款且无其他费用。退货按原单行核算|
|K03|两层 FIFO 各 5 件，单价 10 和 12，发 7 件|成本 74，余 36。独立重建移动加权场景，成本 77，余 33。冲销后恢复原数量和总价值|
|K04|设备原值 12,000，残值 600，直线 12 期，无其他变更|每期 950，末期净值 600，同期重跑不重复，折旧不动银行。测试处置后停止计提|
|K05|10 件成品每件耗 2 个半成品，每半成品耗 3 个零件。半成品可用 4，零件可用 10，到期前在途 8，无损耗和安全库存|半成品净需 16，零件毛需 48，净需 30。在途延后则净需 38，重跑不能重复下达|
|K06|原材料 600，人工 200，制造费 100，外协费 100，10 件均匀分摊且成本已全部归集，先完工 6 件|完工 600，在制 400，剩余完工后在制 0。重复完工请求不得新增库存和凭证|
|K07|同币种全资母子公司，内部赊销 1,000，成本 700，期末仍有 40% 未对外售出，忽略税费|往来双边抵销 1,000，内部销售抵销 1,000，存货未实现利润 120。任何一侧缺单都列入差异，原账不变|
|K08|选两公司同码账簿，一家无账簿，另一家已关账。之后补账簿、重开、撤权|缺失时不可发布，重开使旧快照失效，撤权后不可下载原导出。报告水位可重现|
|K09|同一业务键并发 20 次，另发一次同键不同金额，在写入中途模拟失败后重试|有效业务一次，异参冲突，失败无孤儿分录。重启和备份恢复后再次提交仍不重复|
|K10|预检通过后另一会话新增未记账凭证，同时请求关账|关账重验并拒绝，或凭证落在关账后被拒绝。禁止出现已关期新增有效未记账单据|

### 可直接粘贴给 Codex 的执行指令

```text
读取本任务书和本地适用的 AGENTS.md。当前默认 MODE=READ_ONLY，SCOPE=S0。只读分析两个上游，不改仓库，不创建分支、提交、推送、PR、Issue 或部署。仅使用仓库外的临时副本、临时库、模拟数据和本地端口。先核对工作区状态、两个 SHA 和许可证。目标版本有差异时重定位函数并列差异，不重置用户工作区。
执行第 03 节的 10 文件选测、独立探针和可运行的全量测试。先核实测试依赖及脚本副作用，禁用外发服务。记录每个命令、环境、退出码、通过失败跳过数量及错误位置。暂时不可运行的用例写清原因。核查 S0 的角色、备份、接口和真实页面，产出基线、F01–F03、T01 的最小复现和修复范围。只读模式到此结束。
仅当用户以后明确指定可写开发副本并授权实施时，才将 MODE 改为 IMPLEMENT，并按指定 SCOPE 执行。两个上游始终只读。若授权开发但没指定范围，先实施 S1。优先写失败测试，再做最小实现，最后跑选测、全量回归和真实浏览器冒烟。将三项探针拆成互不依赖的测试，增加同日普通凭证、跨月、内部转账、组合凭证、未映射和结账竞争。保留原始测试意图，不删断言、不跳过失败、不修改历史金额、不用静态页面假数据顶替后端。
后续按第 05 节依赖执行授权范围内的任务。每个任务先搜索旧路由、模型、数据迁移、导出、权限、审计、测试和页面，已有能力先补缺。按第 04 节实施可回退变更，保持兼容，禁止复制 ERPNext 源码或引入其运行时。不得连接生产库或改动上游。每阶段输出变更文件与行号、数据影响、测试证据、性能差异、未决问题和回退步骤。不得把未运行或失败项目标为完成。涉及收入确认、折旧、合并范围或税务映射而无业务口径时，保留配置并阻止未确认规则用于正式发布。
```

## 06　许可证和上线边界

已读取 [X LICENSE](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/LICENSE) 和 [E license.txt](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/license.txt)。逐文件声明、依赖、商标和第三方资源另核。

- X 采用 AGPLv3。修改后的程序支持远程交互时，应向所有远程交互用户显著提供免费获取该版本对应源码的机会。内网场景也要核查。无需由此推导出必须向全球公开 GitHub 仓库。对应源码与构建、安装脚本应匹配所运行版本，不包含真实账套、生产密钥或客户资料。
- E 采用 GPLv3。单纯参考业务概念后独立实现，与复制或翻译受保护代码不同。分发覆盖作品时须按适用条款保留声明、提供对应源码等。两份协议第 13 条允许符合条件的组合作品，各部分保留适用许可，网络交互义务影响组合整体。改写语言不会自动消除已有许可约束。
- 推荐维护来源清单、版本化源码包、修改说明、依赖许可证和可复现构建。若计划闭源交付或向不同法人提供服务，先确认权利范围和替代授权。只获得 X 授权不能覆盖其他权利人的代码。
- 参阅 [GNU AGPLv3](https://www.gnu.org/licenses/agpl-3.0.en.html)、[GNU GPLv3](https://www.gnu.org/licenses/gpl-3.0.en.html)、[财政部《企业会计准则第31号——现金流量表》](https://kjs.mof.gov.cn/zt/kjzzss/kuaijizhunzeshishi/200806/t20080618_46250.htm)。业务适用制度和科目编码以实际企业确认版本为准。

## 07　固定版本源码索引

### x.erp

- [src/server.js#L85-L228](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/src/server.js#L85-L228)
- [src/server.js#L4016-L4358](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/src/server.js#L4016-L4358)
- [src/server.js#L18442-L18699](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/src/server.js#L18442-L18699)
- [src/server.js#L20566-L20675](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/src/server.js#L20566-L20675)
- [src/server.js#L26243-L26299](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/src/server.js#L26243-L26299)
- [src/portal.js#L529-L543](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/src/portal.js#L529-L543)
- [src/accounting.js#L185-L307](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/src/accounting.js#L185-L307)
- [src/accounting.js#L308-L394](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/src/accounting.js#L308-L394)
- [src/index.html#L3938](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/src/index.html#L3938)
- [tests/production.test.mjs#L350-L369](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/tests/production.test.mjs#L350-L369)
- [tests/gap-accounting.test.mjs](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/tests/gap-accounting.test.mjs)
- [tests/audit-v2182-accounting.test.mjs](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/tests/audit-v2182-accounting.test.mjs)
- [tests/gap-accounting-portal.test.mjs](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/tests/gap-accounting-portal.test.mjs)

### ERPNext

- [accounts/general_ledger.py](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/accounts/general_ledger.py)
- [accounts/doctype/gl_entry/gl_entry.json](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/accounts/doctype/gl_entry/gl_entry.json)
- [accounts/doctype/payment_ledger_entry/payment_ledger_entry.json](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/accounts/doctype/payment_ledger_entry/payment_ledger_entry.json)
- [accounts/doctype/payment_reconciliation/payment_reconciliation.py#L588](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/accounts/doctype/payment_reconciliation/payment_reconciliation.py#L588)
- [accounts/doctype/period_closing_voucher/period_closing_voucher.py#L297](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/accounts/doctype/period_closing_voucher/period_closing_voucher.py#L297)
- [accounts/doctype/sales_invoice/sales_invoice.py#L1261](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/accounts/doctype/sales_invoice/sales_invoice.py#L1261)
- [accounts/doctype/purchase_invoice/purchase_invoice.py#L889](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/accounts/doctype/purchase_invoice/purchase_invoice.py#L889)
- [accounts/report/consolidated_financial_statement/consolidated_financial_statement.py](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/accounts/report/consolidated_financial_statement/consolidated_financial_statement.py)
- [stock/stock_ledger.py#L451](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/stock/stock_ledger.py#L451)
- [stock/doctype/stock_ledger_entry/stock_ledger_entry.json](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/stock/doctype/stock_ledger_entry/stock_ledger_entry.json)
- [stock/doctype/quality_inspection/quality_inspection.py#L269](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/stock/doctype/quality_inspection/quality_inspection.py#L269)
- [assets/doctype/asset/asset.json](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/assets/doctype/asset/asset.json)
- [manufacturing/doctype/bom/bom.json](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/manufacturing/doctype/bom/bom.json)
- [manufacturing/doctype/work_order/work_order.json](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/manufacturing/doctype/work_order/work_order.json)
- [manufacturing/doctype/production_plan/production_plan.py](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/manufacturing/doctype/production_plan/production_plan.py)
- [accounts/doctype/journal_entry/test_journal_entry.py](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/accounts/doctype/journal_entry/test_journal_entry.py)
- [manufacturing/doctype/work_order/test_work_order.py](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/manufacturing/doctype/work_order/test_work_order.py)
- [stock/doctype/stock_entry/test_stock_entry.py#L840](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/stock/doctype/stock_entry/test_stock_entry.py#L840)
- [assets/doctype/asset/test_asset.py#L1481](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/erpnext/assets/doctype/asset/test_asset.py#L1481)
