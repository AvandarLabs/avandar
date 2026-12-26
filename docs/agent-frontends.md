# Agent frontends

This repo supports five agent frontends: Claude Code, Codex, Cursor,
Antigravity (`agy`), and Muse Code (`muse`). Each one gets every skill, every
`AGENTS.md`, and the same hooks. The list lives in
`scripts/agent-frontends/agent-frontends.json`, which every sync script reads,
so supporting another frontend starts with one new entry there.

## How each frontend reads skills, rules, and hooks

| Frontend | Project skills | Rules (`AGENTS.md`) | Project hooks |
| --- | --- | --- | --- |
| Claude Code | `.claude/skills/` | Reads `CLAUDE.md`, so each `AGENTS.md` has a sibling `CLAUDE.md` symlink. Nested files load when Claude reads files in that directory. | `.claude/settings.json`: `SessionStart`, `PostToolBatch` |
| Codex | `.agents/skills/` | Reads `AGENTS.md` natively, from the Git root down to the working directory. | `.codex/hooks.json`: `SessionStart`, `PostToolUse` |
| Cursor | `.agents/skills/` (also reads `.cursor/skills/` and `.claude/skills/`) | Reads `AGENTS.md` natively, in the root and in subdirectories. | `.cursor/hooks.json`: `postToolUse`. Session start comes from `.claude/settings.json` (see below). |
| Antigravity | `.agents/skills/` | Reads `AGENTS.md` natively, from the working directory up to the repo root. | `.agents/hooks.json`, under the named hook `avandar`: `SessionStart`, `PostToolUse`, `PostInvocation` |
| Muse Code | `.agents/skills/` (also reads `.claude/skills/`) | Reads `AGENTS.md` natively in its workspace root, which is the directory it was launched in. | `.muse/hooks.json`: `SessionStart`, `PostToolBatch` |

## The three commands

- `pnpm skills:update` refreshes third-party skills (`npx skills` from
  `skills-lock.json`, and `npx impeccable install`), links `agent-skills/`,
  then runs both syncs below. It hits the network. Run it after changing
  `skills-lock.json` or the frontend list.
- `pnpm agent-rules:sync` finds every `AGENTS.md` (tracked, or new and not
  ignored) and creates the sibling links that a frontend needs. Only Claude
  Code needs one today. Run it after adding an `AGENTS.md`.
- `pnpm agent-hooks:sync` renders `scripts/agent-frontends/agent-hooks.json`
  into each frontend's hook config. Run it after editing that file.
- Both syncs accept `--check`, which writes nothing and exits 1 on drift.
  Run bare in a terminal, they ask whether to only check.

## Skills

- Third-party skills install into `.agents/skills/` and are symlinked into
  `.claude/skills/` by `npx skills`. Muse Code is not a `npx skills` agent,
  but it reads `.agents/skills/` anyway.
- Skills under `agent-skills/` are linked into `.claude/skills/` and
  `.agents/skills/` by `./agent-skills/symlink-skills-dirs.sh`. Run it after
  adding, removing, or renaming a skill under `agent-skills/`.
- `impeccable` is installed per provider (`claude`, `codex`, `cursor`) because
  the installer writes a provider-specific copy and hook. Antigravity and Muse
  Code read the `.agents/skills/impeccable` copy.

## Hooks

`agent-hooks.json` defines two groups. `sessionStart` installs dependencies,
installs ngrok, and bootstraps cloud env files. `afterFileEdits` runs
`scripts/agent-frontends/hooks/react-doctor.mjs`, which scans changed files
and feeds findings back to the agent. `{projectRoot}` in a command resolves
per frontend: `$CLAUDE_PROJECT_DIR` for Claude Code, `$CURSOR_PROJECT_DIR` for
Cursor, and `$(git rev-parse --show-toplevel)` for the rest.

- Generated commands end with `# avandar-agent-hooks:<id>`. The sync replaces
  only those handlers, so entries written by other tools (the impeccable
  installer in `.codex/hooks.json` and `.cursor/hooks.json`) are kept. In
  `.agents/hooks.json` the sync owns only the `avandar` named hook.
- Claude Code and Muse Code run the React Doctor check once per batch of tool
  calls (`PostToolBatch`). Codex and Cursor have no batch event, so it runs
  after each edit tool call. Antigravity's `PostToolUse` cannot add context,
  so it only marks the conversation as edited, and `PostInvocation` (after
  the model's tool calls finish) runs the scan and injects a system message.
- Antigravity requires JSON on stdout from every hook, so its session start
  commands are wrapped to print `{}`.
- Cursor imports hooks from `.claude/settings.json` when Settings, Agents,
  Third-Party Imports is on (the default), and it runs every matching hook
  from every source. Its session start therefore comes from the Claude
  config, and the sync does not repeat it in `.cursor/hooks.json`, which
  would run `pnpm install` twice at once. Cursor does not map Claude's
  `PostToolBatch`, so the React Doctor check lives in `.cursor/hooks.json`.
- Codex and Muse Code load project hooks only in a trusted project. Codex
  also asks you to review new project hooks before they run.

## Known gaps

- Muse Code runs the `PostToolBatch` hook with the same payload as Claude
  Code, but in headless `muse exec` runs its `additionalContext` output did
  not reach the model. The scan runs, and its findings may not be shown.
- Codex, Antigravity, and Muse Code load a nested `AGENTS.md` only when they
  run in or below its directory. None of them has a project-level setting to
  load nested rules for files elsewhere, so there is no file to generate.
- A frontend that reads a skill from more than one directory (Cursor and
  Muse Code read both `.agents/skills/` and `.claude/skills/`) sees the same
  skill twice. Muse Code keeps one and reports the other as shadowed.
