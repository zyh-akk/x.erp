# 问题及复现入口

|编号|复现|根因或现象|修复及状态|
|---|---|---|---|
|F01–03|node tools/xERP-GL-Probe.mjs|期初流入、借款分类、报表不平仍关账|账表规则和预检已改，三项历史探针 PASSED|
|T01|node --test tests/production.test.mjs|VM 缺 ui、tabs、prodSearchOpts|补齐夹具，原页面断言保留，PASSED|
|F05|node --test tests/enterprise-close.test.mjs|只授权关账时响应带快照|按当前权限裁剪回包，专项 PASSED|
|P-A02-01|基线账户收款 100 元，银行分两批 40 元和 60 元到账|整笔引用不能分配剩余额度|拆配及撤销见增量验收，专项 PASSED|
|P-A02-02|基线导入单独手续费支出|显示未匹配，未创建账面费用|确认、幂等和凭证见增量验收，专项 PASSED|
|O-R01-EXT|航天信息、用友、将心实库比对|缺真实授权样本及字段口径|厂商联调 BLOCKED_EXTERNAL，合成数据测试可继续|
|O-A08-EXT|真实税务服务联调|未提供授权接口及沙箱|外部联调 BLOCKED_EXTERNAL，本地契约可继续|
|O-R09-EXT|正式客户端签名与实机验收|缺目标设备或正式签名环境|正式签名与实机 BLOCKED_EXTERNAL，源码兼容性检查另列|

其余阶段的未覆盖项见 [功能矩阵](FEATURE_MATRIX.md)。已定位的历史失败与当时环境见 [基线](BASELINE.md)，不得沿用上一提交的历史失败覆盖同 SHA 的后续实测。
