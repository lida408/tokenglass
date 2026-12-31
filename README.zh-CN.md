<div align="center">

<h1>赛博修仙 · TokenGlass</h1>

<p>
  <strong>100% 本地优先的 AI Token 计量与岁时档案 —— 宋刻宣纸 / 松烟双主题大屏，一键装裱朋友圈 4 / 6 / 9 宫格年度方图。</strong>
</p>

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2F6357?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D18.0.0-37566B?style=flat-square&logo=node.js&logoColor=white" alt="Node 18+" />
  <img src="https://img.shields.io/badge/%E8%BF%90%E8%A1%8C%E6%97%B6%E4%BE%9D%E8%B5%96-0-B63B2E?style=flat-square" alt="零运行时依赖" />
  <img src="https://img.shields.io/badge/%E9%9A%90%E7%A7%81-100%25%20%E6%9C%AC%E5%9C%B0%E7%A6%BB%E7%BA%BF-9E6C3B?style=flat-square" alt="100% 本地隐私优先" />
  <img src="https://img.shields.io/badge/%E8%AF%AD%E8%A8%80-EN%20%7C%20%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-43423E?style=flat-square" alt="中英双语" />
</p>

<p>
  <a href="README.md">English</a> · <strong>简体中文</strong>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="#-%E5%BF%AB%E9%80%9F%E4%B8%8A%E6%89%8B">快速上手</a> ·
  <a href="#-%E6%9C%8B%E5%8F%8B%E5%9C%88-4--6--9-%E5%AE%AB%E6%A0%BC%E5%B7%A5%E5%9D%8A">朋友圈六景</a> ·
  <a href="#-%E8%B5%9B%E5%8D%9A%E4%BF%AE%E4%BB%99%E5%A2%83%E7%95%8C%E4%BD%93%E7%B3%BB10000-%E4%BA%BF%E9%A3%9E%E5%8D%87">修仙境界</a> ·
  <a href="#-%E5%8D%95%E6%96%87%E4%BB%B6%E7%A6%BB%E7%BA%BF-html-%E6%A1%A3%E6%A1%88">离线 HTML</a> ·
  <a href="#-%E6%94%AF%E6%8C%81%E7%9A%84-ai-%E5%B7%A5%E5%85%B7%E4%B8%8E%E9%9A%90%E7%A7%81%E8%BE%B9%E7%95%8C">工具与隐私</a> ·
  <a href="#-%E5%91%BD%E4%BB%A4%E8%A1%8C%E5%8F%82%E6%95%B0">CLI</a>
</p>

<br />

<img src="docs/assets/dashboard-light.png" alt="赛博修仙 TokenGlass 宣纸浅色宋风仪表盘（演示数据）" width="100%" />

<sub><em>默认暖宣纸宋刻长卷（内置 365 天确定性演示数据）。去黑体、去 SaaS 卡片框，全程本地只读统计，不上传任何数据。</em></sub>

</div>

---

## 核心特性

- **宋风卷册美学（`宣纸浅色` & `松烟深色`）** — 宋版双线木刻边框、全衬线与宋体字阶、渐细矿彩墨笔排行条、365 天墨点岁时图与 7×24 昼夜节律阵，支持中英双语即时切换。
- **朋友圈 4 / 6 / 9 宫格工坊（`朋友圈六景`）** — 内置 **6 张精选叙事主卡（年终六景）** 与 **24 张可选 1440×1440 宣纸高清方图**；支持 4 / 6 / 9 宫格切换、3 套雅集搭配、拖曳换位、实时自定义右下角落款链接、一键隐去金额/项目名，可导出**单张高清 PNG**、**按序编号 ZIP（`01`–`09`）**或**汝窑天青装裱拼图 PNG**。
- **14 款本地 AI 工具扫描 + 可选 Codex 官方账号同步** — 支持 **Codex CLI / App**（含 Zstd 压缩日志、SQLite 补全与显式 `--codex-account` 账号汇总同步）、**Antigravity**（含只读 SQLite DB 恢复）、**Claude Code**、**Cursor**、**Gemini CLI**、**OpenCode**、**Cline**、**Roo Code**、**OpenClaw**，并尽力兼容 **Windsurf**、**Aider**、**Qwen Code**、**Kimi CLI**、**Trae / Trae CN**；支持增量压缩缓存（`--cache-dir`）与确定性隐私脱敏（`--privacy`）。
- **10,000 亿（1T）赛博修仙境界体系** — 12 重境界阶梯，从 `凡人境`、`筑基期` 一路跨过 `合体期（1,000 亿）`、`大乘期（3,000 亿）`、`渡劫期（6,000 亿）`，直指 `飞升期（10,000 亿 / 1T）` 与 `鸿蒙道祖（50,000 亿 / 5T）`。
- **单文件离线便携 HTML（`npm run snapshot`）** — 将脱敏后的本地 JSON 快照打包为严格 CSP（`default-src 'none'; connect-src 'none'`）的单文件离线 HTML，双击即可在任意浏览器离线查阅总览与朋友圈工坊。
- **零第三方运行时依赖与严格只读安全** — `package.json` 保持 0 运行时依赖、无原生 C++ 编译、无任何外链字体/CDN、服务严格绑定 `127.0.0.1`，提供 `--dry-run` 扫描前路径预检。

