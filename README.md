# 文献阅读实验室

一个适合初学者的中文互动文献阅读学习网站，采用「框架 → 例子 → 主动回忆 → 应用」的学习路径。

## 功能
- 三遍阅读法和五个阅读动作
- 教育研究教学模拟文本（明确标注不是已发表论文）
- 五个逐关练习：研究问题、方法、结果、局限、应用
- 判断题、主动复述、进度保存
- 批判性阅读练习
- 可编辑、可导出的 Markdown 文献卡片
- 五题闭卷测验，自动批改与解析
- 移动端适配；无需注册、安装软件或联网服务

## 本地打开
直接双击 `index.html` 即可在浏览器使用。

## 部署到 GitHub Pages
1. 登录 GitHub，创建名为 `literature-reading-lab` 的公开仓库（也可以使用其他名字）。
2. 进入仓库 **Add file → Upload files**，上传本项目的 `index.html` 与 `README.md` 并提交。
3. 打开 **Settings → Pages**，选择 **Deploy from a branch**；Branch 选 `main`、目录选 `/ (root)`，保存。
4. 部署完成后访问 `https://你的用户名.github.io/literature-reading-lab/`（以 Pages 页面生成的地址为准）。

## 数据说明
学习进度、答案和笔记保存在浏览器的 `localStorage` 中，不在设备间同步。清空浏览器站点数据会丢失进度，重要文献卡片请及时点击「导出 Markdown 笔记」。

## 教学边界
示例论文为虚构的教学材料，数字只作为示例设置，不代表真实研究发现，不可作为真实文献引用。真实论文的阅读要以原文的方法、数据和结论为准。理论研究、综述研究等可能需要不同阅读路径。

## 知阅新版

在本地运行 node tests/serve.mjs 后打开 http://127.0.0.1:4173/zhiyue/。导入中文或英文文本型 PDF，在设置中输入已有 Worker 访问密码，发送“带我读这篇文献”。文献管理可在“我的文献库”中打开，笔记可从消息保存或手动编辑，备份功能位于“设置与备份”。

开发记录见 ARCHITECTURE.md、TEST_REPORT.md、DEPLOYMENT.md 和 CHANGELOG.md。
