# TokenGlass Launch & Viral Distribution Kit

Ready-to-ship growth playbook and platform-native copy for launching **TokenGlass** across GitHub, X/Twitter, Hacker News, V2EX, Xiaohongshu (小红书), and WeChat Moments.

> **Core Viral Hook:** Developers secretly love comparing their AI token burn, discovering how much prompt caching saved them (`Cache Saved $XXX`), and posting visually iconic artifacts (Thermal Receipts, Obsidian Wrapped posters, and GitHub Profile README SVG cards) — **with zero setup and zero privacy anxiety**.

---

## 1. GitHub Repository Setup

### Repository Description (<= 160 chars)
```text
See every AI token you burned this year — 100% local, zero API keys, instant shareable receipts, Wrapped posters & GitHub README cards.
```

### Website / Homepage URL
```text
https://lida408.github.io/tokenglass/
```
*(Deployed automatically via `.github/workflows/deploy-demo.yml` so visitors can test the full interactive dashboard & Share Studio in one click without installing anything.)*

### Recommended GitHub Topics (15)
```text
ai, llm, tokens, analytics, wrapped, claude-code, codex, cursor, gemini-cli, opencode, cline, developer-tools, cli, local-first, privacy
```

### Social Preview Image
Upload a `1280x640` PNG rendered from [`docs/assets/social-preview.svg`](assets/social-preview.svg) under **Settings -> General -> Social preview**.

### GitHub Release v0.1.0 Notes Template
```markdown
## TokenGlass v0.1.0 — Your Local-First AI Token Wrapped & Analytics Engine

Run one command to see every AI token you burned across your local coding tools — **100% on-device, zero API keys, zero data uploads**:

```bash
npx -y github:lida408/tokenglass
```

### Highlights
- **Multi-Tool Auto-Discovery:** Scans local logs from Claude Code, Codex CLI, Gemini CLI, OpenCode, Cursor, Cline, Roo Code, Windsurf, Antigravity & Aider (metadata only — prompts & code are never read).
- **Cache Savings Calculator:** See exactly how much prompt caching saved you in real USD and hit rate.
- **Interactive Dashboard:** 365-day heatmap, 7x24 circadian coding rhythm, model/provider breakdown, token anatomy, top projects, Dark/Light themes, EN/中文 bilingual toggle, and Privacy Mode.
- **Share Studio (4 Templates):** Thermal Receipt, Obsidian Wrapped, Swiss Editorial Poster, and GitHub Profile Card across `16:9`, `1:1`, `4:5`, and `9:16` with 2x PNG & SVG export.
- **Terminal Receipt & GitHub SVG CLI:** `npx -y github:lida408/tokenglass receipt` and `npx -y github:lida408/tokenglass export --format svg -o tokenglass.svg`.
```

---

## 2. X / Twitter Launch Thread (English)

**Post 1 (Hook + Hero Screenshot / Thermal Receipt + Obsidian Wrapped side-by-side)**
```text
I built an open-source tool to see every AI token I burned coding this year.

Turns out I burned 271M tokens across Claude Code, Codex, Cursor & Gemini CLI — and prompt caching quietly saved me $437.

One command. 100% local. Zero API keys.

$ npx -y github:lida408/tokenglass

Meet TokenGlass (MIT) 🧵👇
```

**Post 2 (Visual Proof — Dashboard Dark Mode Screenshot)**
```text
No sign-up. No cloud sync. No pasting API keys.

TokenGlass scans the local session logs your AI coding tools already write to disk and launches a local dashboard on 127.0.0.1:

• 365-day token & cost heatmap
• Cache Hit Rate & real $ saved
• Model / Provider / Tool / Project breakdown
• 7x24 night-owl circadian matrix
• AI Coding Archetype ("Midnight Alchemist")
```

**Post 3 (The Viral Hook — Share Studio 4 Templates Collage)**
```text
The most fun part: built-in Share Studio with 4 exportable poster templates (2x PNG & SVG):

1. Thermal Supermarket Receipt (with cache coupon discount)
2. Obsidian Wrapped editorial poster
3. Swiss Grid print poster
4. GitHub Profile README SVG card

Includes 1-click Privacy Mode to mask private repo names + optional hide-spend toggle.
```

