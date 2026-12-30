# 备份与回退

- 单公司管理员 GET /api/backup 与 POST /api/restore 使用逻辑数据。GET /api/backup/archive 与 POST /api/restore/archive 是另一条整库路径。恢复仅在隔离目录操作。切勿向使用中的公司库上传测试归档。
- 多公司演练应另存 registry.db、各公司库、附件、配置及对应代码版本。停止写入或使用一致性备份，先在新目录验证归档可读、数据库完整、各账套可登录，再核对凭证、库存、资金、权限和备份时间后的差量。
- 仅读取方式回退时关闭 XERP_GL_PROJECTION 再重启，持久触发器仍在。物理撤销详见 [PROJECTION](PROJECTION.md)。新业务已写入时先冻结、导出和核对差量，旧备份不得直接覆盖新单。
- 隔离复现命令为 `node --test tests/enterprise-recovery.test.mjs tests/enterprise-projection.test.mjs`。确认重启后数据一致，避免将单公司恢复扩大解释为全集团容灾切回。
