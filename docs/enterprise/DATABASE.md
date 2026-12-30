# 数据字典与控制总数

|存储|逻辑对象|一致性核对|
|---|---|---|
|registry.db|公司、成员、会话|跨公司查询按授权成员过滤，单公司备份不能还原网关成员|
|erp.db 的 docs(col,id,data)|glBooks、glSubjects、glPeriods、glVouchers|按 bookId 和有效状态汇总，借贷各行相抵，期间 closing 记录快照|
|同一 docs|glEvents、glMappings、glSettlements|按业务来源与凭证行核对，冲销保留原引用，禁止孤儿分配|
|同一 docs 及 cost_layers|products、stockDocs、stockLogs|按商品、仓库、批次核对数量与层成本，重算不修改已关期|
|投影可选表|erp_schema_migrations、erp_backfill、gl_entry_projection|检查版本校验值及 last_id。gl_entry_source 和投影双向 EXCEPT 应为空|
|本地事件队列|erp_outbox、erp_consumed、erp_source_head|失败后检查消费顺序、重放与重复消费|

基线表结构来自 2cc9ac0。科目和凭证是 JSON 集合，不能对同名 SQL 表写入。以下只读核查在停止写入的隔离副本执行，按账簿返回有效凭证的借贷合计和行数。金额单位为分。

```sql
SELECT json_extract(v.data,'$.bookId') AS book_id,
       COUNT(*) AS lines,
       SUM(json_extract(l.value,'$.debitCents')) AS debit,
       SUM(json_extract(l.value,'$.creditCents')) AS credit
FROM docs AS v, json_each(v.data,'$.lines') AS l
WHERE v.col='glVouchers' AND json_extract(v.data,'$.status')='posted'
GROUP BY book_id;
```

投影校验、导出及撤销步骤见 [PROJECTION](PROJECTION.md)。其他建议模型见计划第 04 节，未建表的模型不得以此字典为实施证明。