**Post 4 (Terminal Geek Delight — `terminal-receipt.png`)**
```text
Don't even want to open a browser?

Run:
$ npx -y github:lida408/tokenglass receipt

Prints a crisp ANSI receipt + 52-week Unicode heatmap right inside your terminal.

Or generate a self-contained SVG card for your GitHub Profile README:
$ npx -y github:lida408/tokenglass export --format svg -o tokenglass.svg
```

**Post 5 (Privacy & Engineering Trust — `architecture.svg`)**
```text
Privacy was non-negotiable:

• Reads ONLY timestamp, model, and token usage counters
• NEVER reads prompts, assistant replies, or source code
• ZERO network requests & ZERO telemetry
• Zero native C++ addons — `npx -y github:lida408/tokenglass` works instantly on Node 18+

Inspect every scanner in `src/core/scanners/`.
```

**Post 6 (CTA + Live Demo + Contributors)**
```text
Try it right now on your own machine:
$ npx -y github:lida408/tokenglass

Or explore the interactive demo in your browser (zero install):
https://lida408.github.io/tokenglass/

GitHub (MIT, PRs for new tool scanners take ~5 mins):
https://github.com/lida408/tokenglass

Drop your Thermal Receipt below — curious who has the highest cache hit rate 👀
```

---

## 3. X / Twitter Launch Thread (中文)

**推文 1（主推 + 热敏小票 & 暗黑年度海报对比图）**
```text
开源了一个给 AI 程序员做的「年度 Token 账单」工具：TokenGlass

一条命令，100% 本地扫描你电脑上 Claude Code / Codex / Cursor / Gemini CLI / OpenCode / Cline 的日志，几秒钟生成交互式大屏、热敏超市小票和年度 Wrapped 海报。

不用配 API Key，不上传任何数据，不读任何代码和对话内容。

$ npx -y github:lida408/tokenglass

看看今年 Prompt Cache 悄悄帮你省了多少美金 🧵👇
```

**推文 2（仪表盘亮点 + 暗黑仪表盘截图）**
```text
打开就是一张杂志级的本地仪表盘（支持深浅色 + 中英文一键切换）：

• 365 天 Token / 费用热力图 & 最长连击
• Prompt Cache 命中率与真实省钱金额（Cache Saved $XXX）
• 按模型 / 厂商 / 工具 / 项目拆解消耗
• 7×24 昼夜节律矩阵（一眼看出你是不是凌晨两点写代码）
• 8 种 AI 编程人格勋章（深夜炼丹师 / 缓存魔术师 / 多模型架构师…）
```

**推文 3（4 套分享海报 + 隐私模式）**
```text
内置「海报工坊 Share Studio」，4 套高颜值模板直接导出 2x 高清 PNG / SVG：

🧾 赛博热敏超市小票（带缓存优惠券抵扣 + 条形码）
🖤 暗黑杂志年度 Wrapped 封面
🟥 瑞士网格印刷海报
🐙 GitHub Profile README 极客卡片

一键开启「隐私脱敏」自动隐藏真实项目名，还能隐藏消费金额只晒 Token！
```

**推文 4（命令行玩法 + GitHub 链接）**
```text
不想开浏览器？直接在终端打一张小票出来：
$ npx -y github:lida408/tokenglass receipt

或者一键导出 GitHub 主页 SVG 卡片：
$ npx -y github:lida408/tokenglass export --format svg -o tokenglass.svg

免安装在线体验 Demo：https://lida408.github.io/tokenglass/
GitHub 开源仓库（MIT）：https://github.com/lida408/tokenglass

欢迎把你的热敏小票贴评论区，看看谁是今年真正的「Token 燃烧王」🔥
```

---

## 4. Hacker News (`Show HN`) Draft

**Title (<= 80 chars):**
```text
Show HN: TokenGlass – Local-first AI coding token analytics and shareable receipts
```

