# 部署和恢复

GitHub Pages 若沿用 main 根目录发布，新版合并后入口为 /literature-reading-lab/zhiyue/。根目录旧版继续可用。代码使用相对路径，无需调整项目子目录。发布前执行自动测试。

Worker 继续使用已有 literature-reading-api。更新前在 Cloudflare 部署记录中确认当前版本，保留其版本 ID。获得授权且确认能回滚后，再使用已登录的 Wrangler 4.36 或更高版本部署 worker/wrangler.toml。复用该 Worker 的 DEEPSEEK_API_KEY 和 ACCESS_TOKEN Secret。候选配置使用 DeepSeek 官方文档列出的 deepseek-flash。更新后从 Pages 验证预检、无凭证拒绝和少量真实带读请求。旧版 JSON 接入也要复测。

页面回滚使用 Git revert 恢复对应提交。Cloudflare 回滚选择更新前的部署版本。新版数据库与旧版 localStorage 独立。更换设备或域名前，先导出完整版备份。