---

## ⚡ 快速上手

需要 **Node.js 18+**（Node 22.5+ 原生内置 `node:sqlite`，可直接只读解析 SQLite 存储而无需额外工具）。

```bash
npx -y github:lida408/tokenglass               # 扫描本机 AI 日志并打开宋风仪表盘
npx -y github:lida408/tokenglass --demo        # 使用内置 365 天确定性演示数据体验
npx -y github:lida408/tokenglass --dry-run     # 扫描前预检所有只读路径（不读文件内容）
npx -y github:lida408/tokenglass receipt       # 在终端打印 ANSI 热敏小票与 52 周热力图
npx -y github:lida408/tokenglass export --format svg --lang zh -o tokenglass.svg  # 导出 GitHub 主页 SVG 卡片
```

> **提示：** npm 上的 `tokenglass` 同名包为无关第三方项目，请务必使用 `npx -y github:lida408/tokenglass`（或 `git clone` 本仓库）运行。

> **免安装静态演示（GitHub Pages）：** 仓库已内置 [`.github/workflows/deploy-demo.yml`](.github/workflows/deploy-demo.yml)（`VITE_STATIC_DEMO=true npm run build:web`），自动将纯前端演示版发布至 `https://lida408.github.io/tokenglass/`。

---

## 🖼 朋友圈 4 / 6 / 9 宫格工坊

点击顶部「**朋友圈六景**」即可进入方图工坊：默认以 **年度总量、美元折算与缓存省金、文献与产出换算、模型排行、活跃与连续天数、岁末纪念** 六景起卷，并可在 **24 张 1440×1440 宋刻方图** 中自由替补、拖曳排序、编辑右下角落款链接，一键切换宣纸浅色 / 松烟深色、隐藏金额或隐私脱敏。

<div align="center">
  <img src="docs/assets/moments-collage.png" alt="TokenGlass 导出的 3x2 宋风汝窑天青装裱六宫格拼图（演示数据）" width="100%" />
  <sub><em>一键装裱导出的 3×2 汝窑天青衬底六宫格 PNG（演示数据，含 <code>github.com/lida408/tokenglass</code> 落款）。</em></sub>
</div>

<br />

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/moments-studio.png" alt="TokenGlass 朋友圈六景工坊界面（演示数据）" width="100%" />
      <br />
      <strong>朋友圈六景工坊</strong> — 4 / 6 / 9 宫格实时预览、24 张卷目选景、自定义落款、ZIP 编号包与装裱拼图导出
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/dashboard-dark.png" alt="TokenGlass 松烟深色宋风仪表盘（演示数据）" width="100%" />
      <br />
      <strong>松烟深色长卷</strong> — 温润深墨纸底搭配矿彩笔触与墨点岁时图，暗色环境同样舒朗清晰
    </td>
  </tr>
</table>

---

## ⛰ 赛博修仙境界体系（10,000 亿飞升）

总览长卷、朋友圈六景方图、终端小票与 GitHub 卡片共用同一套 12 重**赛博修仙境界**刻度：

| 阶位 | 境界 | 称号 | 门槛（Tokens） |
| :-: | :--- | :--- | ---: |
| 1–4 | 凡人境 → 金丹期 | 灵根初醒 → 上下文真人 | `0` → `5 亿`（`500M`） |
| 5–7 | 元婴期 → 炼虚期 | 缓存真君 → 代理剑仙 | `20 亿` → `300 亿`（`2B` → `30B`） |
| 8 | **合体期** | 神经魔尊 | **`1,000 亿`（`100B`）** |
| 9 | **大乘期** | 硅基天尊 | **`3,000 亿`（`300B`）** |
| 10 | **渡劫期** | 算力圣祖 | **`6,000 亿`（`600B`）** |
| 11 | **飞升期** | 赛博真仙 | **`10,000 亿`（`1T`）** |
| 12 | **鸿蒙道祖** | 硅基创世神 | **`50,000 亿`（`5T`）** |

