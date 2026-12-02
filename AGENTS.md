# 知阅开发约定

优先保障真实文献带读、可核实引用、学习进度和用户数据。保持中文界面简洁。教学协议维护在 zhiyue/protocol.mjs。外部模型只接收本轮检索到的文献片段与有限历史。

修改存储格式时提供可回滚的迁移与恢复测试。密钥只放 Worker Secret。保持旧版入口可访问，验证新版本后再发布。运行 node --test tests/core.test.mjs，并在 TEST_REPORT.md 记录实际验证结果。
