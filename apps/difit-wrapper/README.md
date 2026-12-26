# `dif`: review a diff in difit as a live conversation with an LLM

`dif` is a Rust TUI in `apps/difit-wrapper/` that wraps
[difit](https://github.com/yoshiko-pg/difit). Run it from the repo root with
`pnpm diff-review` (or source `apps/difit-wrapper/dif` for a global `dif`
command). It opens a two-pane terminal shell:

- **Left: difit:** the server log, diff guide, and test plan. The browser
  shell shows the live diff, navigation, and review threads.
- **Right: LLM:** Claude by default, or Codex with `--codex` or `-cx`.

```sh
dif                  # first available: develop, origin/develop, main, origin/main (else main)
dif <branch>         # vs <branch>
dif .                # uncommitted worktree changes
dif staged           # staged changes
dif working          # unstaged working tree changes
dif <branch> --codex # use Codex instead of Claude
dif <branch> -cx     # short alias for --codex
```

| Key | Action |
| --- | --- |
| `Alt+H` | focus the difit log pane |
| `Alt+L` | focus the LLM pane |
| `Ctrl+P` | open the command palette (e.g. "Refresh diff") |
| `Ctrl+Q` | quit |

## How it works

The browser opens immediately and the LLM pane starts idle. If a prepared
guide is missing, the launch modal offers Prepare, Critique, and Not now.

Shared files live in
`$XDG_STATE_HOME/ava-review/<repo-key>/<branch-key>/<scope-key>/`. If the
state environment variable is relative or unset, the root is
`$HOME/.local/state/ava-review/`. Sessions, held comments, and GitHub PR
content stay inside that review's private `.difit-wrapper/` directory.

The wrapper's LLM commands are configured per repository under
`${XDG_CONFIG_HOME:-$HOME/.config}/difit-wrapper/`. See the
[configuration guide](docs/config.md) for the path and migration steps.

The poller reconciles browser comments with `threads.json`, while browser
viewed marks are saved in `viewed.json`. Other tools can update those files
and the browser reflects the changes live. The sidebar reads guide groups
from `guide.json` and derives badges from current review state.

See [docs/](docs/). Start with [docs/architecture.md](docs/architecture.md)
and [docs/integrations.md](docs/integrations.md). Agent contributors: read
[AGENTS.md](AGENTS.md) first.

## Build / test

`run.sh` (invoked by `pnpm diff-review` and the `dif` zsh wrapper) compiles
`target/release/dif` from source via Cargo whenever `Cargo.toml`, `Cargo.lock`,
or any file under `src/` changes. You can also build, lint, and test directly:

```sh
cargo build --release   # produces target/release/dif
cargo fmt --check       # formatting check
cargo clippy --all-targets -- -D warnings
cargo test              # full suite
```

## Review skills

`review-prep` creates or updates the guide and companion artifacts.
`review-critique` records findings. `review-respond` answers open threads.
The skills write shared files using the review protocol. `dif` prompts
the selected skill with the comparison and relevant thread IDs, then
displays its updates.