---

## 📦 单文件离线 HTML 档案

可将一份或多份本地脱敏 JSON 快照打包为**单文件离线 HTML**（内置严格 CSP `default-src 'none'; connect-src 'none'`，无需启动服务即可长期留存与离线翻阅）：

```bash
# 1. 导出隐私脱敏后的本机 JSON 快照
npx -y github:lida408/tokenglass export --format json --range all --privacy -o all.json
npx -y github:lida408/tokenglass export --format json --range year --privacy -o year.json

# 2. 打包为单文件离线 HTML（完整包含总览长卷与朋友圈工坊）
npm run build
npm run snapshot -- -o tokenglass-report.html all.json year.json
```

---

## 🧾 终端热敏小票与 GitHub 主页卡片

无需开浏览器，命令行直接打印 76 列等宽对齐的 ANSI 热敏小票与 52 周 Unicode 热力图（`·░▒▓█`），或生成零外部字体依赖的自包含 SVG 卡片嵌进 GitHub Profile README：

```bash
npx -y github:lida408/tokenglass receipt --privacy --lang zh
npx -y github:lida408/tokenglass export --format svg --lang zh --handle "@yourhandle" --privacy -o tokenglass.svg
```

```markdown
<a href="https://github.com/lida408/tokenglass">
  <img src="./tokenglass.svg" alt="我的 AI 编程 Token 年度统计 — TokenGlass" width="840" />
</a>
```

<details>
<summary><strong>展开查看：终端热敏小票 &amp; GitHub 主页独立 SVG 卡片预览</strong></summary>
<br />
<div align="center">
  <img src="docs/assets/terminal-receipt.png" alt="TokenGlass 终端 ANSI 热敏小票与 52 周 Unicode 热力图" width="88%" />
  <br /><br />
  <img src="docs/assets/github-card-demo-zh.svg" alt="TokenGlass 中文 GitHub Profile README 独立 SVG 卡片" width="840" />
</div>
</details>

---

## 🔒 支持的 AI 工具与隐私边界

<div align="center">
  <img src="docs/assets/architecture.svg" alt="TokenGlass 100% 本地隐私数据流水线架构图" width="100%" />
</div>

- **严格元数据白名单**：本地扫描器**仅提取**时间戳、模型标识、会话/请求 ID、Token 数值（`input`、`output`、`cache_read`、`cache_write`）及目录 basename，**绝不读取、留存或上传提示词、对话正文、源码、`.env`、`auth.json` 或任何密钥**。
- **默认零外联**：零遥测、零 API Key，本地 Web 服务严格绑定 `127.0.0.1`。仅当你显式传入 `--codex-account` 时，才会调用本机已登录的 Codex CLI（`account/usage/read`）同步官方聚合计数，同样绝不上传本地日志。
- **内置隐私脱敏（`--privacy`）**：自动把项目名确定性映射为 `project-alpha`、`project-beta`… 并隐藏本机用户主目录路径。

| AI 工具 | 本地日志路径 | 解析方式 | 支持状态 |
| :--- | :--- | :--- | :---: |
| **Codex CLI / App** | `~/.codex/sessions`、`archived_sessions`、`~/.codex/sqlite` *（支持 `--codex-dir` 与可选 `--codex-account`）* | 流式 JSONL + Zstd 压缩回放 + 只读 SQLite | ✅ 完整支持 |
| **Antigravity** | `~/.gemini/antigravity/{usage,metrics,brain,conversations}`、`~/.gemini/antigravity-cli/**` | JSON / JSONL + 只读 SQLite DB 恢复（`node:sqlite`） | ✅ 完整支持 |
| **Claude Code** | `~/.claude/projects/**/*.jsonl`、`~/.claude-magpie-desktop/projects`、`~/.config/claude/projects` | 流式 JSONL | ✅ 完整支持 |
| **Cursor** | `Cursor/User/globalStorage/state.vscdb` *（macOS / Linux / Windows）* | 只读 `node:sqlite` / `sqlite3` | ✅ 完整支持 |
| **Gemini CLI** | `~/.gemini/tmp/**/*.json`、`~/.gemini/history/**/*.json` | JSON 会话解析 | ✅ 完整支持 |
| **OpenCode** | `~/.local/share/opencode/**`、`$XDG_DATA_HOME/opencode/**`、`~/.opencode/**` | JSON 会话解析 | ✅ 完整支持 |
| **Cline & Roo Code** | VS Code / Cursor / VSCodium / Windsurf / Trae `globalStorage` | 任务与消息元数据 JSON | ✅ 完整支持 |
| **OpenClaw** | `~/.openclaw/agents/**/sessions/*.jsonl*` | 流式 JSONL | ✅ 完整支持 |
| **Windsurf / Aider / Qwen Code / Kimi CLI / Trae** | 各工具标准本地日志目录 | 只读 JSON / JSONL | 🧪 尽力兼容 |