**Body:**
```text
Hi HN,

I built TokenGlass (MIT, Node 18+), a local-first CLI and web dashboard that scans local session logs from AI coding tools (Claude Code, Codex CLI, Gemini CLI, OpenCode, Cursor, Cline, Roo Code, Windsurf, Antigravity, Aider) and visualizes token consumption, estimated API cost, and prompt-caching savings.

Quick try without touching your local files:
  npx -y github:lida408/tokenglass --demo
  npx -y github:lida408/tokenglass --demo receipt

Or scan your own machine:
  npx -y github:lida408/tokenglass

Why I built it:
- Most AI coding usage is now split across 3–5 tools (CLI agents + IDE extensions), making it hard to see total burn or whether prompt caching is actually working.
- I didn't want to grant OAuth scopes, paste API keys, or upload logs to a SaaS dashboard.

Engineering choices:
- Privacy-by-construction: Scanners only parse timestamp, model identifier, session/request IDs, and numeric token counters (`input`, `output`, `cache_read`, `cache_write`). Prompts, responses, and source files are ignored. Zero outbound network requests.
- Zero native C++ addons: Avoids `node-gyp` failures on `npx` by reading SQLite-backed IDE stores (like Cursor's `state.vscdb`) via Node's built-in `node:sqlite` with a graceful `sqlite3` CLI fallback.
- Cross-event deduplication: Prevents double counting when tools flush incremental or duplicate JSONL entries.
- Built-in exporters: Generates self-contained GitHub Profile README SVG cards (`tokenglass export --format svg`), ANSI terminal receipts with a 52-week Unicode heatmap, and 4 client-side shareable poster layouts.

Live static demo (runs the deterministic demo generator in-browser with no backend):
https://lida408.github.io/tokenglass/

Repo: https://github.com/lida408/tokenglass

Would love feedback on pricing edge cases, missing local log paths on Linux/Windows, or other tools worth adding scanners for!
```

---

## 5. V2EX (`/go/share` or `/go/create`) Post Draft

**标题:**
```text
开源了 TokenGlass：一行 npx 本地统计你的 AI 编程 Token 消耗，生成赛博热敏小票与年度大屏（100% 本地不联网）
```

**正文:**
```text
平时同时在用 Claude Code、Codex CLI、Cursor、Gemini CLI、OpenCode 好几个工具，一直好奇自己这一年到底烧了多少 Token、Prompt Caching 到底帮我省了多少钱，但又不想把本地日志传到任何第三方网站。

所以写了个开源小工具 **TokenGlass**（MIT 协议，Node 18+，无原生 C++ 依赖，避免 `node-gyp` 翻车）：

**体验方式：**
- `npx -y github:lida408/tokenglass` — 扫描本机日志并启动本地 Web 仪表盘（仅监听 127.0.0.1）
- `npx -y github:lida408/tokenglass --demo` — 用内置 365 天仿真数据先看效果
- `npx -y github:lida408/tokenglass receipt` — 直接在终端打印 ANSI 热敏小票 + 52 周 Unicode 热力图
- `npx -y github:lida408/tokenglass export --format svg -o tokenglass.svg` — 导出可直接嵌进 GitHub Profile README 的自包含 SVG 卡片

**隐私说明：**
- 100% 本地运行，零遥测、零上传、不需要任何 API Key
- 扫描器只读取 `timestamp`、`model` 和各类 token 计数，**绝不读取**对话内容、提示词和源码
- Web 端和 CLI 都内置隐私脱敏开关（自动把真实项目目录名替换成 `project-alpha` 等代号）

**核心功能：**
1. 支持 Claude Code / Codex CLI / Gemini CLI / OpenCode / Cursor / Cline / Roo Code / Windsurf / Antigravity / Aider
2. 自动去重 + 精确拆解 Input / Output / Cache Read / Cache Write 与 Prompt Cache 节省金额
3. 365 天热力图、7×24 昼夜编程节律矩阵、中英文双语、暗黑 / 暖纸浅色主题
4. 内置海报工坊（赛博热敏超市小票 / 暗黑 Wrapped / 瑞士网格海报 / GitHub 卡片），支持 16:9、1:1、4:5、9:16 一键导出 2x PNG

免安装在线 Demo：https://lida408.github.io/tokenglass/
GitHub 仓库：https://github.com/lida408/tokenglass

欢迎 Star、拍砖，也欢迎提 PR 补充更多 AI 工具的本地日志路径（写一个新扫描器大概 5 分钟，详见 CONTRIBUTING.md）！
```

