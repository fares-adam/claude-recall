# Claude Code Integration

This integration connects Claude Code to Recall, giving Claude persistent memory across sessions via MCP tools and a session-start hook.

## Prerequisites

- Recall installed and running: `recall start`
- Claude Code installed

## Setup

### 1. Add the MCP server

Open `~/.claude/settings.json` and add the `recall` server under `mcpServers`:

```json
{
  "mcpServers": {
    "recall": {
      "command": "recall",
      "args": ["mcp"],
      "env": {}
    }
  }
}
```

This exposes the following tools inside Claude Code sessions:
- `recall_search` — search memories by keyword, domain, or repo
- `recall_by_file` — retrieve memories associated with a specific file
- `recall_add_pending` — stage a memory candidate for review
- `recall_approve` — approve and save a staged candidate
- `recall_decline` — decline a staged candidate

### 2. Add the session-start hook

Add the following under `hooks` in `~/.claude/settings.json`:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|clear|compact",
        "hooks": [
          {
            "type": "command",
            "command": "recall hook session-start",
            "timeout": 30
          }
        ]
      }
    ]
  }
}
```

Or run `recall integrate` to apply both the MCP server and hook automatically.

### 3. Verify

Start a new Claude Code session. Claude will greet you with onboarding questions and inject relevant memories for the current repo and branch.

## Session start

When a session starts, `recall hook session-start` runs automatically. It:

1. Detects the current git repo and branch from the working directory
2. Retrieves recent memories scoped to that repo and branch
3. Injects them as context at the top of the session

Claude will ask a short set of onboarding questions to orient itself:

- What are we working on today?
- Any constraints or decisions from previous sessions I should know about?

Memories from previous sessions are surfaced automatically — you do not need to re-explain recurring patterns or past decisions.

## Ending a session

When you are done, say any of the following:

- `wrap`
- `done`
- `finish`
- `end session`
- `/wrap`

Claude will run the session-wrap skill: scan the conversation for durable knowledge, stage candidates, and present a review queue. Nothing is written until you explicitly approve each item.

## File-scoped memory

Claude automatically checks for memories associated with files you are working on. When you open or edit a file, Claude can call `recall_by_file` with that path to surface any relevant past decisions, gotchas, or context tied to that file.

You can also ask directly: "Do you have any memories for this file?"

## Design principles

- **Human in the loop.** No memory is written without your explicit approval.
- **One fact per memory.** Memories are atomic — each captures a single decision or discovery with a clear reason.
- **Repo and branch scoped.** Memories are indexed by repo and branch, so context from one project does not bleed into another.
