# Removing the obsolete `diff-review` skill and moving viewer settings out of `.difit/`

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>80</td><td>Insertions (+)</td><td>1,166</td></tr>
> <tr><td>Added</td><td>4</td><td>Deletions (-)</td><td>6,897</td></tr>
> <tr><td>Deleted</td><td>56</td><td>Net change</td><td>-5,731</td></tr>
> </table>

</small>

## 1. Purpose

Avandar had two review systems with nearly the same name. The `pnpm diff-review` command opened the current local diff viewer<sup>G4</sup>, while the retired `diff-review` agent skill still sat beside its three replacements and the viewer still kept launcher settings<sup>G5</sup> inside each worktree's `.difit/` directory. A developer moving between worktrees could therefore see different Claude or Codex commands, invoke the obsolete skill<sup>G2</sup> from habit, and receive a notice about legacy transcript state<sup>G6</sup> that the current viewer did not use.

This change:

- Stores the Claude and Codex launch commands outside the repository in one configuration file shared by linked worktrees and by clones that resolve to the same origin-based repository key<sup>G7</sup> (§4).
- Stops the viewer from checking `.difit/` for old review transcripts or printing a migration notice about them (§5).
- Removes the obsolete skill<sup>G2</sup> while keeping the viewer command, migration instructions, and ignore rules that keep leftover `.difit/` files out of commits and container builds (§6).

## 2. Background technical context

```text
apps/difit-wrapper/                       (changed)
└── src/
    ├── config/                         (new)
    ├── protocol/                       (changed)
    ├── tui/startup/                    (changed)
    └── viewer_state/                   (changed)
agent-skills/public-skills/skills/        (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `apps/difit-wrapper` | The Rust application behind `pnpm diff-review`. It opens the local diff viewer<sup>G4</sup> and the selected Claude or Codex process. |
| `config` | Stores the Claude and Codex launch commands. Config actions and viewer startup read the same repository-specific file. |
| `protocol` | Defines paths and safe writes for review files shared by the viewer and current review skills. Config reuses its repository identifier, owner-only writer, and file lock. |
| `tui/startup` | Resolves the repository, comparison, saved review, launcher command<sup>G5</sup>, and ports before the terminal interface starts. |
| `viewer_state` | Manages files and notices for a running viewer session. This change removes its last check for the retired repository-local review files. |
| `agent-skills/public-skills/skills` | The repository source for agent skills linked into each supported agent frontend<sup>G1</sup>, including the three current review skills. |

</small>

## 3. Shape of the solution

The change separates three names that previously overlapped. `pnpm diff-review` remains the command that opens the `dif` viewer. `review-prep`, `review-critique`, and `review-respond` remain the agent skills that prepare, review, and answer comments. The deleted `diff-review` skill is the obsolete combined implementation.

The viewer already derives one repository key<sup>G7</sup> to locate the current review files outside the repository. It now uses that same key to locate the Claude and Codex command file under the per-user config directory. Startup derives both locations before loading the selected command. It never reads `.difit/`, while `.gitignore` and `.dockerignore` continue to exclude leftover `.difit/` directories from commits and container build contexts.

```mermaid
flowchart TD
  Git["Git origin and common Git directory"] -->|"derive one repository key"| Key["Repository identity"]
  Env["XDG_CONFIG_HOME or absolute HOME"] -->|"select config root"| Root["difit-wrapper config root"]
  Key -->|"choose repository directory"| File["dif.config.json"]
  Root --> File
  File -->|"load claude_cmd or codex_cmd"| Viewer["pnpm diff-review viewer launch"]
  Skills["review-prep,<br/>review-critique,<br/>review-respond"] -->|"prepare and discuss the diff"| Review["XDG review state"]
  Viewer -->|"display the same review"| Review
  Legacy["Leftover .difit directory"] -. "ignored, never read" .-> Guard["Git and build-context guards"]
