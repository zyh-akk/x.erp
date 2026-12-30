# 需求追踪表

行号引用同目录原任务书。待验项中的路径仅为候选落点，须以实测更新。每项同时受第 04、05、06 节数据、权限、回退、交付和许可约束。

|编号|原文行|验收要求|实现或落点|测试或证据|状态|
|---|---|---|---|---|---|
|业务1|20|组织和权限 · 保留隔离。增加集团只读授权、公司树有效期和报表批次。普通公司用户不得看到兄弟公司|待定位|待建|待验|
|业务2|21|科目和辅助核算 · 补有版本的科目属性与成本中心树。部门文本迁移成主数据 ID，保留历史名称|src/cost-centers.js|tests/enterprise-centers.test.mjs|映射预览与新行快照通过，历史迁移待确认|
|业务3|22|凭证 · 保留原流程。企业模式禁直接改已过账事实，纠错追加反向分录和关联原因|待定位|待建|待验|
|业务4|23|自动制证 · 明确发货、签收、开票、收款谁确认收入。按业务行跟踪，防止发货与开票重复计收入|待定位|待建|待验|
|业务5|24|税价 · 保留金额核心，明确折扣、运费、退货和尾差顺序。税额计算、发票登记、税局接口分别验收|待定位|待建|待验|
|业务6|25|报表 · 改造分类与行次映射，支持来源下钻、上期数、累计数、版本锁定和未分类告警|src/accounting.js、src/index.html|tests/enterprise-close.test.mjs|部分，上期与累计仍待验|
|业务7|26|结账 · 独立设计期间锁和损益结转。避免结转凭证把经营利润冲成零|待定位|待建|待验|
|业务8|27|收付核销 · 增加开放项及分配流水。核销后可逆、按截止日重算账龄，与总账逐客户对平|src/open-items.js|enterprise-open-items.test.mjs|部分|
|业务9|28|银行 · 加渠道唯一流水、拆分匹配、手续费和余额调节表。重复导入不增加余额|src/server.js、src/index.html|enterprise-trade.test.mjs|余额调节 API 通过，确认手续费和跨批次拆配通过，见增量验收|
|业务10|29|固定资产 · 补按资产逐期计划、变动、处置损益、减值和追溯。折旧起算政策由财务确定|待定位|待建|待验|
|业务11|30|外币 · 先冻结历史汇率，补汇兑损益和重估。未支持币种必须提示并阻断自动过账|待定位|待建|待验|
|业务12|31|预算 · 补年度、期间、成本中心、科目控制。申请占用、订单承接、入账释放不能重复扣减|待定位|待建|待验|
|业务13|32|销售 · 保留履约。补订单行到出库、发票、回款的余量表及信用超限审批|待定位|待建|待验|
|业务14|33|采购 · 补订单、收货、发票三单匹配，超差暂停付款并留审批记录|待定位|待建|待验|
|业务15|34|库存 · 先生成可重建库存分录。回溯调整需识别受影响的调拨、生产、销售和已关期间|待定位|待建|待验|
|业务16|35|BOM · 增加版本、生效区间、多级展开和环检测。旧单始终引用原快照|待定位|待建|待验|
|业务17|36|物料计划 · 未见等价的分时段多级净需求运算。按需求行追溯供应建议，重复运行不重复下单|待定位|待建|待验|
|业务18|37|车间 · 扩展工作日历、工位负荷、部分完工、返工和报废。每次完工须校验累计耗料和在制余额|待定位|待建|待验|
|业务19|38|质量 · 补进料、工序、成品三类检验；待检与拒收库存排除出可用量|待定位|待建|待验|
|业务20|39|项目、人事、客户 · 保留工资。项目实际成本接成本中心，商机阶段按需求增加。不要把独立 HR 应用算作 ERPNext 核心|待定位|待建|待验|
|业务21|40|集团 · 先做授权汇总。内部往来、交易、存货未实现利润抵销另建底稿，不能由汇总报表推定自动抵销|待定位|待建|待验|
|约束74|74|**X 当前结构。** registry.db 管公司、账号、成员、会话，公司进程持有各自 erp.db。server.js 约 1.73 MB，index.html 约 2.62 MB。SQLite 开启 WAL，tx 使用同步 BEGIN IMMEDIATE。docs 以 (col,id) 为主键存 JSON，另有 cost_layers、audit、电商专表和项目表及表达式索引。list(col) 取出整个集合并逐条解析。glBooks、glSubjects、glPeriods、glEvents、glMappings、glVouchers 都是逻辑集合，不能当独立 SQL 表直接查询。现有 portal.js 529–542 支持 1–20 家、同账簿编码、逐家读取、返回 incomplete 与 consolidated:false，值得复用。|待定位|待建|待验|
|约束76|76|**E 的参照模型。** Frappe 的 DocType JSON 描述字段、链接、子表和权限，Python 控制器承担校验与提交。这是逻辑模型审查，没有连接实际数据库检查物理索引。GL Entry 以凭证、原单行、公司、科目、维度和币种记录金额。Payment Ledger Entry 单独表示核销关系。Stock Ledger Entry 记录逐笔数量和价值差。三类分录提供不同查询口径，必须按同一来源核对。X 保持现有凭证作为初期事实来源，增建可重建查询表，避免出现两个可独立编辑的总账。|待定位|待建|待验|
|约束78|78|结构性风险 / 应先做的改造 / 证明方式|待定位|待建|待验|
|约束79|79|--- / --- / ---|待定位|待建|待验|
|约束80|80|generate 每次调用 backfillSources，全量扫描事件和凭证，部分路径再扫描关联单据 / 正常路径按事务序号记录变化，补录只用于首次迁移、修复和离线重建。处理乱序、删除和旧版记录 / 同一批事件重放两次，金额和凭证数量不变。停机恢复后比较全量重建|待定位|待建|待验|
|约束81|81|report 遍历历史凭证、排序、收集明细，statements 再扫描，长查询可能占用同步线程 / 索引化分录、按期汇总、游标明细、独立只读导出进程 / 比较 1 万、10 万、100 万行的查询计划、峰值内存、写延迟与事件循环延迟|待定位|待建|待验|
|约束82|82|金额核心有整数分，其他路径仍有 REAL、round2 和 Number 累加 / 数量按单位精度、金额按币种最小单位、汇率定点存储。禁止从历史四舍五入单价反推原成本 / 小数数量、负向退款、跨币尾差、大额汇总与 FIFO 层逐分核对|待定位|待建|待验|
|约束83|83|finance 通用权限优先于细分 gl 权限，独立审核可配 / 先导出实际角色矩阵，拆分配置、制单、审核、记账、关账和反关账，保留管理员受控应急审计 / 测试普通、财务、只读、管理员四类身份，加同人制审、撤权后会话和跨公司导出|待定位|待建|待验|
|约束84|84|网关按公司串行查询，不同时间点结果可能混合 / 生成同报告期、同规则版本、逐公司带水位的快照，有缺失时禁止发布 / 模拟一家公司超时、重开、换汇率、缺账簿和成员撤权|待定位|待建|待验|
|约束88|88|保留 portal、旧 API 和前端入口。逐步新增 src/domains/{ledger,treasury,assets,stock,planning,manufacturing,quality,group}、src/platform/{db,auth,audit,jobs}。旧路由只负责校验请求并调用应用服务。同一业务命令内完成权限、版本、期间、幂等、业务写入和事件写入。外部通知放在提交后的 outbox。现有同步 tx 不能直接包异步 Promise。前端先抽出报表、资产、计划三个独立页面，按需引入 TypeScript，保持离线打包。无须第一期引入微服务、Redis 或全量 Vue 重写。|待定位|待建|待验|
|约束94|94|schema_migrations / projection_state / 版本、校验值、应用时间；按投影和账簿记录最后提交序号及重建状态，禁止越过失败事件|待定位|待建|待验|
|约束95|95|posting_event / outbox / source_type、source_id、revision、event_id、sequence、payload_hash、payload。来源与版本唯一，按事件和消费者去重，保留撤销标记|待定位|待建|待验|
|约束96|96|gl_entry_projection / book_id、voucher_id、posting_revision、line_id 唯一，另存 period_id、date、subject_id、debit_minor、credit_minor、currency、aux、source_line、状态。索引 (book_id,subject_id,date,sequence) 和来源键。只投影有效过账，反记账后旧版失效，冲回按独立凭证计|待定位|待建|待验|
|约束97|97|report_rule / cash_allocation / 账簿、模板版本、有效期、科目、行次、符号、现金流项目、优先级。同一基础分类不得重叠。混合凭证按行分配，分配总额须对平，内部转账剔除|待定位|待建|待验|
|约束98|98|open_item / settlement_allocation / 往来、原单行、到期日、币种、原值；收付款行、被核销行、分配额、反向引用。并发更新须校验未清余额，禁止跨公司冲销|src/open-items.js|enterprise-open-items.test.mjs|部分|
|约束99|99|stock_entry_projection / 物料、仓、批次、来源行、方向、数量、价值差、过账顺序、成本层引用。索引 (item,warehouse,posting_time,sequence)，同一来源动作不可重复|待定位|待建|待验|
|约束100|100|asset_schedule / asset_event / 资产、账簿、期间、方案版本、期初净值、折旧、残值、处置、凭证行。每个有效期间只允许一份有效计提|待定位|待建|待验|
|约束101|101|bom_revision / bom_component / demand_supply_link / 版本、生效区间、子件版本、耗量、单位、损耗、工序。需求行与计划供应行多对多，保留运行批次与输入指纹|待定位|待建|待验|
|约束102|102|operation_run / inspection / inventory_hold / 工单、工序、工位、起止、合格与报废数、批号、检验模板版本、放行人。报工唯一键防重复，冻结量不可发料|待定位|待建|待验|
|约束103|103|group_snapshot / group_map / elimination_entry / 集团独立库。记录批次、公司、账簿、期间、来源水位、规则、汇率、双方交易行、抵销及反向引用。子公司原账只读|待定位|待建|待验|
|约束107|107|1. 先做可恢复的整库快照，涵盖 registry.db、各公司库、附件、配置和版本。使用 SQLite 一致性备份，避免直接复制活动主文件遗漏 WAL。另机恢复并比对控制总数。|待定位|待建|待验|
|约束108|108|2. 在临时库执行新增表和索引迁移，逐批从旧凭证建立投影，记录断点。并行比较旧报表和新报表，区分已确认旧错误与意外差异。历史规则用原版本，无法映射的进入异常单。|待定位|待建|待验|
|约束109|109|3. 按公司打开新读路径开关。旧数据仍为唯一写源时可关闭开关回退。新表已独立接受业务写入后，回退需要冻结、导出差量、反向迁移并核对，禁止仅恢复旧快照覆盖新增单据。|待定位|待建|待验|
|约束110|110|4. 压测仍达不到约定指标，或需要多实例写入、高可用时，再做 PostgreSQL 试点。先抽仓储接口与事务边界，处理同步转异步、唯一约束、锁顺序、序列、JSON、金额精度和迁移断点。两库跑同一套契约测试。切换时单写，冻结旧库后追平差量，禁止长期双主写入。|待定位|待建|待验|
|约束114|114|以下为建议顺序。每个编号独立交付，拆成小范围变更。阶段通过以业务验收为准，不用代码行数或测试数量推算进度。每次新增页面必须同时交付 API、权限、错误反馈、审计、导出及回归用例。所有新增端点保留旧接口，路径在目标仓库核查后确定。|待定位|待建|待验|
|约束127|127|如集团经营汇总最急，可在 S1 后先做 G01 的只读原型，明确显示未抵销、缺失公司及快照日期。法定合并另需确认控制范围、持股变动、少数股东权益、购买日差异和递延税等，不能用简化抵销样例代替。|待定位|待建|待验|
|约束131|131|- 保持 GET /api/accounting/books/:id/statements 原字段。增量输出 ruleVersion、unmappedSubjects、ambiguousMappings、cashflowUnassigned、balanceDifferenceCents、cashDifferenceCents 和每个问题的来源凭证 ID。金额差额带符号，禁止用“其他”自动补平。|src/accounting.js、src/index.html|tests/enterprise-close.test.mjs|账表样例通过|
|约束132|132|- 新增 GET /api/accounting/periods/:id/precheck。返回 periodVersion、ruleVersion、sourceWatermark、blockingIssues、warnings 和各项控制总数。只读预检不生成凭证。问题包含 code、count、sampleIds、修复提示，明细服从账簿权限。|src/accounting.js、src/index.html|tests/enterprise-close.test.mjs|接口通过|
|约束133|133|- POST /api/accounting/periods/:id/close 在原事务内重新检查版本、水位、未记账、异常事件、试算、分类完整性、报表平衡和现金勾稽。失败按原接口风格返回 409 和机器可读原因，期间保持 open。以关账截止日和本期为准，未来草稿不得污染本期检查。反结账使对应快照和集团批次失效。|src/accounting.js、src/index.html|tests/enterprise-close.test.mjs|本公司已测，集团待验|
|约束134|134|- 历史账簿兼容先提供规则预览、差异下载和人工确认入口。新建科目要求明确类别，现金流按交易性质分配，避免一科目固定一个活动分类。对历史 6501 不能猜测企业含义，应阻止发布并要求指定。已关期保留旧报告和规则快照。|src/accounting.js、src/index.html|tests/enterprise-close.test.mjs|历史分类 API 已测，旧版新建接口兼容未分类输入，UI 待验|
|约束164|164|已读取 [X LICENSE](https://github.com/Zyc009234/x.erp/blob/0fbe322ccd847f648d7ec7da2f903c39e23e83bb/LICENSE) 和 [E license.txt](https://github.com/frappe/erpnext/blob/a977ceec41084537d2151acb4f57fc2eeecc9abd/license.txt)。逐文件声明、依赖、商标和第三方资源另核。|待定位|待建|待验|
|约束166|166|- X 采用 AGPLv3。修改后的程序支持远程交互时，应向所有远程交互用户显著提供免费获取该版本对应源码的机会。内网场景也要核查。无需由此推导出必须向全球公开 GitHub 仓库。对应源码与构建、安装脚本应匹配所运行版本，不包含真实账套、生产密钥或客户资料。|待定位|待建|待验|
|约束167|167|- E 采用 GPLv3。单纯参考业务概念后独立实现，与复制或翻译受保护代码不同。分发覆盖作品时须按适用条款保留声明、提供对应源码等。两份协议第 13 条允许符合条件的组合作品，各部分保留适用许可，网络交互义务影响组合整体。改写语言不会自动消除已有许可约束。|待定位|待建|待验|
|约束168|168|- 推荐维护来源清单、版本化源码包、修改说明、依赖许可证和可复现构建。若计划闭源交付或向不同法人提供服务，先确认权利范围和替代授权。只获得 X 授权不能覆盖其他权利人的代码。|待定位|待建|待验|
|约束169|169|- 参阅 [GNU AGPLv3](https://www.gnu.org/licenses/agpl-3.0.en.html)、[GNU GPLv3](https://www.gnu.org/licenses/gpl-3.0.en.html)、[财政部《企业会计准则第31号——现金流量表》](https://kjs.mof.gov.cn/zt/kjzzss/kuaijizhunzeshishi/200806/t20080618_46250.htm)。业务适用制度和科目编码以实际企业确认版本为准。|待定位|待建|待验|
|S0|118|已知失败具备复现命令、实际值与责任模块。重启和还原后控制总数不变|待定位|待建|待验|
|B01|118|固定 SHA、AGENTS.md、运行环境、部署清单、角色矩阵和接口索引|docs/enterprise/BASELINE.md|ACCEPTANCE.md|已记录|
|B02|118|执行选测及全量测试并分类失败|docs/enterprise/BASELINE.md|ACCEPTANCE.md|已记录|
|B03|118|用临时库回放三笔凭证，录制前端报工、备份恢复和关账路径|docs/enterprise/BASELINE.md|ACCEPTANCE.md|部分|
|S1|119|三笔样例按预期处理，试算、报表、现金与未映射全部检查。相同输入和规则版本可复算。既有测试无新增失败|待定位|待建|待验|
|F01|119|期初现金|src/accounting.js · calculate / precheck|tests/enterprise-close.test.mjs|接口用例通过|
|F02|119|长期借款|src/accounting.js · calculate / precheck|tests/enterprise-close.test.mjs|接口用例通过|
|F03|119|未映射阻断|src/accounting.js · calculate / precheck|tests/enterprise-close.test.mjs|接口用例通过|
|F04|119|抽取无副作用的报表计算函数，新增关账预检和规则版本|src/accounting.js · calculate / precheck|tests/enterprise-close.test.mjs|接口用例通过|
|T01|119|修复生产页面夹具及浏览器冒烟|src/index.html|tests/production.test.mjs + tools/enterprise-smoke.py|VM、浏览器确认框已通过，完整路径见验收记录|
|F05|119|测试通用权限与细分权限的组合|src/accounting.js · calculate / precheck|tests/enterprise-close.test.mjs|接口用例通过|
|S2|120|故障注入后重试无重复，投影重建差异为零。新旧读路径可切换，记录 p50/p95/p99、内存及锁等待|待定位|待建|待验|
|D01|120|抽事务和数据访问|src/ledger-store.js、src/server.js|tests/enterprise-store.test.mjs|同步事务与读操作通过，业务写钩子保留在原模块|
|D02|120|建分录投影和版本迁移|src/ledger-projection.js|tests/enterprise-projection.test.mjs|断点专项通过，见 enterprise-durability.test.mjs|
|D03|120|幂等收件、发件、重放及失败重试|src/ledger-projection.js|tests/enterprise-durability.test.mjs|本地总账部分通过|
|D04|120|查询分页、导出、备份演练、压测|src/ledger-projection.js|tools/ledger-benchmark.mjs|已测 100 万行游标，单次导出见 enterprise-projection.test.mjs，异步待验|
|S3|121|连续两期及一次跨年模拟对账，期初期末衔接。每个差额都有原单、科目、责任人和处理结果|待定位|待建|待验|
|A01|121|成本中心、分配、凭证模板|src/cost-centers.js、src/index.html|tests/enterprise-centers.test.mjs|接口通过，UI 专项待验|
|A02|121|往来开放项、账龄、银行调节|src/open-items.js、src/index.html|enterprise-open-items.test.mjs|手工核销和银行调节 API 通过，详见验收记录|
|A03|121|资产计划和处置|src/server.js|tests/enterprise-cases.test.mjs|直线折旧部分通过，处置凭证待验|
|A04|121|年结、损益结转、预算|待定位|待建|待验|
|A05|121|外币重估按需启用|待定位|待建|待验|
|S4|122|分次到货、跨期发票、部分退货、分仓调拨、重放和冲销后库存及往来对平|待定位|待建|待验|
|L01|122|行级履约、开票匹配与信用控制|待定位|待建|待验|
|L02|122|收货暂估、价差、退货|待定位|待建|待验|
|L03|122|成本重算和关账保护|待定位|待建|待验|
|L04|122|银行与业务单据对账|待定位|待建|待验|
|S5|123|逐订单对平材料、人工、制造费、委外费、完工与在制。缺料、环、重复报工、检验拒收不得产生错误出库|待定位|待建|待验|
|M01|123|版本化多级 BOM、单位与损耗|待定位|待建|待验|
|M02|123|分期净需求、采购建议、计划工单|待定位|待建|待验|
|M03|123|工位日历、排程、报工及部分完工|待定位|待建|待验|
|M04|123|质检、返工、外协、在制分摊|待定位|待建|待验|
|S6|124|缺账簿、未映射、子公司重开或汇率缺失时阻止发布。抵销借贷平衡，可回钻至双方原单且不改子公司账|待定位|待建|待验|
|G01|124|对接现有跨公司报告并固化快照|待定位|待建|待验|
|G02|124|统一科目、币种、期间与内部单位|待定位|待建|待验|
|G03|124|配对、抵销、复核、发布和重开失效|待定位|待建|待验|
|S7|125|试点负责人签署差异清单，至少演练一次整库恢复和切回。逐公司启用，不一次切换全部法人|待定位|待建|待验|
|R01|125|旧系统导入与并行对账|待定位|待建|待验|
|R02|125|自定义审批、CRM、设备维护、经营分析、人事成本|待定位|待建|待验|
|R03|125|容灾和许可证材料验收|待定位|待建|待验|
|K01|142|含税销售 1,130，测试税率 13%，成本 600，先收 300 定金，全部发出并核销，尾款 830 → 净收入 1,000，税额 130，毛利 400，核销后应收 830，尾款到账后应收和预收清零，再开票不重复确认|src/server.js、src/accounting.js|tests/enterprise-cases.test.mjs|临时账套 API 通过|
|K02|143|含税采购 10 件共 1,130，可抵扣 130，分 4、6 件收货，退 2 件 → 最终库存增加 8 件、价值 800，进项净额 104，应付 904。未付款且无其他费用。退货按原单行核算|src/server.js、src/accounting.js|tests/enterprise-cases.test.mjs|临时账套 API 通过|
|K03|144|两层 FIFO 各 5 件，单价 10 和 12，发 7 件 → 成本 74，余 36。独立重建移动加权场景，成本 77，余 33。冲销后恢复原数量和总价值|src/server.js|tests/enterprise-cases.test.mjs|临时账套 API 通过|
|K04|145|设备原值 12,000，残值 600，直线 12 期，无其他变更 → 每期 950，末期净值 600，同期重跑不重复，折旧不动银行。测试处置后停止计提|src/server.js|tests/enterprise-cases.test.mjs|临时账套 API 通过|
|K05|146|10 件成品每件耗 2 个半成品，每半成品耗 3 个零件。半成品可用 4，零件可用 10，到期前在途 8，无损耗和安全库存 → 半成品净需 16，零件毛需 48，净需 30。在途延后则净需 38，重跑不能重复下达|待定位|待建|待验|
|K06|147|原材料 600，人工 200，制造费 100，外协费 100，10 件均匀分摊且成本已全部归集，先完工 6 件 → 完工 600，在制 400，剩余完工后在制 0。重复完工请求不得新增库存和凭证|待定位|待建|待验|
|K07|148|同币种全资母子公司，内部赊销 1,000，成本 700，期末仍有 40% 未对外售出，忽略税费 → 往来双边抵销 1,000，内部销售抵销 1,000，存货未实现利润 120。任何一侧缺单都列入差异，原账不变|待定位|待建|待验|
|K08|149|选两公司同码账簿，一家无账簿，另一家已关账。之后补账簿、重开、撤权 → 缺失时不可发布，重开使旧快照失效，撤权后不可下载原导出。报告水位可重现|待定位|待建|待验|
|K09|150|同一业务键并发 20 次，另发一次同键不同金额，在写入中途模拟失败后重试 → 有效业务一次，异参冲突，失败无孤儿分录。重启和备份恢复后再次提交仍不重复|src/ledger-projection.js、src/gap-features.js|tests/enterprise-projection.test.mjs|凭证用例通过|
|K10|151|预检通过后另一会话新增未记账凭证，同时请求关账 → 关账重验并拒绝，或凭证落在关账后被拒绝。禁止出现已关期新增有效未记账单据|src/accounting.js · calculate / precheck|tests/enterprise-close.test.mjs|接口用例通过|

## 第十六节追加场景

[原文第十六节](xERP-Original-21-Section-20261230.md) 已完整存档，具体输入、预期及数据库检查见 [TEST_MATRIX](TEST_MATRIX.md)。已有子用例不能替代整场景验收。

|编号|来源|场景|实现入口|已知子测试|状态|
|---|---|---|---|---|---|
|K11|聊天|采购到付款|server.js、accounting.js|enterprise-trade.test.mjs|分批采购付款通过，细则未齐|
|K12|聊天|销售到收款|server.js、accounting.js|enterprise-trade.test.mjs|分批销售收款通过，细则未齐|
|K13|聊天|制造闭环|server.js|production.test.mjs|待联验|
|K14|聊天|委外加工|server.js|待补|待验|
|K15|聊天|固定资产|server.js|enterprise-cases K04|处置待验|
|K16|聊天|跨公司|portal.js|K07、K08 待补|待验|
|K17|聊天|月结年结|accounting.js|enterprise-close|跨年待验|
|K18|聊天|异常恢复|ledger-projection.js|enterprise-recovery-process|PASSED 合成账套，见 RECOVERY|
|K19|聊天|历史迁移|server.js|enterprise-recovery-process|PASSED 旧版往返，见 RECOVERY|
|K20|聊天|多用户并发|gap-features.js|enterprise-concurrency.test.mjs|PASSED 两库四用户，见 CONCURRENCY|

CI-429-01 | S0/B02 | tests/open-api-foundation.test.mjs | 夹具停服写入与清理 | 故障注入通过，远端全量见 ACCEPTANCE.md
