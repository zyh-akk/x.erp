# 进程、模块和事务边界

以 2cc9ac0 为基准。浏览器由 src/index.html 提供操作入口。多公司请求在 src/portal.js 校验成员与会话，转发到各自绑定环回地址的 src/server.js 实例。子进程独立管理公司库。单公司模式可直接启动 server.js。

- src/ledger-store.js 持有单连接的预编译读取语句和同步 BEGIN IMMEDIATE。拒绝异步事务和 Promise 结果。提交失败会回滚。
- src/accounting.js 注册账簿、期间、凭证和报告，并装配 cost-centers、open-items。src/ledger-projection.js 用持久触发器维护查询行与本地队列。详见 [数据库](DATABASE.md)。
- src/gap-features.js 处理请购及幂等请求。src/server.js 中的 moveStock、委外、工单和财务仍共享业务钩子。将写操作拆到独立模块时须保留这些钩子及各平台打包清单。
- 现有跨公司查询不能保证所有公司取自同一时点。集团发布待引入逐公司来源水位、权限重验和快照失效。PostgreSQL 独立验证不得改变当前 SQLite 写入路径。