```

> *The viewer command and current review skills remain. Only the combined legacy skill and the viewer's dependency on repository-local legacy state are removed.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **`XDG_CONFIG_HOME`; `HOME`** | Environment variables that select the per-user config root. |
> | **`difit-wrapper`; `pnpm diff-review`** | The Rust viewer application and the repository command that opens it. |
> | **`dif.config.json`; `claude_cmd`; `codex_cmd`** | The repository-specific config file and its two launcher-command keys. |
> | **`review-prep`; `review-critique`; `review-respond`** | The current agent skills for preparing, reviewing, and responding to a diff. |
> | **XDG review state<sup>G9</sup>** | The current review files stored outside the repository for one comparison. |
> | **`.difit/`** | The retired worktree-local directory that remains ignored but is no longer read. |

Reviewed source `82be2223e63742378232c434e9607d75eb3d3782`, compared from merge base `cf5447e1f820e4994422474a5c03fc10b0336a74`.

## 4. Linked worktrees share a launcher-command config file; clones share it when their origins produce the same repository key

This strand moves the viewer's launcher commands<sup>G5</sup> without changing their schema or defaults. The stored JSON still contains `claude_cmd` and `codex_cmd`. Its address changes from `.difit/dif.config.json` under one worktree to `${XDG_CONFIG_HOME:-$HOME/.config}/difit-wrapper/<repo-key>/dif.config.json`.

### 4.1 The per-user config directory and Git repository select the shared launcher-command file

`ConfigEnv` accepts an absolute, non-empty `XDG_CONFIG_HOME`. An empty or relative value falls back to an absolute `HOME`, followed by `.config/difit-wrapper`. If neither input can produce an absolute root, config commands return an error.

**File: `apps/difit-wrapper/src/config/location.rs`**

```rust {2-10}
pub fn resolve_config_root(environment: &ConfigEnv) -> Result<PathBuf> {
    let root = match environment.xdg_config_home.as_deref() {
        Some(value) if !value.is_empty() && Path::new(value).is_absolute() => {
            Path::new(value).join(CONFIG_NAMESPACE)
        }
        _ if environment.home.is_absolute() => {
            environment.home.join(".config").join(CONFIG_NAMESPACE)
        }
        _ => bail!("HOME must be absolute when XDG_CONFIG_HOME is unset or relative"),
    };
    Ok(normalize_path_spelling(&root))
}
```

Viewer startup handles the same location error separately from `dif config`:

**File: `apps/difit-wrapper/src/tui/startup/mod.rs`**

```rust {2-6}
fn launch_config(paths: &ReviewPaths, environment: &ConfigEnv) -> DifConfig {
    ConfigLocation::for_repo_key(environment, &paths.repo_key).map_or_else(
        |_| DifConfig::default(),
        |location| DifConfig::load(&location.file),
    )
}
```

The command-line config actions return the location error, while viewer startup uses `DifConfig::default()`, so an environment problem does not prevent the diff from opening.

The repository directory inside the config path uses the same `build_repo_key` function that chooses the directory for current review files. A parseable origin such as `git@github.com:AvandarLabs/avandar.git` becomes `avandarlabs/avandar`. Without a parseable origin, the canonical common Git directory<sup>G3</sup> produces `_local/<slug>-<hash>`. Linked worktrees point to the same common directory, so they select the same fallback key.

For example, `XDG_CONFIG_HOME=/tmp/config` and the Avandar origin produce:

```text
/tmp/config/difit-wrapper/avandarlabs/avandar/dif.config.json
```

Changing worktrees leaves the origin URL and common Git directory<sup>G3</sup> unchanged, so every worktree selects the same config file. Changing repositories changes the repository key<sup>G7</sup>. A different clone of the same `owner/repo` on the same host intentionally selects the same file.

### 4.2 Updating one launcher command preserves other JSON keys and serializes concurrent writes

The config module uses the review protocol<sup>G8</sup> helpers that create owner-only directories, acquire a file lock, and replace a file atomically. `set` creates the namespace and repository directories with owner-only permissions, acquires the sibling lock, rereads the current JSON object, changes one known key, and atomically writes a pretty-printed file with one trailing newline. The final config file has mode `0600`; directories created below the config root are mode `0700`.

**File: `apps/difit-wrapper/src/config/mod.rs`**

```rust {3-10}
pub fn set(location: &ConfigLocation, name: &str, value: &str) -> Result<()> {
    ...
    let directory = location.directory();
    fs_secure::ensure_secure_dir(&location.root, directory)
        .with_context(|| format!("could not create {}", directory.display()))?;
    let lock_path = lock::lock_path_for(&location.file);
    let _config_lock = lock::acquire(&lock_path, &LockOptions::default())?;
    let mut map = load_map(&location.file)?;
    map.insert(name, Value::from(value.trim()));
    save_map(location, &map)
}
```

The locked reread prevents two worktrees from silently overwriting each other's different keys. Unknown keys survive because updates operate on the JSON object rather than serializing only `DifConfig`. A missing file starts from an empty object. A readable but malformed file also becomes an empty object, preserving the prior behavior. An existing file that cannot be read produces an error and remains in place.

### 4.3 `dif config` prints the same file that viewer startup reads

`dif config`, which is also `dif config list`, prints the resolved file before the two settings. `get` and `set` use the same `ConfigLocation`, and TUI startup loads `DifConfig` from its `file` field. The path printed by `dif config` is therefore the exact file that the next viewer launch will read, not a separately documented path that can drift from the implementation.

```text
config file: <config-root>/<repo-key>/dif.config.json
var name    value   description
claude_cmd  claude  Command used for Claude; dif appends --resume/--session-id.
codex_cmd   codex   Command used for Codex; dif appends Codex-compatible args.
```

The visible command name stays `pnpm diff-review`. Only the file behind its `config` subcommand moves.

## 5. The viewer no longer checks `.difit/` for old review transcripts

This strand removes the last runtime access to `.difit/`. Before this change, launch code built a legacy transcript path, checked whether it existed, and printed a migration notice. Since the earlier wrapper migration, the viewer and current review skills have exchanged review files and viewed state only through the per-user review directory. The notice referred to old `.difit/` transcripts that the current viewer could neither display nor import.

The `viewer_state::legacy` module and its export are deleted. `App::log_launch_notices` now reports only active launch conditions: disabled XDG<sup>G10</sup> review storage and GitHub load notices. `RuntimeMeta` records the running process, ports, shell URL, comparison, and start time. Its documentation no longer mentions transcript paths or other fields from the removed `.difit/` check.

No automatic import replaces the notice. Repository-local config values can differ between worktrees, and `.difit/` can also contain walkthrough PDFs or old conversations. Choosing one source automatically would discard the others or require conflict rules that this branch does not define. The migration therefore asks the user to read the old config and set the two values explicitly in the new location.

```sh
cat .difit/dif.config.json
pnpm diff-review config set claude_cmd="<your claude_cmd value>"
pnpm diff-review config set codex_cmd="<your codex_cmd value>"
pnpm diff-review config
```

The runtime does not delete `.difit/`. After copying any wanted files, the user may remove it. Until then, `.gitignore` and `.dockerignore` keep the leftover directory out of commits and build contexts.

## 6. The obsolete `diff-review` skill is removed while its three replacements and the viewer command remain

This strand deletes the obsolete combined `diff-review` skill and distinguishes it from the three current review skills and the still-supported `pnpm diff-review` viewer command. The deleted tree contained the combined skill's modes, contracts, scripts, tests, reference prose, and eight example screenshots. Its `.agents` and `.claude` symlinks are deleted with it. The current `review-prep`, `review-critique`, and `review-respond` directories and their frontend links are unchanged.

The migration table maps intent rather than preserving a command alias:

| Former request | Current skill |
| --- | --- |
| Prepare a review or write a walkthrough | `review-prep` |
| Review a branch or local diff | `review-critique` |
| Answer open review comments | `review-respond` |
| Refresh prepared review materials, summarize, or clean XDG review state<sup>G9</sup> | The corresponding `review-prep` mode |

No alias remains because an alias would keep two command vocabularies and could imply that the monolithic workflow<sup>G2</sup> still owns current review files. The viewer's product command is different: `pnpm diff-review` still opens `dif`, and `apps/difit-wrapper/run.sh`, the optional `dif` wrapper, and `DIFF_REVIEW_REVIEWER` remain unchanged.

The repository still allows `diff-review` in historical documents, migration instructions, launcher names, and negative tests, but active skill paths and synthetic CI paths now use the current names. Formatter ignore rules now exclude the wrapper test files that must remain byte-for-byte identical to the canonical review-protocol examples, so a repository-wide format command cannot rewrite them.

## 7. Decisions

- **One repository gets one per-user config file shared by its worktrees.** A global unscoped file would make unrelated repositories share commands, while the old worktree-local file fragmented settings for one repository. Worktree-specific launcher requirements would justify adding an explicit override layer.
- **The launcher-command config file and the current review files use the same repository identifier.** A separate identity algorithm could send config and review state<sup>G9</sup> to different repository buckets. Host-specific settings would justify extending the key rather than silently changing its meaning.
- **Users copy old `.difit/` Claude and Codex commands into the new config file with `dif config set`.** Automatic import or deletion could choose the wrong worktree's values or destroy unrelated review artifacts. A versioned importer with defined conflict handling would justify revisiting this choice.
- **Leftover `.difit/` directories remain ignored.** Removing the ignore entries would expose existing local files to broad add and build commands even though current code no longer reads them. A separate cleanup that proves leftovers are gone could remove the guards.
- **The obsolete combined skill has no compatibility alias.** An alias would preserve the retired vocabulary and obscure the three current responsibilities. A compatibility policy with a fixed removal window could justify a small forwarding skill.

## 8. Deliberately not handled

The branch does not move or delete any existing `.difit/` directory, choose among conflicting worktree-local settings, update personal agent configuration outside the repository, or change `ava-review.nvim`. The global Super Wrapper skill still invokes the deleted `diff-review` skill when finishing implemented plans, and changing that external skill remains a follow-up.

The two launcher setting names and their defaults remain unchanged. Missing, unreadable, or malformed config still loads `claude` and `codex`; only `set` distinguishes an unreadable existing file from a missing one so it does not overwrite a file it could not inspect.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. From the repository root, create an isolated config directory and set a non-default launcher command<sup>G5</sup>. This keeps the check out of the user's real configuration.

   ```sh
   REVIEW_CONFIG_HOME="$(mktemp -d)"
   XDG_CONFIG_HOME="$REVIEW_CONFIG_HOME" pnpm diff-review config set claude_cmd="claude --model opus"
   ```

   The command should print `set claude_cmd = claude --model opus`.

2. List the isolated configuration.

   ```sh
   XDG_CONFIG_HOME="$REVIEW_CONFIG_HOME" pnpm diff-review config
   ```

   The first line should end in `difit-wrapper/avandarlabs/avandar/dif.config.json`, and the `claude_cmd` row should contain the value from step 1.

3. Confirm the file is mode `0600` and its repository directory is mode `0700`.

   ```sh
   stat -f '%Lp %N' "$REVIEW_CONFIG_HOME/difit-wrapper/avandarlabs/avandar/dif.config.json"
   stat -f '%Lp %N' "$REVIEW_CONFIG_HOME/difit-wrapper/avandarlabs/avandar"
   ```

4. From `apps/difit-wrapper`, run the configuration and launch-file regressions. The tests inject temporary config environments.

   ```sh
   cargo test --test config_location
   cargo test --test launch_files
   ```

5. From the repository root, run the review-skill suite and the CI test that classifies review-skill file paths.

   ```sh
   pnpm test:review-skills
   pnpm exec vitest run scripts/ci/should-skip-ci/__tests__/ShouldSkipCi.test.ts
   ```

6. Confirm the retired skill is absent and no production Rust source names the repository-local legacy directory. Both commands should print nothing.

   ```sh
   git ls-files | grep 'skills/diff-review'
   git grep -n -E '\.difit[/"`]' -- apps/difit-wrapper/src
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Agent frontend | One of the coding-agent applications that loads Avandar skills, such as Claude Code or Codex. |
| **G2** Combined review skill (monolithic workflow, obsolete skill) | The removed `diff-review` agent skill, which previously prepared a diff, reviewed it, and answered comments in one package. |
| **G3** Common Git directory | The Git metadata directory shared by a main checkout and all of its linked worktrees, which lets those worktrees select the same repository-specific files. |
| **G4** Diff viewer (dif viewer, local diff viewer) | The terminal application opened by `pnpm diff-review`, which displays the diff and runs Claude or Codex. |
| **G5** Launcher command (launcher settings, agent command) | The saved shell command that the viewer runs to start Claude or Codex. |
| **G6** Legacy review files (legacy transcript state) | Config, transcripts, and other review files that older versions stored inside a worktree's `.difit/` directory. |
| **G7** Repository key (repo-key, repository identity) | The stable owner/repository name, or a local fallback derived from Git metadata, used to choose this repository's per-user config and review directories. |
| **G8** Review protocol | The shared file formats and path rules through which the viewer and the three current review skills exchange review content, comments, and viewed state. |
| **G9** Review state (XDG review state) | The prepared review content, comments, viewed marks, session information, and related files stored outside the repository for one comparison. |
| **G10** XDG | A desktop-system convention that uses environment variables to choose per-user configuration and state directories outside a repository. |

</small>
