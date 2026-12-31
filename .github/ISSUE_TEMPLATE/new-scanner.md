---
name: New AI Tool Scanner Request
about: Request support for a new local AI coding tool or IDE log format
title: "[Scanner]: Add support for <Tool Name>"
labels: enhancement, scanner
assignees: ""
---

## Tool Details

- **Tool / IDE Name:** (e.g. Zed AI, Continue.dev, Goose, Augment, JetBrains AI)
- **Website / Repo:**
- **Log Format:** `JSONL` / `JSON` / `SQLite` / `Other`

## Local Storage Paths

Where does this tool store usage metadata locally?

- **macOS:** (e.g. `~/Library/Application Support/...` or `~/.tool/...`)
- **Linux:** (e.g. `~/.local/share/...` or `~/.config/...`)
- **Windows:** (e.g. `%APPDATA%\...`)

## Redacted Sample Log Entry

> **Privacy Reminder:** NEVER paste real prompts, assistant responses, source code, file paths containing secrets, or API keys. Replace all text values with `"[REDACTED]"` and keep **only** the timestamp, model name, session/request ID, and token usage fields.

```json
{
  "timestamp": "2026-01-15T14:22:10Z",
  "model": "claude-sonnet-4-5",
  "usage": {
    "input_tokens": 1240,
    "output_tokens": 410,
    "cache_read_input_tokens": 18200
  }
}
```

## Contribution

- [ ] I would like to submit a PR for this scanner (see [CONTRIBUTING.md](../../CONTRIBUTING.md) for the 5-minute guide!)
- [ ] I am happy to help test a PR on my machine
