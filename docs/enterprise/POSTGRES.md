# D09 独立 PostgreSQL 总账投影

对应原文第六、九节和计划第 04 节第 110 行。SQLite 继续作为业务唯一写源。独立进程从已授权的单公司快照读取 glVouchers，按公司选择独立数据库及连接池。工具仅用合成数据，主服务不加载 pg，也不会读取外部数据库地址。此试验覆盖凭证快照及分录查询，未覆盖全业务 PostgreSQL 替换、实时同步、跨库切换或生产容量。

## 本地隔离复测

在仓库根目录使用非 root 用户、Node 24、PostgreSQL 16 的 initdb、postgres、pg_ctl 和 pg 驱动。Linux x64 无系统安装时可用下列临时依赖。只在临时目录安装，不提交二进制和口令。

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" --ignore-scripts --no-audit --no-fund pg@8.16.3 @embedded-postgres/linux-x64@16.16.0-beta.19
node "$deps/node_modules/@embedded-postgres/linux-x64/scripts/hydrate-symlinks.js"
export NODE_PATH="$deps/node_modules"
export XERP_PG_BIN="$NODE_PATH/@embedded-postgres/linux-x64/native/bin"
node --test tools/postgres-contract.mjs
```

已有系统安装时仅需在独立目录安装 pg@8.16.3，设置 NODE_PATH，并指定 XERP_PG_BIN 为包含以上三个程序的绝对目录。测试需要允许本地回环端口和 /tmp 临时目录。测试自行初始化集群，仅监听 127.0.0.1 的临时端口，SCRAM 随机独立口令，结束时关闭集群并清理数据目录。此专项有独立依赖，需在常规 Node 回归之外明确运行。

## 接口与回退

- src/platform/database/postgres-ledger.js 的 createReplica(pool, database) 绑定 pg.Pool 和预期数据库名。连接池由调用方建立与关闭。每次事务核验数据库，配置独立登录角色并撤销 PUBLIC 的 CONNECT。业务用户不得直接写入副本。
- install() 在事务内持有迁移锁，检查版本和校验和，创建 xerp.migrations、xerp.vouchers 与 xerp.entries。importBatch(vouchers) 接收同一公司至多 1000 张来源快照，以固定顺序锁定凭证。按 ID 和版本重放，旧版本、跨账簿改写、同版本异参、分录重复、金额不平拒绝整批。仅 posted 产生分录。整数分以 bigint 持久化，超 JS 安全整数拒绝。返回本批变更数。
- entries(bookId, options) 对齐 src/ledger-projection.js 的日期、科目、offset、limit 和 after 游标查询。此接口在已授权进程内使用，不对外新增 HTTP 路由。
- 如来源物理删除或切换历史快照，使用全新空副本重新导入，逐账簿比对后才可更换读副本。暂停试验只需停用副本进程，禁止向 SQLite 反写。没有自动差量订阅，跨批次需要冻结来源并由调用方保留已完成批次号。

## 2026-12-30 验证

Linux x64，Node 24.24.0，PostgreSQL 16.16，pg 8.16.3。首次 Unix 域套接字绑定受执行环境限制，切换到回环 TCP 并启用 SCRAM。上述专项 1/1 通过，0 失败、0 跳过。真实 PostgreSQL 服务停启后重新比对成功。

- 两个数据库使用相同账簿和凭证 ID，A 借贷各 12345 分，B 各 99 分。B 角色连接 A 得到 42501。连接池错配被拒绝。
- A 同批另含 9007199254740991 分凭证，20 个并发请求中 1 次写入两张、19 次无变化。分页、科目、日期及游标结果与 SQLite 完整相等。重复行触发 23505，整批回滚后库中仍只有原两张凭证。拒绝同版本异参、不平衡及反记账后重放旧版本。
- 另起真实 ERP 临时 HTTP 服务，创建账簿、期间及 12345 分凭证，审核、记账、反记账后分别导入实际接口快照，逐字段与 SQLite 分录接口比较，行数依次为 0、2、0。
