# 实际测试记录

- 旧版 GitHub Pages 入口从当前环境返回 HTTP 200。
- 现有 Worker 的公开 GET 和从 Pages 来源发起的 OPTIONS 检查均在连接阶段超时。线上跨域、鉴权、真实回答和计费状态未验证。
- node --test tests/core.test.mjs 共通过 5 项。覆盖长文献检索、阅读状态解包、SSE 分片、旧 JSON 响应、截断流、备份合并、无效备份、候选 Worker 跨域规则和鉴权及限流拒绝。接口测试使用本地响应，不产生模型费用。
- 两个旧版提交均已在本地 Git bundle 中保存并通过 git bundle verify。
- 尚待验收：中文论文带读与引文核对、真实多轮练习、跨文献教学、真实余额和网络异常、浏览器存储耗尽、移动设备和中文输入法、正式部署后的全流程。
- Edge 无界面测试在本地 HTTP 地址成功加载新版，脚本执行并初始化 IndexedDB。此检查未上传 PDF。

## Cloudflare 排障复测

- 官方 Wrangler 4.170.0 已临时安装，whoami 确认未登录。浏览器 OAuth 已发起，等待授权回调超时。官方设备授权已尝试，尚未返回授权码。
- 本机将 Worker 地址解析到 31.13.87.9，IPv4 TCP 连接超时，未进入 TLS 或 HTTP。公共 Cloudflare 管理 API 和 PDF.js CDN 请求返回 200。现有证据不能确定 Worker 端配置或 Secret 状态。
- 5 项核心测试再次通过。已下载华东师大公开中文论文，浏览器验证尚未得到通过结果。真实带读、引文核对、刷新续读和线上部署待验收。

### OAuth 和代理复查

Wrangler 在 127.0.0.1:8976 监听。本地直连回调路径返回 HTTP 400（探测未提供 OAuth 参数），验证了端口与路由可达。WinINET 代理启用，WinHTTP 直连。直连 Cloudflare 管理 API 返回 200。真实 OAuth 回调超时，已打开账户级只读 API Token 配置和本机遮罩窗口。

### 只读授权后的排障与验收

- Cloudflare API 确认 Worker 当前部署版本 576c250a-dc44-41f7-a466-d981c256f580 承接 100% 流量，workers.dev 已启用，未发现绑定的自定义域名。仅核对 ACCESS_TOKEN 与 DEEPSEEK_API_KEY 的名称和类型。
- 两组 DNS 查询返回了不同地址。指定独立 DNS 返回的 Cloudflare 地址后 TCP 连通，但 TLS 被重置。使用 Windows 系统代理可访问同一 Worker，GET 200，预检 204，缺少访问密码 POST 401。CORS 允许 Content-Type 和 Authorization，当前允许来源为 *。保留现有部署。
- 经现有 Worker 发送一次真实带读请求，返回 HTTP 200 和 JSON。输出引用《大学生社会支持问卷的编制及相关研究》第 1 页摘要原句，经出版商公开页面核对一致。此测试直接请求 Worker。
- Edge 本地测试导入一篇华东师范大学学报中文 PDF，抽取 12 页，识别 DOI 10.16382/j.cnki.1000-5560.2021.03.006。刷新后恢复关联 PDF 并确认原文面板定位第 1 页。
- 本地及正式 GitHub Pages 浏览器测试均通过。使用真实中文论文和本地测试回答，确认检索包含 PDF 第 1 页，引用按钮跳转第 1 页，刷新恢复 PDF、对话和当前小节。此浏览器场景未请求真实模型，真实模型调用已单独验证。
- GitHub Pages 部署 46903472180 成功。新版、旧版入口和主要静态资源返回 HTTP 200。现有 Worker 未更新，保留现有 Secret。

### 白色阅读界面和 Markdown

- 运行 node --test tests/core.test.mjs，8 项通过。新增覆盖历史回答格式、流式粗体与教学状态、HTML 转义、危险链接和远程图片。
- 运行 node --check zhiyue/app.mjs 和 git diff --check，均通过。
