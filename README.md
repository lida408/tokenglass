<div align="center">

<h1>赛博修仙 · TokenGlass</h1>

<p>
  <strong>100% local-first AI token accounting, Song Dynasty Xuan-paper archival dashboard &amp; WeChat Moments 4 / 6 / 9-grid annual cards.</strong>
</p>

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2F6357?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D18.0.0-37566B?style=flat-square&logo=node.js&logoColor=white" alt="Node 18+" />
  <img src="https://img.shields.io/badge/runtime%20deps-0-B63B2E?style=flat-square" alt="Zero Runtime Dependencies" />
  <img src="https://img.shields.io/badge/privacy-100%25%20local--first-9E6C3B?style=flat-square" alt="100% Local-First Privacy" />
  <img src="https://img.shields.io/badge/i18n-EN%20%7C%20%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-43423E?style=flat-square" alt="Bilingual EN / 中文" />
</p>

<p>
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="#-quick-start">Quick Start</a> ·
  <a href="#-moments-4--6--9-grid-studio">Moments Studio</a> ·
  <a href="#-cyber-cultivation-ladder-1t-ascension">1T Ladder</a> ·
  <a href="#-offline-portable-html-snapshot">Offline HTML</a> ·
  <a href="#-supported-ai-tools--privacy">Tools &amp; Privacy</a> ·
  <a href="#-cli-reference">CLI</a>
</p>

<br />

<img src="docs/assets/dashboard-light.png" alt="TokenGlass Xuan-Paper Light Song Dynasty Dashboard (Demo Data)" width="100%" />

<sub><em>Warm Xuan-paper archival scroll (default light theme, built-in 365-day deterministic demo dataset). Zero SaaS boxes, zero Heiti clutter, zero data uploaded.</em></sub>

</div>

---

## Highlights

- **Song Dynasty Archival Aesthetic (`宣纸浅色` & `松烟深色`)** — Woodblock double borders, classical serif & Songti typography, tapered mineral ink-brush ranking bars, ink-dot 365-day calendar and 7×24 circadian rhythm matrix, plus instant EN / 中文 switching.
- **Moments 4 / 6 / 9-Grid Studio** — Compose 4, 6, or 9 Song-edition 1440×1440 square cards from **6 curated narrative scenes** (`年终六景`) and **24 total cards**; drag to reorder, customize the bottom-right colophon link live, hide dollar amounts or mask project names, and export a **single PNG**, a **numbered ZIP (`01`–`09`)**, or a **Ru-ware matted collage PNG**.
- **14 Local AI Tool Scanners + Opt-In Codex Account Sync** — Reads local logs from **Codex CLI/App** (including Zstd rollouts & opt-in `--codex-account`), **Antigravity** (including read-only SQLite DB recovery), **Claude Code**, **Cursor**, **Gemini CLI**, **OpenCode**, **Cline**, **Roo Code**, **OpenClaw**, **Windsurf**, **Aider**, **Qwen Code**, **Kimi CLI**, and **Trae / Trae CN**, backed by an incremental compressed cache (`--cache-dir`) and deterministic privacy masking (`--privacy`).
- **10,000 亿 (1T) Cyber Cultivation Ladder** — 12-realm progression from `Mortal` through `Body Integration (合体期 · 100B)` and `Tribulation (渡劫期 · 600B)` to `Ascension (飞升期 · 1T / 10,000亿)` and `Primordial Dao (鸿蒙道祖 · 5T)`.
- **Single-File Offline Portable HTML (`npm run snapshot`)** — Bundle sanitized local JSON snapshots into a strict-CSP, zero-network `.html` archive that opens directly in any browser without running a server.
- **Zero Runtime Dependencies & Strict Local Privacy** — `dependencies: {}` in `package.json`, zero native C++ addons, zero CDN/font requests, loopback `127.0.0.1` binding, and `--dry-run` pre-flight path inspection.

---

## ⚡ Quick Start

Requires **Node.js 18+** (Node 22.5+ enables built-in `node:sqlite` for SQLite-backed IDE stores without external binaries).

