# 企业扩展 · 恢复入口

最近核对的 S0 提交为 59f370739642b52daec2765bfe4e85b6bdc69bc9。每次接续先读远程 main、BASELINE.md、TASKS.md、ACCEPTANCE.md 和原任务书。仅在 zyh-akk/x.erp 的 main 上快进，保留已有修改、版权和许可。禁止强推、改上游、部署和使用真实数据。原件的 READ_ONLY/S0 默认范围已被后续开发授权替代。

- S0 已保存基线和恢复测试。真实浏览器未通过，遗留错误未清零。
- S1 已恢复账表与关账实现，原始探针、选测和专项接口回归通过。浏览器、历史规则差异确认与完整回归未签收。先跑 node tools/xERP-GL-Probe.mjs，再跑 node --test tests/enterprise*.test.mjs，浏览器命令 python tools/enterprise-smoke.py。
- S2 已有按环境开关启用的分录投影，见 PROJECTION.md。断点回填、锁等待、队列和后续阶段仍待验收。任务书附表涵盖 K01 至 K10。此前提到的扩展 K11 至 K20 原文未出现在这两份附件里，禁止自行代填原文或把未知场景标绿。
- 新增写操作必须验证权限、审计、事务、版本、幂等、撤销、备份还原。外部资料、真实历史账、授权联调和负责人签字只能单独记录，不能由合成案例代签。
