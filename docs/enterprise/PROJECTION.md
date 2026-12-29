# 单公司分录投影试运行

每个公司进程独立管理自身 erp.db。数据仍从 docs 记账，本表只提供派生行。默认不开新接口。在临时副本设置 XERP_GL_PROJECTION=1 启动后，首次迁移用一个 BEGIN IMMEDIATE 事务从已记账凭证建表，双向 EXCEPT 校验，写入 erp_schema_migrations。后续由 SQLite 持久触发器与源凭证一起提交。反记账删除派生行，冲回按独立反向凭证入表。禁止直接对投影表改账。

- GET /api/accounting/books/:id/entries 支持 from、to、subjectCode、offset 和 limit（1 至 500）。沿用总账查看权限，返回整数分与原分录。分页用于在线浏览，多页导出需冻结读快照。
- GET /api/accounting/books/:id/projection/check 限管理员，返回 missing、unexpected 和 ok。
- POST /api/accounting/books/:id/projection/rebuild 限管理员，带独立 idempotencyKey。仅重建所选账簿，校验不通过回滚。
- 关闭环境开关并重启回到既有查询，持久触发器仍继续维护派生行。物理撤销需先停写、做一致性备份并验证可恢复，移除 gl_project_insert、gl_project_update、gl_project_delete 触发器、gl_entry_source 视图、gl_entry_projection 表和对应版本记录。不要删除 docs 或用旧快照覆盖新增业务。

当前仅适合测试副本。首次回填会占用写锁，未完成断点迁移、大库锁等待评估或分批重放。正式启用前需完成迁移演练与验收。