```bash
npx -y github:lida408/tokenglass               # Scan local AI logs & open Song Dynasty dashboard
npx -y github:lida408/tokenglass --demo        # Preview with deterministic 365-day sample data
npx -y github:lida408/tokenglass --dry-run     # Inspect exact read-only paths before reading any file
npx -y github:lida408/tokenglass receipt       # Print ANSI thermal receipt & 52-week Unicode heatmap
npx -y github:lida408/tokenglass export --format svg -o tokenglass.svg  # Standalone GitHub README card
```

> **Note:** The `tokenglass` name on npm belongs to an unrelated package — always run via `npx -y github:lida408/tokenglass` (or `git clone` below).

> **Static Web Demo (GitHub Pages):** This repository ships [`.github/workflows/deploy-demo.yml`](.github/workflows/deploy-demo.yml) (`VITE_STATIC_DEMO=true npm run build:web`) to publish a zero-backend interactive demo at `https://lida408.github.io/tokenglass/`.

---

## 🖼 Moments 4 / 6 / 9-Grid Studio

Built directly into the dashboard (**Moments / 朋友圈六景** tab): start from the 6 curated narrative cards — **Annual Volume**, **API Value & Cache Savings**, **Literary & Output Scale**, **Model Ranking**, **Active & Streak Days**, and **Year-End Finale** — or swap in any of **24 available 1440×1440 Song cards** (`4 / 6 / 9` grids, 3 ready-made sets, live bottom-right colophon link editor, and one-click Xuan-paper / Pine-soot, Hide Cost, and Privacy Mask switches).

<div align="center">
  <img src="docs/assets/moments-collage.png" alt="TokenGlass Exported 3x2 Song Dynasty Ru-Ware Matted Moments Collage (Demo Data)" width="100%" />
  <sub><em>Exported 3×2 Ru-ware celadon matted collage PNG (demo dataset, <code>github.com/lida408/tokenglass</code> colophon).</em></sub>
</div>

<br />

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/moments-studio.png" alt="TokenGlass Song Dynasty Moments 6-Grid Studio (Demo Data)" width="100%" />
      <br />
      <strong>Moments Studio</strong> — Drag-to-reorder 4 / 6 / 9 grids, 24 selectable cards, live colophon input, ZIP &amp; matted collage export
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/dashboard-dark.png" alt="TokenGlass Pine-Soot Dark Song Dynasty Dashboard (Demo Data)" width="100%" />
      <br />
      <strong>Pine-Soot Dark Scroll (松烟深色)</strong> — Full dark-mode archival theme with identical open typography &amp; mineral palette
    </td>
  </tr>
</table>

---

## ⛰ Cyber Cultivation Ladder (1T Ascension)

TokenGlass maps cumulative token volume onto a 12-realm **Cyber Cultivation (`赛博修仙`)** ladder shared across the Dashboard, Moments Cards, Terminal Receipt, and GitHub SVG Card:

| Lv | Realm (EN / 中文) | Title | Threshold |
| :-: | :--- | :--- | ---: |
| 1–4 | Mortal → Golden Core (`凡人境` → `金丹期`) | Silicon Spark → Context Adept | `0` → `500M` (`5亿`) |
| 5–7 | Nascent Soul → Void Refining (`元婴期` → `炼虚期`) | Cache Sovereign → Agent Swordmaster | `2B` → `30B` (`20亿` → `300亿`) |
| 8 | **Body Integration (`合体期`)** | Neural Overlord (`神经魔尊`) | **`100B` (`1,000亿`)** |
| 9 | **Mahayana (`大乘期`)** | Silicon Celestial (`硅基天尊`) | **`300B` (`3,000亿`)** |
| 10 | **Tribulation (`渡劫期`)** | Compute Patriarch (`算力圣祖`) | **`600B` (`6,000亿`)** |
| 11 | **Ascension (`飞升期`)** | Cyber Immortal (`赛博真仙`) | **`1T` (`10,000亿`)** |
| 12 | **Primordial Dao (`鸿蒙道祖`)** | Genesis Architect (`硅基创世神`) | **`5T` (`50,000亿`)** |