> 需要支持更多 AI 工具？欢迎 **[提交扫描器需求](.github/ISSUE_TEMPLATE/new-scanner.md)** 或照着 **[5 分钟新增扫描器指南](CONTRIBUTING.md#add-a-new-ai-tool-scanner-in-5-minutes)** 提 PR。

---

## 🛠 命令行参数

### 子命令

| 命令 | 说明 |
| :--- | :--- |
| `npx -y github:lida408/tokenglass` | 扫描本机 AI 日志，打印精简摘要并启动本地宋风仪表盘（`127.0.0.1:4173`） |
| `npx -y github:lida408/tokenglass receipt` | 在终端输出截图级 ANSI 热敏小票与 52 周 Unicode 热力图 |
| `npx -y github:lida408/tokenglass export` | 导出自包含 GitHub README 卡片（`svg`）、脱敏快照（`json`）或汇总表（`md`） |

### 常用选项

| 参数 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `--demo` | `false` | 使用内置 365 天确定性演示数据，不触碰本机任何文件 |
| `--dry-run` | `false` | 列出所有预计只读路径并退出，不读取文件内容 |
| `-r, --range <range>` | `year` | 统计区间：`today`、`7d`、`30d`、`90d`、`year`、`all` |
| `--tool <id>` | 全部 | 仅统计指定工具（如 `codex`、`claude-code`、`antigravity`） |
| `--calendar <zone>` | `local` | 按日切分时区：`local`、`UTC` 或 `Asia/Shanghai` |
| `--privacy` | `false` | 隐藏真实项目名（替换为 `project-alpha`…）与本机路径前缀 |
| `--hide-cost` | `false` | 隐藏美元折算与缓存省金金额，仅保留 Token 与缓存指标 |
| `--cache-dir <path>` | — | 启用增量压缩扫描缓存，跳过未改动的大日志 |
| `--extra-dir <dir>` | — | 附加只读历史归档目录（可重复指定） |
| `--codex-dir <dir>` | — | 附加 Codex 专属历史归档目录（可重复指定） |
| `--codex-account` | `false` | 显式调用本机 Codex CLI 同步官方登录账号汇总总量 |
| `--local-only` | `false` | 禁用账号同步并忽略任何账号缓存 |
| `-t, --terminal` | `false` | 仅在终端输出热敏小票并退出，不启动本地服务 |
| `--handle <name>` | — | 在小票、海报工坊与 SVG 卡片上展示自定义署名 |
| `--theme <theme>` | `dark` | 卡片/终端导出或 Web 初始主题：`light` 或 `dark` |
| `--lang <lang>` | `en` | 界面与输出语言：`en` 或 `zh` |
| `-f, --format <fmt>` | `svg` | `export` 导出格式：`svg`、`json` 或 `md` |
| `-o, --out <path>` | stdout | `export` 输出文件路径 |
| `-p, --port <port>` | `4173` | 本地回环 Web 服务端口 |
| `--no-open` / `--no-color` | — | 启动时不自动打开浏览器 / 关闭终端 ANSI 彩色 |

---

## 🤝 参与贡献与本地开发

```bash
git clone https://github.com/lida408/tokenglass.git
cd tokenglass
npm install
npm run typecheck && npm test && npm run build
```

- **[贡献指南与 5 分钟新增扫描器教程](CONTRIBUTING.md)**
- **[申请新增 AI 工具扫描器](.github/ISSUE_TEMPLATE/new-scanner.md)**
- **[提交 Bug 反馈](.github/ISSUE_TEMPLATE/bug_report.md)**
- **[开源发布与多平台宣传物料包](docs/LAUNCH_KIT.md)**

---

## 📄 开源协议

基于 [MIT License](LICENSE) 开源。
