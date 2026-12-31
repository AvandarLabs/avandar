# Configuration

`dif` keeps one configuration file per repository, outside the repository:

```text
${XDG_CONFIG_HOME:-$HOME/.config}/difit-wrapper/<repo-key>/dif.config.json
```

Shared review files and session IDs are stored in the XDG review directory
(see [data-model.md](data-model.md)).

## Location

- `XDG_CONFIG_HOME` counts only when it is set, non-empty, and an absolute
  path. A relative or empty value is ignored and `$HOME/.config` is used.
  The fallback requires an absolute, non-empty `HOME`. Without one,
  `dif config` reports an error and the viewer launches with default commands.
- `<repo-key>` is the review state's repository key: `<owner>/<repo>` in
  lowercase when `origin` names one, as in
  `difit-wrapper/avandarlabs/avandar/dif.config.json`, and otherwise
  `_local/<dir-slug>-<hash8>` from the repository's common Git directory.
- One file serves every worktree and clone of a repository, so one
  `dif config set` applies to all of them. Clones of the same
  `<owner>/<repo>` on different hosts also share it, because the key omits
  the host.
- `dif config set` creates `difit-wrapper/` and each key directory with mode
  `0700` and writes the file with mode `0600` through a temporary file and
  an atomic rename. A missing `$XDG_CONFIG_HOME` or `~/.config` is created
  with its default mode plus owner access. An owner-only sibling lock
  serializes updates from different worktrees.
- A missing, unreadable, or unparsable file loads as the defaults. `set` on
  an unparsable file replaces it with a document holding only the value
  being set. If `set` cannot read the file after preparing the directory,
  it reports an error and leaves the file in place.

Manage it through the CLI:

```sh
pnpm diff-review config
pnpm diff-review config get claude_cmd
pnpm diff-review config set claude_cmd="claude"
pnpm diff-review config set codex_cmd="codex"
```

`dif config` (the same as `dif config list`) prints the resolved file path
above the values, whether or not the file exists yet. `dif config` must run
inside a Git repository.

If `config set` receives a name without `=value`, it prompts once on
`/dev/tty`, matching the terminal experience used by `brain config set`.

## Schema

| Name | Default | Purpose |
| --- | --- | --- |
| `claude_cmd` | `claude` | Base command for Claude. `dif` appends `--resume <id>` or `--session-id <id>` and the optional prompt. |
| `codex_cmd` | `codex` | Base command for Codex. `dif` appends Codex-compatible args, such as `resume <id>` when a saved id exists, plus the optional prompt. |

Launches default to Claude. Pass `--codex` or `-cx` to run the right pane with
Codex instead:

```sh
pnpm diff-review develop --codex
pnpm diff-review develop -cx
```

## Command registry

The global command palette (`Ctrl+P`, see
[features.md](features.md#command-palette)) is backed by an **in-code registry**
rather than an editable file: the flat, ordered table `PALETTE_COMMANDS` in
`src/tui/palette.rs`. Each entry is a `PaletteCommand { label, action }`, and
each `PaletteAction` variant is dispatched by `App::execute_palette_action`
(`src/tui/app/mod.rs`).

The registry has seven entries. The direct shortcuts cover "Refresh diff" → `PaletteAction::RestartDifit`
(`Ctrl+R`), "Regenerate diff guide" → `PaletteAction::RegenerateGuide`
(`Ctrl+G`), "Open diff in browser" → `PaletteAction::OpenInBrowser`
(`Ctrl+O`), "New LLM session" → `PaletteAction::NewLlmSession`
(`Ctrl+N`), and "Resync with GitHub" → `PaletteAction::ResyncGithub`
(`Ctrl+S`), each shown with its direct key as a dimmed
`[^R]` / `[^G]` / `[^O]` / `[^N]` / `[^S]` hint on its row (`palette::shortcut_for`). **Critique the diff** is available
in the palette. Adding a command is three edits: add a
`PaletteAction` variant, add a row to `PALETTE_COMMANDS`, and handle the variant
in `execute_palette_action`; add a `shortcut_for` arm if it also gets a direct
key (and the dimmed hint then renders automatically; keep it current with the
key, per the shortcut-label rule in `AGENTS.md`). The 1-based number shown next
to a command is its position in the table.

**Select text** starts keyboard selection in the focused pane.

## Derived runtime values

Everything else is derived at runtime:

- the comparison key from the CLI argument (or the first available of `develop`, `origin/develop`, `main`, and `origin/main`, or `main` if none exist),
- the preferred ports and review paths from the repository, branch, and scope (see [data-model.md](data-model.md)),
- the commit policy from the comparison key (see
  [integrations.md](integrations.md#commit-policy-by-comparison)).

The private review directory holds saved IDs in `claude-session` and
`codex-session` when available.

## Moving from the repository config

`dif` no longer reads `.difit/dif.config.json`. Until you copy your values,
it uses the defaults `claude` and `codex`. From the worktree that held your
settings:

```sh
cat .difit/dif.config.json
pnpm diff-review config set claude_cmd="<your claude_cmd value>"
pnpm diff-review config set codex_cmd="<your codex_cmd value>"
pnpm diff-review config
```

The last command shows the values and the new file path. One `set` now covers
every worktree of the repository. Nothing reads `.difit/` anymore. Once you
have copied anything you want to keep, such as walkthrough PDFs under
`.difit/pdfs/`, you may delete it from the worktree root with `rm -rf .difit`.
