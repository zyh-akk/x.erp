# 企业接口索引

基线 2cc9ac0，均为公司内接口。B 代表 `/api/accounting/books/:id`，P 代表 `/api/accounting/periods/:id`。开放接口另见 [open-api](../open-api.md)。

|方法与路径|输入和返回|关键检查|
|---|---|---|
|GET B/statements|from、to，三表与差额、分类问题|恰好查询已关期间时使用其快照|
|GET P/precheck|返回 periodVersion、sourceWatermark、blockingIssues、totals|只读，已关闭返回 409|
|POST P/close|version、idempotencyKey、建议带 sourceWatermark|事务内重验。水位过期或阻塞返回 409|
|POST P/unclose|version、idempotencyKey、reason|管理员倒序重开，删除原 closing|
|GET /api/accounting/subjects/:id/classification-preview|reportClass|返回新旧结果和确认水位，更新已用科目时传 confirmWatermark|
|GET B/cost-centers/legacy|部门历史建议|不会静默改写原单|
|POST B/cost-centers、B/journal-templates|成本中心或凭证模板|按账簿验证来源与权限|
|GET B/open-items|asOf 日期|返回 items、totals、history、watermark|
|POST B/settlements|date、chargeId、paymentId、cents、watermark、idempotencyKey|撤销传 reversesId、reason，检查后续分配|
|GET /api/bank-statements/:id/reconciliation|from、to、bankOpening、bookOpening|同账户跨批次调节，金额差为零仍需逐笔匹配|
|POST /api/bank-statements/:id/match|rowId、version、financeIds、idempotencyKey|按资金方向和可用余额复核，增量字段见验收流水|

投影端点与游标约束见 [PROJECTION](PROJECTION.md)。授权见 [权限](PERMISSIONS.md)。

匹配可传与 financeIds 一一对应的 allocationCents 正整数分数组，省略时保留整笔匹配。availableFlows 中的 availableCents 包含当前行已占用额。空数组撤销勾对，保留真实收支。独立未匹配支出可发 financeIds=[]、createFee=true 登记并勾对银行手续费，不能同时传分配数组。撤销后用原流水重新匹配。默认借记账簿费用科目，可用 categoryMap 映射银行手续费。严格模式须先配置支出类别。