---

## 📦 Offline Portable HTML Snapshot

Create a completely self-contained, privacy-masked HTML report that works offline forever (enforced by `Content-Security-Policy: default-src 'none'; connect-src 'none'`):

```bash
# 1. Export one or more local snapshots as privacy-masked JSON
npx -y github:lida408/tokenglass export --format json --range all --privacy -o all.json
npx -y github:lida408/tokenglass export --format json --range year --privacy -o year.json

# 2. Bundle into a single offline HTML file (includes Overview + Moments Studio)
npm run build
npm run snapshot -- -o tokenglass-report.html all.json year.json
```

---

## 🧾 Terminal Receipt & GitHub Profile SVG

Print a 76-column ANSI thermal receipt + 52-week Unicode heatmap (`·░▒▓█`) directly in your terminal, or export a self-contained zero-external-font SVG card for your GitHub Profile README:

```bash
npx -y github:lida408/tokenglass receipt --privacy --lang en
npx -y github:lida408/tokenglass export --format svg --handle "@yourhandle" --privacy -o tokenglass.svg
```

```markdown
<a href="https://github.com/lida408/tokenglass">
  <img src="./tokenglass.svg" alt="My AI Coding Token Stats — TokenGlass" width="840" />
</a>
```

<details>
<summary><strong>Preview Terminal Receipt &amp; GitHub Profile SVG Card</strong></summary>
<br />
<div align="center">
  <img src="docs/assets/terminal-receipt.png" alt="TokenGlass CLI ANSI Terminal Receipt and 52-Week Unicode Heatmap" width="88%" />
  <br /><br />
  <img src="docs/assets/github-card-demo.svg" alt="TokenGlass Standalone GitHub Profile README SVG Card" width="840" />
</div>
</details>

---

## 🔒 Supported AI Tools & Privacy

<div align="center">
  <img src="docs/assets/architecture.svg" alt="TokenGlass Local-First Privacy Architecture Diagram" width="100%" />
</div>

- **Strict Metadata Whitelist:** Scanners read **only** timestamps, model identifiers, session/request IDs, numeric token counters (`input`, `output`, `cache_read`, `cache_write`), and sanitized directory basenames. **Prompts, replies, source code, `.env`, `auth.json`, and credentials are never read or stored.**
- **Offline by Default:** Zero outbound network calls, zero telemetry, zero API keys, and strict `127.0.0.1` loopback binding. Opt-in `--codex-account` only calls your already-signed-in local Codex CLI (`account/usage/read`) for aggregate totals and never uploads local logs.
- **Built-In Privacy Mode (`--privacy`):** Replaces repository names with deterministic aliases (`project-alpha`, `project-beta`, …) and redacts home directory paths.

| AI Tool | Local Log Paths Scanned | Parsing Method | Status |
| :--- | :--- | :--- | :---: |
| **Codex CLI / App** | `~/.codex/sessions`, `archived_sessions`, `~/.codex/sqlite` *(+ `--codex-dir`, opt-in `--codex-account`)* | Streaming JSONL + Zstd rollouts + read-only SQLite | ✅ Full |
| **Antigravity** | `~/.gemini/antigravity/{usage,metrics,brain,conversations}`, `~/.gemini/antigravity-cli/**` | JSON / JSONL + read-only SQLite DB recovery (`node:sqlite`) | ✅ Full |
| **Claude Code** | `~/.claude/projects/**/*.jsonl`, `~/.claude-magpie-desktop/projects`, `~/.config/claude/projects` | Streaming JSONL | ✅ Full |
| **Cursor** | `Cursor/User/globalStorage/state.vscdb` *(macOS / Linux / Windows)* | Read-only `node:sqlite` / `sqlite3` | ✅ Full |
| **Gemini CLI** | `~/.gemini/tmp/**/*.json`, `~/.gemini/history/**/*.json` | JSON session parser | ✅ Full |
| **OpenCode** | `~/.local/share/opencode/**`, `$XDG_DATA_HOME/opencode/**`, `~/.opencode/**` | JSON session parser | ✅ Full |
| **Cline & Roo Code** | VS Code / Cursor / VSCodium / Windsurf / Trae `globalStorage` | Task & UI metadata JSON | ✅ Full |
| **OpenClaw** | `~/.openclaw/agents/**/sessions/*.jsonl*` | Streaming JSONL | ✅ Full |
| **Windsurf / Aider / Qwen Code / Kimi CLI / Trae** | Standard local tool telemetry directories | Read-only JSON / JSONL | 🧪 Best-Effort |

