# 权限与隔离检查

2cc9ac0 的 accounting.js 先判断 finance，再按 gl 动作授权。管理员另有受限入口。不能从按钮可见性推断服务端授权。

|操作|所需权限或限制|负例|
|---|---|---|
|查看报表、预检、账龄|finance 或 gl.view|只给 gl.close 不应读取账表快照|
|中心、制单、模板|finance 或 gl.edit；模板同时要求查看权或管理员|外账簿引用、停用中心、旧版本|
|审核、记账|finance 或 gl.audit、gl.post 对应动作|启用独立审核后制审同人|
|核销及撤销|finance 或 gl.post|只读、跨往来、超额、迟到写入|
|关账、反关账|finance 或 gl.close，反关账仅管理员|关闭后新写、跳过后续已关期、重试泄露字段|
|银行勾对、投影导出|finance|gl.view 单独授权不能执行|
|备份恢复、重建投影|管理员|普通会话、跨公司、过期授权|

执行 enterprise-close、enterprise-centers、enterprise-open-items、enterprise-projection、gap-accounting-portal。另验撤权后原会话、历史下载链接和跨公司并发。通用安全选项见 [部署设置](../SECURITY_HARDENING.md)。
