# Recall

**Human-in-the-loop AI session memory. Nothing gets saved without your approval.**

Recall is a self-hosted, open-source memory system for Claude Code. At the end of every session, it presents a curated list of candidates — decisions, discoveries, gotchas, corrections — and lets you approve, edit, or decline each one before anything touches the database.

No auto-saves. No hallucination-amplifying noise. Just the memories you actually want.

---

## Why Recall

Most AI memory systems auto-save everything. That creates two problems:

1. **Low signal-to-noise** — every tool call becomes a "memory", burying the things that actually matter
2. **Hallucination risk** — stale or wrong auto-saved facts get retrieved and amplified in future sessions

Recall flips the model: Claude proposes, you decide.

---

## Features

- **Wrap workflow** — end-of-session review queue with approve / edit / decline per item
- **Session onboarding** — Claude asks scoping questions at session start to anchor retrieval
- **File-aware memory** — memories link to the files they touch; open a file, surface its history
- **Domain classification** — backend / frontend / api / db / ui-ux / infra and more
- **Confidence rating** — 1–3 scale so stale memories are surfaced with appropriate weight
- **Knowledge graph** — link related memories together
- **Beautiful dashboard** — timeline grouped by domain + repo, review queue, file explorer
- **Dual DB** — SQLite locally (zero config), Postgres for cloud/team use
- **Full Claude Code integration** — MCP server + hooks + skill, drop-in replacement

---

## Quick Start

```bash
# Install (requires Bun)
curl -fsSL https://raw.githubusercontent.com/omaremam/claude-recall/main/install.sh | bash

# First-time setup
recall setup

# Start the worker + MCP server
recall start

# Add to Claude Code — follow the integration guide
recall integrate
```

---

## How It Works

### 1. Session Start
When you open Claude Code, Recall injects your recent memories scoped to the current repo and branch. Claude asks 4 quick questions to anchor the session (goal, domain focus). Takes ~10 seconds.

### 2. During the Session
Nothing is saved automatically. Claude works normally.

### 3. Wrap
When you're done, say **"wrap"** or run `/wrap`.

Recall scans the conversation for memorable items and presents a review queue:

```
Memory Review
──────────────────────────────────────────────────────
[1] ⚖️ decision  "Use EXISTS subqueries over JOINs for multi-table OR search"
    Domain: backend, database
    Files: src/repositories/customer.py
    Why saving: Non-obvious choice with measurable perf impact
    → a (approve) / e (edit) / d (decline)

[2] 🔵 discovery  "Tortoise ORM doesn't support complex multi-table OR — use raw SQL"
    Domain: backend, database
    Files: src/repositories/customer.py
    Why saving: Non-obvious gotcha, not in docs
    → a / e / d
──────────────────────────────────────────────────────
Reply: e.g. "1a 2a" or "1e title: better title | 2d"
```

Only approved items reach the database.

### 4. Dashboard
Open `http://localhost:3001` to browse your memory timeline (grouped by domain and repo), manage the review queue, and explore memories by file.

---

## Architecture

```
recall/
├── packages/
│   ├── core/          # DB layer, schema, adapters (SQLite + Postgres)
│   ├── worker/        # HTTP API server (Bun + Hono)
│   ├── mcp/           # MCP server — recall_* tools for Claude Code
│   ├── dashboard/     # Next.js 15 dashboard
│   └── cli/           # `recall` CLI
├── integrations/
│   └── claude-code/
│       ├── skills/session-wrap/   # The wrap workflow skill
│       └── hooks.json             # SessionStart injection only
└── docs/
```

**Data lives at `~/.recall/`** — never inside the repo.

---

## Database

| Field | Description |
|---|---|
| `type` | decision / discovery / bugfix / feature / change / refactor |
| `domain` | backend / frontend / api / db / ui-ux / infra / security / ... |
| `narrative` | The "why" — always required |
| `files` | File paths touched (enables file-based retrieval) |
| `repo` | Git repo name |
| `git_branch` | Branch it was created on |
| `confidence` | 1=low / 2=medium / 3=high |
| `tags` | User-defined labels |
| `linked_memories` | IDs of related memories |
| `facts` | Bullet-point key facts |

---

## MCP Tools (Claude Code)

| Tool | Description |
|---|---|
| `recall_context` | Inject recent memories at session start |
| `recall_search` | Full-text search |
| `recall_by_file` | All memories for a specific file — no keyword guessing |
| `recall_by_tag` | Filter by tags |
| `recall_linked` | Get linked memories |
| `recall_add_pending` | Stage wrap candidates |
| `recall_approve` / `recall_decline` | Process review queue |

---

## Integration Guide

See [integrations/claude-code/README.md](integrations/claude-code/README.md) for the full Claude Code setup — MCP server, session-start hook, session-wrap skill, tool reference, and the complete session lifecycle.

---

## Stitch AI Design Prompt

Want to generate your own dashboard design? Use this prompt with [Google Stitch](https://stitch.withgoogle.com):

> Design a web dashboard called **Recall** — an AI session memory manager for developers. Dark mode default. Background: #0f0f11, sidebar: #161618, cards: #1c1c1f, accent: indigo #6366f1. Fixed sidebar with: Timeline, Review Queue (amber badge), File Explorer, Sessions, Search, Stats, Settings. Memory cards have colored left borders by type (decision=indigo, discovery=sky, bugfix=red, feature=violet, change=emerald, refactor=amber), confidence dots (●●●/●●○/●○○), and a footer row with repo name, branch chip, tag pills, file count. Review Queue is a split layout — list left, editable detail right, with Approve/Edit/Decline buttons and keyboard shortcuts A/E/D/J/K. File Explorer shows a repo tree with memory count badges per file. Think Linear meets Raycast — monospace for file paths and IDs, subtle dot-grid empty states, 2px hover lift on cards.

---

## Contributing

PRs welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

---

## License

MIT © [Omar Emam](https://github.com/omaremam)