> Want another AI tool supported? **[Request a scanner](.github/ISSUE_TEMPLATE/new-scanner.md)** or **[add one in 5 minutes](CONTRIBUTING.md#add-a-new-ai-tool-scanner-in-5-minutes)**.

---

## 🛠 CLI Reference

### Commands

| Command | Description |
| :--- | :--- |
| `npx -y github:lida408/tokenglass` | Scan local AI logs, print compact summary, and launch local dashboard (`127.0.0.1:4173`) |
| `npx -y github:lida408/tokenglass receipt` | Print screenshot-ready ANSI terminal receipt & 52-week Unicode heatmap |
| `npx -y github:lida408/tokenglass export` | Export standalone GitHub README card (`svg`), sanitized snapshot (`json`), or table (`md`) |

### Options

| Flag | Default | Description |
| :--- | :--- | :--- |
| `--demo` | `false` | Use deterministic 365-day sample dataset (touches zero local files) |
| `--dry-run` | `false` | Print exact read-only paths that would be checked and exit |
| `-r, --range <range>` | `year` | Window: `today`, `7d`, `30d`, `90d`, `year`, `all` |
| `--tool <id>` | all | Filter report to a single tool (e.g. `codex`, `claude-code`, `antigravity`) |
| `--calendar <zone>` | `local` | Calendar boundary: `local`, `UTC`, or `Asia/Shanghai` |
| `--privacy` | `false` | Mask project names (`project-alpha`, …) and redact home paths |
| `--hide-cost` | `false` | Hide estimated USD spend while preserving token & cache metrics |
| `--cache-dir <path>` | — | Incremental compressed scan cache for unchanged logs |
| `--extra-dir <dir>` | — | Additional read-only archive folder (repeatable) |
| `--codex-dir <dir>` | — | Additional Codex-only archive root (repeatable) |
| `--codex-account` | `false` | Opt-in sync of signed-in Codex account aggregate totals via local Codex CLI |
| `--local-only` | `false` | Disable account sync and ignore any cached account readings |
| `-t, --terminal` | `false` | Print ANSI receipt to stdout and exit without starting server |
| `--handle <name>` | — | Display handle on receipts & Share Studio / SVG cards |
| `--theme <theme>` | `dark` | Theme for CLI/SVG export or initial web launch: `light` or `dark` |
| `--lang <lang>` | `en` | Language: `en` or `zh` |
| `-f, --format <fmt>` | `svg` | Export format for `export`: `svg`, `json`, or `md` |
| `-o, --out <path>` | stdout | Output file path for `export` |
| `-p, --port <port>` | `4173` | Local loopback dashboard port |
| `--no-open` / `--no-color` | — | Skip auto-opening browser / disable ANSI terminal colors |

---

## 🤝 Contributing & Development

```bash
git clone https://github.com/lida408/tokenglass.git
cd tokenglass
npm install
npm run typecheck && npm test && npm run build
```

- **[Contributing Guide & 5-Minute Scanner Tutorial](CONTRIBUTING.md)**
- **[Request a New AI Tool Scanner](.github/ISSUE_TEMPLATE/new-scanner.md)**
- **[Report a Bug](.github/ISSUE_TEMPLATE/bug_report.md)**
- **[Launch & Social Sharing Kit](docs/LAUNCH_KIT.md)**

---

## 📄 License

Released under the [MIT License](LICENSE).
