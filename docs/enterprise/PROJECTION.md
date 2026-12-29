# 单公司分录投影试运行

每个公司进程独立管理自身 erp.db。数据仍从 docs 记账，本表只提供派生行。默认不开新接口。在临时副本设置 XERP_GL_PROJECTION=1 启动后，首次迁移每 250 张凭证用一个 BEGIN IMMEDIATE 事务，按 last_id 断点继续，从已记账凭证建表，双向 EXCEPT 校验，写入 erp_schema_migrations。后续由 SQLite 持久触发器与源凭证一起提交。反记账删除派生行，冲回按独立反向凭证入表。禁止直接对投影表改账。

- GET /api/accounting/books/:id/entries 支持 from、to、subjectCode、offset 和 limit（1 至 500）。沿用总账查看权限，返回整数分与原分录。分页用于在线浏览，多页导出需冻结读快照。
- GET /api/accounting/books/:id/projection/check 限管理员，返回 missing、unexpected 和 ok。
- POST /api/accounting/books/:id/projection/rebuild 限管理员，带独立 idempotencyKey。仅重建所选账簿，校验不通过回滚。
- 关闭环境开关并重启回到既有查询，持久触发器仍继续维护派生行。物理撤销需先停写、做一致性备份并验证可恢复，移除 gl_project_insert、gl_project_update、gl_project_delete 触发器、gl_entry_source 视图、gl_entry_projection 表和对应版本记录。不要删除 docs 或用旧快照覆盖新增业务。

同一开关启用本地总账事件队列。erp_enqueue 和 erp_clear_event 维护 erp_outbox，消费者按顺序更新 erp_source_head 和 erp_consumed。失败退避，阻塞后续事件。管理员 GET /api/accounting/queue 查看队列，POST /api/accounting/queue/replay 带 eventId、idempotencyKey 重放。无跨服务投递。停用时同样保留持久触发器，物理撤销前需备份并处理未消费记录，再移除上述两个触发器、三张派生表和 erp_backfill。仅限测试副本，尚需大库验证。

## 财务导出

GET /api/accounting/books/:id/entries/export 需 finance 权限，gl.view 只允许分页查看。按 from、to、subjectCode 过滤，不接受 limit 和 offset。单次 SQLite 查询按日期、凭证、行序读取同一快照。返回 CSV 字符串、数据行数、SHA-256 及字符串格式的借贷分合计。字段采用双引号转义，公式前缀加单引号，导出行为写审计。超过 10000 行或数据行超过 8 MiB 返回 413，禁止静默截取。分段下载之间没有统一快照保证，大库异步导出及撤权受控的历史下载另行验收。

## 大库翻页

首屏沿用 entries 的 from、to、subjectCode、limit 参数。后续请求固定筛选条件，使用 URL 编码的 nextCursor 作为 cursor，不传 offset。nextCursor 为空即结束。按日期、凭证 ID、行号复合索引定位。翻页间发生写入仍可能改变数据，不用于跨页冻结导出。node tools/ledger-benchmark.mjs --large 在独立临时库生成 50 万张双行凭证，每 100 行遍历并校验页首、借贷合计。