---

## 6. Xiaohongshu (小红书) Visual Note Copy

**配图建议：**
- 封面图：`4:5` 竖版 **Thermal Receipt（赛博热敏超市小票）** 或 **Obsidian Wrapped（暗黑年度海报）**
- 图 2：暗黑模式总览大屏
- 图 3：瑞士网格海报（`4:5` 竖版）
- 图 4：终端 `npx -y github:lida408/tokenglass receipt` 截图

**标题候选（选 1）：**
- `测了一下今年给 AI 烧了多少 Token，小票打出来直接破防🧾`
- `程序员的年度账单！把 Claude / Cursor 用量打成了一张超市小票✨`
- `原来 Prompt 缓存悄悄帮我省了 3000 块…开源免费神器安利`

**正文：**
```text
年底好奇自己写代码到底喂了 AI 多少 Token，
用自己写的开源小工具 TokenGlass 扫了一下电脑本地日志——

🧾 2.71 亿 Token
💸 折合 API 价值 $348
✨ 靠 Prompt Caching 悄悄省下 $437（76.5% 命中率！）
🦉 获评人格：「深夜炼丹师」

重点是：
✅ 100% 本地跑，不联网、不要 API Key、绝不读你的代码和聊天内容
✅ 一行命令 `npx -y github:lida408/tokenglass` 直接出图
✅ 自带 4 套神仙海报模板（超市热敏小票 / 暗黑杂志封面 / 瑞士网格海报 / GitHub 卡片），一键隐藏真实项目名晒图不社死！
✅ 同时统计 Claude Code、Codex、Cursor、Gemini CLI、OpenCode、Cline

完全开源免费（MIT），链接放主页/评论区，评论区晒晒你们的 AI 账单小票！

#程序员日常 #AI编程 #ClaudeCode #Cursor #独立开发者 #开源项目 #效率工具 #年终总结 #GitHub神器
```

---

## 7. WeChat Moments (朋友圈) Short Templates (`1:1` Square Card)

**版本 A（幽默晒账单）**
```text
今年写了多少代码不知道，但给 AI 喂了 2.7 亿 Token 是实打实的🧾
好消息是 Prompt 缓存帮我省了 $437，四舍五入等于白赚。
用开源小工具 `npx -y github:lida408/tokenglass` 本地一键生成的，不联网不传数据，测完顺手出张小票。
```

**版本 B（极简极客风）**
```text
2026 AI Coding Wrapped 🧾
一行 `npx -y github:lida408/tokenglass`，本地扫描 Claude Code / Cursor / Codex 日志，100% 离线出年度账单。
开源项目，推荐给重度 AI 编程选手。
```

**版本 C（带隐私安全卖点）**
```text
终于有个不用填 API Key、也不上传日志的 AI Token 统计器了。
本地跑完自动出 365 天热力图 + 赛博小票，隐私模式一键藏项目名，舒服。
```

---

## 8. Post-Launch Viral Growth Flywheel

1. **Built-in Organic Watermark:** Every exported Share Studio card and terminal receipt subtly displays `npx -y github:lida408/tokenglass`, turning every screenshot shared on X, WeChat, or Xiaohongshu into a zero-friction acquisition funnel.
2. **GitHub Profile README Loop:** Developers embedding `tokenglass.svg` in their GitHub profile README link back to the TokenGlass repository, driving continuous passive stars.
3. **5-Minute Scanner PR Flywheel:** Every newly launched AI IDE or CLI triggers contributors to open a PR following `CONTRIBUTING.md` — each contributor organically shares support for their favorite tool with that tool's community.
4. **Live Static Demo Fallback:** Deploying `dist/web` on GitHub Pages eliminates the #1 star-conversion drop-off ("looks cool, I'll try it later" -> instant gratification in 1 click).
