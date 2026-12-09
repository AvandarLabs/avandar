# Font System M10: Producer Suite Passes in One Parallel Run and Runs in CI. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task, with `super-wrapper` choosing the execution mode. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the races between producer test files so one parallel `pnpm test` passes, and add a pull request job that runs that suite in CI when the producer or what it builds from changes.

**Architecture:** The stock parity test reads its custom theme from a private copy of `themes/`, through a new optional themes directory on `ShowcaseFilms.load`. The `test` command writes the gallery palette before any test file starts. Every spawned-script time limit comes from one test module sized for a full parallel run. Two new jobs in `.github/workflows/pr-develop.yaml` detect producer changes with `git diff` and run `pnpm test` with the Remotion keys in a 0600 key file. Three consecutive full parallel runs in this worktree, each from removed generated outputs and under a file-event log, are the acceptance evidence.

**Tech Stack:** Node `node:test` with `tsx`, TypeScript, Vite (showcase build), GitHub Actions, bash, `actionlint` 1.7.12 with `shellcheck`, oxfmt and oxlint.

**Spec:** [`docs/superpowers/specs/2026-12-08-font-system-m10-suite-ci-design.md`](../specs/2026-12-08-font-system-m10-suite-ci-design.md) (commit `52f07041e`). **Start revision:** `6a45715c8971b8f7dde79d8a8b6fdd92946a44c8`.

---

> As built: the shared limits live in `tests/spawnTimeLimits.constants.ts` as `SPAWN_TIME_LIMITS` (the code review renamed them), and the change detection uses `git diff --name-only --no-renames`. Code snippets below that name `SpawnTimeLimits` show the plan as written.

## Ground rules

- **Paths and working directory.** Paths are relative to `apps/ava-video-producer` unless they start with `docs/` or `.github/`, or the step says "(repository root)". The worktree is `/Users/pablo/src/worktrees/avandar/feat/fs-m10-suite-ci`.
- **Start every command block with the shared setup.** Agent shells keep no variables or directory between calls. From Task 1 Step 1 on, begin every command block with:

  ```bash
  source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
  ```

  It sets `EVIDENCE`, `TOOLS`, `WORKTREE`, `START_REVISION`, the `SPAWN_LIMIT_FILES`, `SPAWN_LIMIT_TEST_FILES` and `PORT_TEST` arrays, and changes to `apps/ava-video-producer`. A step marked "from the repository root" then runs `cd "$WORKTREE"` itself. The tools in `$TOOLS` are evidence instruments, never committed.
- **Shell.** The interactive shell is zsh. The blocks avoid bash-only syntax at the top level (no `PIPESTATUS`). The tool scripts run under bash through their shebang.
- **One heavy run at a time.** Never run two test runs, builds, type checks or lint runs at once in this worktree. Nothing else heavy runs on the machine during an acceptance run. If a spawned script needs more than 10 seconds to start, time `node --import tsx -e "1"` and clear `/tmp/tsx-501` when it is slow.
- **Never in the coordinator checkout.** Every `git clean` in this plan runs in this worktree only, and only removes ignored generated files. The coordinator checkout's `out/` feeds the showcase server on port 4273. Never stop, restart or load that server.
- **Credentials.** Never open, print, copy or create `.env.local` or `.env.video-producer.local`. Never add a skip-licence variable. Dry runs use inert values (`rm_pub_` plus fixture text), never real keys.
- **No Supabase.** Never run a command that rebuilds, resets or reseeds a database.
- **Focused test command.** `node --import tsx --import ./scripts/yaml/registerYaml.ts --test <file>` from `apps/ava-video-producer`. If it fails because `src/avandar/generated/` is missing, run `pnpm component:build` once and retry.
- **Commits.** Conventional Commit subjects with the `ava-video-producer` scope, one commit per task. Each commit ends with a `Co-Authored-By` trailer naming the model that wrote the commit. The commands below show `Claude Opus 5.5`. Replace the model name when another model commits. Never push, merge or rebase.
- **Writing.** No em dashes in code comments, docs or commit messages. Functions of 45 lines or fewer, `_` prefixes on private helpers, block-bodied arrows, no `for` or `while` in TypeScript.
- **Scope.** Change only the files in the Files table. Any other file needs the controller's approval first, and is listed in the final report with a one-sentence reason.

## Plan decisions

Where the spec left a choice to the plan, or a detail it did not fix:

| ID | Decision | Reason |
| --- | --- | --- |
| P1 | The themes directory reaches helper films as well as the other film kinds. The spec names only `_loadBaseFilm`. | `ShowcaseFilms.load` takes the option for every film. Ignoring it for helper previews would make the option silently wrong for one film kind. It costs one property, and Task 2 tests both paths |
| P2 | The CI path list adds the repository-root `lingui.config.ts` | The spec asked the plan to confirm which root files the builds read. `compileProductSource.ts` runs `@lingui/babel-plugin-lingui-macro` with no `linguiConfig`, so the macro calls `@lingui/conf` `getConfig()`, which searches upward from the producer directory and resolves the root `lingui.config.ts` (checked: its `rootDir` is the repository root). The root `postcss.config.js` and `tailwind.config.js` are not read: the product build calls PostCSS with an inline plugin list and Tailwind with an inline config, and the showcase Vite config sets `configFile: false` and `css.postcss: {}`. Root `tsconfig*.json` files are already listed |
| P3 | The palette prerequisite is code in `scripts/testing/runProducerTestsCommand.ts`, right after its `requireLicense()`, not a new step in the `test` command chain | A new chain step would be a new direct entry point, which needs help handling, a command name and an entry in the licence inventory. The prerequisite is five lines |
| P4 | The palette prerequisite's end-to-end check runs `pnpm test --test-shard=1/100000` | It runs the licence guard, the product build, the prerequisite and exactly one test file. Node sorts the files and shard 1 of 100000 takes only the first (checked with a three-file probe) |
| P5 | Acceptance runs add reporter options: `pnpm test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=<file>` | `pnpm test` forwards Node test options unchanged (`test: { forward: true }` in `CommandSchemas.mjs`). The spec reporter output is the default output. The JUnit file records each test's file and time, which the headroom check (spec acceptance step 8) needs, since the spec reporter names no file for a passing test |
| P6 | The change-detection step fails on a `grep` error (status 2) as well as on a failing `git diff` | A read error must not turn into `changed=false` |
| P7 | The CI blocks are the spec's block with step names and comments added, otherwise verbatim | `actionlint` on a scratch copy with both jobs reported only the existing `if: false` finding, and the change-detection and key-file scripts passed every dry-run scenario |
| P8 | Render risk (spec "Renders with the real key"): no exception found | `renderFilm` calls `requireLicense()` and then `assertTextFitReport` before `bundle`, `selectComposition` and `renderStill`. The suite's two in-process `renderFilm` callers (`validate-and-export-check-every-frame.integration.test.ts`, which also replaces the keys with inert ones, and `themedTextPreflight.integration.test.ts`) assert a rejection before rendering. Spawned render paths run under `LicenseFixtures` environments with missing or inert keys. `getRenderedTextFitReport` uses `renderToStaticMarkup`, not Remotion. The final review rechecks this |
| P9 | The limits are 90 s and 360 s, raised from 60 s and 300 s after the first three acceptance runs | Those runs passed but missed the 2x headroom criterion: slowest spawn 36.7, 33.7 and 39.4 s, occupied-port test 173.8, 174.1 and 159.5 s. The coordinator chose to restore 2x over the observed maxima (2 x 39.4 = 78.8 s, 2 x 174.1 = 348.2 s) and to rerun three fresh acceptance runs, which are the acceptance record |

## Files

| File | Change | Task |
| --- | --- | --- |
| `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts` | Optional `themesDirectory` on `load`, passed to every `loadVideoThemeSnapshot` call | 2 |
| `scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.themes.test.ts` | Two tests for the themes directory | 2 |
| `scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts` | Custom theme written to a private copy of `themes/` | 3 |
| `scripts/showcase/makeShowcasePathsFromAppRoot.ts` | `palette` path added | 4 |
| `scripts/showcase/showcaseVitePluginHelpers.ts` | Theme plugin reads the palette path from `makeShowcasePathsFromAppRoot` | 4 |
| `scripts/testing/runProducerTestsCommand.ts` | Writes the palette before enumerating and starting test files | 4 |
| `scripts/runProducerCommand/lifecycleCommands.constants.mjs` | `test` and `pretest` help text name the palette prerequisite | 4 |
| `tests/SpawnTimeLimits.ts` | New: the two shared limits | 5 |
| The 12 files under "Time limits" in the spec, and `scripts/showcase/__tests__/showcase-server-starts-and-serves-bounded-routes.integration.test.ts` | Use the shared limits | 5 |
| `.github/workflows/pr-develop.yaml` (repository root) | Two new jobs appended, nothing else changed | 6, 7 |
| `README.md` | Licence section: how CI supplies the keys, which pull requests run the suite | 8 |
| `docs/font-system/font-assets.md` | Its "CI does not execute the producer suite" sentence replaced | 8 |
| `docs/superpowers/plans/2026-12-08-font-system-m10-suite-ci.md` (repository root) | This plan | Committed with the plan |

`docs/font-system/font-assets.md` is the one file outside the spec's "Files expected to change" list. Its sentence "Current repository CI does not execute the producer suite" becomes false with this milestone, and the spec's docs section asks the plan to find and update such descriptions.

---

### Task 1: Evidence folder and file-event tools

help-me-pick: implement L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Not committed. These tools produce the red/green evidence for Tasks 3 and 4 and the acceptance runs.

**Files:** create `$TOOLS/env.sh`, `$TOOLS/watchFileEvents.mjs`, `$TOOLS/watchDuring.sh`, `$TOOLS/stampLines.pl`, `$TOOLS/runSuite.sh`.

- [ ] **Step 1: Create the folders and `$TOOLS/env.sh`**

```bash
mkdir -p /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools
```

Write `/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh`:

```bash
# Shared setup for the M10 plan's command blocks. Source it, never run it.
export EVIDENCE=/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance
export TOOLS="$EVIDENCE/tools"
export WORKTREE=/Users/pablo/src/worktrees/avandar/feat/fs-m10-suite-ci
export START_REVISION=6a45715c8971b8f7dde79d8a8b6fdd92946a44c8
# The spec's "Time limits" files that hold tests.
SPAWN_LIMIT_TEST_FILES=(
  scripts/__tests__/producer-commands-require-valid-license.integration.test.ts
  scripts/__tests__/composition-output-paths-stop-before-license.integration.test.ts
  scripts/__tests__/direct-help-precedes-license-and-effects.integration.test.ts
  scripts/__tests__/help-consults-no-business-configuration.integration.test.ts
  scripts/__tests__/invalid-public-options-stop-before-work.integration.test.ts
  scripts/__tests__/license-loading-synchronizes-root-environment.integration.test.ts
  scripts/__tests__/package-help-precedes-license-and-builds.integration.test.ts
  scripts/__tests__/package-work-preserves-prerequisites.integration.test.ts
  scripts/__tests__/shared-cli-navigation-and-search.integration.test.ts
  scripts/__tests__/terminal-cli-preserves-batched-input.integration.test.ts
  scripts/newVideo/__tests__/new-project-failures-preserve-unowned-files.integration.test.ts
)
# All 12 files with a spawn limit: the test files plus the shared helper.
SPAWN_LIMIT_FILES=(
  "${SPAWN_LIMIT_TEST_FILES[@]}"
  scripts/__tests__/StudioLicenseTestHelpers/StudioLicenseTestHelpers.ts
)
PORT_TEST=scripts/showcase/__tests__/showcase-server-starts-and-serves-bounded-routes.integration.test.ts
cd "$WORKTREE/apps/ava-video-producer" || return 1
```

- [ ] **Step 2: Write `$TOOLS/watchFileEvents.mjs`**

```js
// Logs every file event under a directory, one line per event:
// "<ISO time> <event type> <path relative to the directory>".
// Skips node_modules and .git. Writes "<ISO time> ready <directory>" first,
// and stops cleanly on SIGINT or SIGTERM.
// Usage: node watchFileEvents.mjs <directory> <log file>
import fs from "node:fs";

const [directory, logFile] = process.argv.slice(2);
if (!directory || !logFile) {
  console.error("Usage: node watchFileEvents.mjs <directory> <log file>");
  process.exit(2);
}
const IGNORED = /(^|\/)(node_modules|\.git)(\/|$)/;
const log = fs.createWriteStream(logFile, { flags: "a" });
const watcher = fs.watch(
  directory,
  { recursive: true },
  (eventType, filename) => {
    if (filename && !IGNORED.test(filename)) {
      log.write(`${new Date().toISOString()} ${eventType} ${filename}\n`);
    }
  },
);
const stop = () => {
  watcher.close();
  log.end(() => {
    process.exit(0);
  });
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
log.write(`${new Date().toISOString()} ready ${directory}\n`);
```

- [ ] **Step 3: Write `$TOOLS/watchDuring.sh`**

```bash
#!/usr/bin/env bash
# Runs a command while logging every file event under a directory, then
# stops the logger and exits with the command's status.
# Usage: watchDuring.sh <directory> <event log> <command> [arguments...]
set -uo pipefail
directory="$1"
event_log="$2"
shift 2
tools="$(cd "$(dirname "$0")" && pwd)"
: > "$event_log"
node "$tools/watchFileEvents.mjs" "$directory" "$event_log" &
watcher_pid=$!
for _ in $(seq 1 50); do
  grep -q " ready " "$event_log" && break
  sleep 0.2
done
if ! grep -q " ready " "$event_log"; then
  echo "The file-event logger did not start." >&2
  kill "$watcher_pid" 2>/dev/null
  exit 1
fi
"$@"
command_status=$?
# FSEvents delivers in batches. Give the last batch time to arrive.
sleep 2
kill -TERM "$watcher_pid"
wait "$watcher_pid" 2>/dev/null
exit "$command_status"
```

- [ ] **Step 4: Write `$TOOLS/stampLines.pl`**

```perl
#!/usr/bin/env perl
# Prefixes every input line with its UTC arrival time, in the same form as
# JavaScript's Date#toISOString, so suite output and file events compare as
# strings.
use strict;
use warnings;
use POSIX qw(strftime);
use Time::HiRes qw(time);
$| = 1;
while (my $line = <STDIN>) {
  my $now = time;
  printf "%s.%03dZ %s", strftime("%Y-%m-%dT%H:%M:%S", gmtime($now)),
    int(($now - int($now)) * 1000), $line;
}
```

- [ ] **Step 5: Write `$TOOLS/runSuite.sh`**

```bash
#!/usr/bin/env bash
# Runs `pnpm test` in the current directory with forwarded Node test options,
# writes every output line with its arrival time to <prefix>.log, and exits
# with the suite's status. `/usr/bin/time -p` adds the wall time as "real".
# Usage: runSuite.sh <prefix> [pnpm test options...]
set -uo pipefail
prefix="$1"
shift
tools="$(cd "$(dirname "$0")" && pwd)"
/usr/bin/time -p pnpm test "$@" 2>&1 | perl "$tools/stampLines.pl" > "$prefix.log"
exit "${PIPESTATUS[0]}"
```

- [ ] **Step 6: Make the scripts executable and check the logger**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
chmod +x "$TOOLS/watchDuring.sh" "$TOOLS/runSuite.sh"
probe="$(mktemp -d)"
"$TOOLS/watchDuring.sh" "$probe" "$EVIDENCE/tools-probe.events.log" touch "$probe/created.txt"; echo "exit=$?"
cat "$EVIDENCE/tools-probe.events.log"
rm -rf "$probe" "$EVIDENCE/tools-probe.events.log"
```

Expected: `exit=0`, a `ready` line, then at least one event line ending in `created.txt`.

---

### Task 2: Optional themes directory on `ShowcaseFilms.load`

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec design section 1, decision M10-Q4, plan decision P1.

**Files:**
- Modify: `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts` (`_loadHelperFilm`, `_loadBaseFilm`, `_loadFilm`, the `ShowcaseFilms.load` docstring)
- Test: `scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.themes.test.ts`

- [ ] **Step 1: Write the failing tests**

In `ShowcaseFilms.themes.test.ts`, replace the import block with:

```ts
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { prop } from "@avandar/utils";
import { ContinuityThemePlans } from "../../../../src/continuity/ContinuityThemePlans/ContinuityThemePlans";
import { DRAFT_THEME_ID } from "../../../../src/videoTheme/makeDraftThemeTargetFromLibrary/makeDraftThemeTargetFromLibrary";
import { VideoThemeSnapshots } from "../../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { appRoot, ShowcaseFilms } from "../ShowcaseFilms";

/** A saved theme that only this file's copies of `themes/` hold. */
const SAVED_ONLY_THEME_ID = "saved-only-in-directory";
```

Append at the end of the file:

```ts
test("a stock film resolves a saved theme from the themes directory it is given", async () => {
  await _withSavedOnlyThemesDirectory(async (themesDirectory) => {
    const film = await ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: { theme: { id: SAVED_ONLY_THEME_ID } },
      themesDirectory,
    });
    assert.equal(film.theme?.themeId, SAVED_ONLY_THEME_ID);
  });
});

test("a helper preview resolves a saved theme from the themes directory it is given", async () => {
  await _withSavedOnlyThemesDirectory(async (themesDirectory) => {
    const film = await ShowcaseFilms.load({
      id: "helper-ease-out",
      rawOptions: { theme: { id: SAVED_ONLY_THEME_ID } },
      themesDirectory,
    });
    assert.equal(film.theme?.themeId, SAVED_ONLY_THEME_ID);
  });
});

/**
 * Runs `action` with a temporary copy of the app's `themes/` folder that also
 * holds a saved theme the real folder lacks, then removes the copy.
 */
async function _withSavedOnlyThemesDirectory(
  action: (themesDirectory: string) => Promise<void>,
): Promise<void> {
  const themesDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "showcase-films-themes-"),
  );
  try {
    await fs.cp(path.join(appRoot, "themes"), themesDirectory, {
      recursive: true,
    });
    await fs.writeFile(
      path.join(themesDirectory, `${SAVED_ONLY_THEME_ID}.theme.json`),
      `${JSON.stringify({
        schemaVersion: 1,
        id: SAVED_ONLY_THEME_ID,
        label: "Saved Only In Directory",
        extends: "classic",
      })}\n`,
    );
    await action(themesDirectory);
  } finally {
    await fs.rm(themesDirectory, { recursive: true, force: true });
  }
}
```

- [ ] **Step 2: Run the new tests and watch them fail**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-name-pattern="themes directory it is given" scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.themes.test.ts
```

Expected: `ℹ fail 2`. Both failures read `Unknown video theme "saved-only-in-directory". Themes live in themes/<id>.theme.json.`, because `load` ignores the new property and reads the real `themes/`.

- [ ] **Step 3: Pass the directory through `ShowcaseFilms.ts`**

Replace `_loadHelperFilm`'s parameter list and its theme call:

```ts
async function _loadHelperFilm({
  id,
  options,
  themesDirectory,
}: Readonly<{
  id: string;
  options: FilmOptions;
  themesDirectory?: string;
}>): Promise<Film | undefined> {
```

```ts
    theme: await loadVideoThemeSnapshot({
      request: options.theme ?? { id: "classic" },
      options: { directory: themesDirectory, overrideIds: [helper.id] },
    }),
```

Replace `_loadBaseFilm`'s parameter list and its theme call:

```ts
async function _loadBaseFilm({
  id,
  options,
  themesDirectory,
}: Readonly<{
  id: string;
  options: FilmOptions;
  themesDirectory?: string;
}>) {
```

```ts
    theme: await loadVideoThemeSnapshot({
      request: options.theme ?? { id: defaultThemeId },
      options: { directory: themesDirectory, overrideIds: [id] },
    }),
```

Replace `_loadFilm`'s docstring, parameter list and its two inner calls:

```ts
/**
 * Read current authored inputs and reject unknown IDs or unsupported options.
 * Saved themes come from `themesDirectory` when given, for example a test's
 * private copy of `themes/`, and from the app's `themes/` otherwise.
 */
async function _loadFilm({
  id,
  rawOptions = {},
  themesDirectory,
}: Readonly<{
  id: string;
  rawOptions?: unknown;
  themesDirectory?: string;
}>): Promise<Film> {
  const options = ShowcaseFilmOptions.optionsSchema.parse(rawOptions);
  const helperFilm = await _loadHelperFilm({ id, options, themesDirectory });
```

```ts
  const base = await _loadBaseFilm({ id, options, themesDirectory });
```

Replace the `load` member's docstring in the `ShowcaseFilms` object:

```ts
  /**
   * Read current authored inputs and reject unknown IDs or unsupported options.
   * Saved themes come from `themesDirectory` when given, for example a test's
   * private copy of `themes/`, and from the app's `themes/` otherwise.
   */
  load: _loadFilm,
```

`loadVideoThemeSnapshot` already defaults `directory` to the app's `themes/` when it is `undefined`, so every existing caller is unchanged.

- [ ] **Step 4: Run the themes and helper test files**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.themes.test.ts scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.helpers.test.ts
```

Expected: `ℹ fail 0`, including both new tests and the existing "a film without a theme option carries the classic snapshot" and "an unknown theme is refused" (the default call still reads the real folder).

- [ ] **Step 5: Type, format and lint the two files**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
./node_modules/.bin/tsc -p tsconfig.tools.json --noEmit --pretty false 2>&1 | grep -E "ShowcaseFilms(\.themes\.test)?\.ts"
```

Expected: no output. Errors in other files can appear because the showcase build has not run. Only lines naming these files matter, and Task 9 runs the full `pnpm typecheck`.

From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
pnpm format:oxfmt apps/ava-video-producer/scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts apps/ava-video-producer/scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.themes.test.ts
./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error apps/ava-video-producer/scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts apps/ava-video-producer/scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.themes.test.ts
```

Expected: oxlint reports no warnings or errors. If oxfmt changed a file, rerun Step 4.

- [ ] **Step 6: Commit**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
git add scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.themes.test.ts
git commit -m "feat(ava-video-producer): read saved themes from an optional directory in ShowcaseFilms.load" -m "A test can now load a film whose saved theme exists only in its own copy of themes/, so it never writes into the real folder other test files read." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: The parity test writes its custom theme into its own copy of `themes/`

help-me-pick: implement L1 (hours=0.4 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec design section 1, cause C1. Depends on Tasks 1 and 2.

**Files:**
- Modify: `scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts`

- [ ] **Step 1: Record the red: the parity file writes into the real `themes/`**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
"$TOOLS/watchDuring.sh" "$PWD/themes" "$EVIDENCE/task3-red.themes-events.log" node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts; echo "exit=$?"
grep -v " ready " "$EVIDENCE/task3-red.themes-events.log"
```

Expected: `exit=0` (the file passes alone), and at least two event lines naming `test-stock-parity-<timestamp>.theme.json` (its create and its delete).

- [ ] **Step 2: Move the custom theme into a private copy**

Keep the file's opening comment. Replace the import block and the `THEMES_DIR` constant below it with:

```ts
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getStockPreviewFitIdentityFromSnapshot } from "../../../src/gallery/MotionGallery/PreviewDialog/getStockPreviewFitIdentityFromSnapshot";
import { stockContracts } from "../../../src/stock/registry/stockContracts";
import { makeVideoThemeLibraryFromDocuments } from "../../../src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  EMPTY_THEME_DRAFT,
  ThemeDrafts,
} from "../../../src/videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { getDeliveryThemeFromFilm } from "../getDeliveryThemeFromFilm/getDeliveryThemeFromFilm";
import { appRoot, ShowcaseFilms } from "../ShowcaseFilms/ShowcaseFilms";
import type { StockRequest } from "../../../src/stock/contracts/StockContract.types";
import type { VideoThemeDocument } from "../../../src/videoTheme/videoTheme.types";

const DECISION_FORK_REQUEST: StockRequest = {
```

(The `DECISION_FORK_REQUEST` constant itself is unchanged. Only the `THEMES_DIR` line above it is deleted.)

Replace the second test with:

```ts
test("stock preview identity matches server delivery for saved custom theme with per-preset override", async () => {
  const customId = `test-stock-parity-${Date.now()}`;
  // A private copy of themes/: other test files list and fingerprint the real
  // folder while this one runs.
  const themesDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "stock-parity-themes-"),
  );
  try {
    await fs.cp(path.join(appRoot, "themes"), themesDirectory, {
      recursive: true,
    });
    const document = _makeOverrideThemeDocument(customId);
    await fs.writeFile(
      path.join(themesDirectory, `${customId}.theme.json`),
      `${JSON.stringify(document, null, 2)}\n`,
    );
    const library = makeVideoThemeLibraryFromDocuments([document]);
    const snapshot = ThemeDrafts.toSnapshot({
      library,
      themeId: customId,
      draft: EMPTY_THEME_DRAFT,
      itemId: "decision-fork",
    });
    const browserIdentity = getStockPreviewFitIdentityFromSnapshot({
      presetId: "decision-fork",
      request: DECISION_FORK_REQUEST,
      snapshot,
    });
    const film = await ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: { theme: { id: customId } },
      themesDirectory,
    });
    const delivery = getDeliveryThemeFromFilm(film);
    assert.equal(browserIdentity.themeHash, delivery.themeHash);
    assert.equal(
      browserIdentity.dependencies.filmFontSignature,
      delivery.filmFontSignature,
    );
  } finally {
    await fs.rm(themesDirectory, { recursive: true, force: true });
  }
});
```

The first test (`classic`) and `_makeOverrideThemeDocument` stay as they are. The first test only reads the real folder.

- [ ] **Step 3: Record the green: no event under `themes/`, and the file still passes**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
"$TOOLS/watchDuring.sh" "$PWD/themes" "$EVIDENCE/task3-green.themes-events.log" node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts; echo "exit=$?"
grep -v " ready " "$EVIDENCE/task3-green.themes-events.log"
```

Expected: `exit=0`, `ℹ fail 0`, and the `grep` prints nothing.

- [ ] **Step 4: Confirm no other test writes into `themes/`**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
grep -rn --include="*.test.ts" --include="*.test.tsx" --include="*.test.mjs" -E "path\.join\([^)]*\"themes\"|THEMES_DIR|/themes/" scripts src tests showcase avandar-adapter | grep -E "writeFile|rm\(|unlink|rename|cp\(" 
```

Expected: exactly two hits, the `fs.cp(path.join(appRoot, "themes"), themesDirectory, ...)` lines from Tasks 2 and 3, which copy from the real folder and never write to it. Read any other hit before deciding: a write into a temporary copy is fine, a write into the app's `themes/` is a new C1 instance to report to the controller. The acceptance runs' event logs are the complete check.

- [ ] **Step 5: Type, format and lint**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
./node_modules/.bin/tsc -p tsconfig.tools.json --noEmit --pretty false 2>&1 | grep "stockPreviewDeliveryParity"
```

Expected: no output. From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
pnpm format:oxfmt apps/ava-video-producer/scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts
./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error apps/ava-video-producer/scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts
```

Expected: no warnings or errors. If oxfmt changed the file, rerun Step 3.

- [ ] **Step 6: Commit**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
git add scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts
git commit -m "test(ava-video-producer): keep the stock parity test's custom theme out of the real themes folder" -m "The test wrote a temporary theme into themes/, which changed the stock fingerprint and theme listings of other test files running at the same time. It now writes into a private copy and passes that directory to ShowcaseFilms.load." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The `test` command writes the gallery palette before any test file starts

help-me-pick: implement L2 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec design section 2, cause C2, decision M10-D7, plan decisions P3 and P4. Depends on Task 1.

**Files:**
- Modify: `scripts/showcase/makeShowcasePathsFromAppRoot.ts`
- Modify: `scripts/showcase/showcaseVitePluginHelpers.ts` (`createShowcaseThemePlugin`)
- Modify: `scripts/testing/runProducerTestsCommand.ts`
- Modify: `scripts/runProducerCommand/lifecycleCommands.constants.mjs` (`test`, `pretest`)

- [ ] **Step 1: Record the red: consumers fail without the generated palette**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
git clean -fdX -- src/gallery/theme-colors.json
test ! -e src/gallery/theme-colors.json && echo "palette removed"
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/builtInVideoThemes/builtInVideoThemes.test.ts 2>&1 | tee "$EVIDENCE/task4-red.builtInVideoThemes.log" | grep -E "theme-colors|ℹ (pass|fail) "
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/gallery/MotionGallery/__tests__/catalogProgressIsolation.integration.test.tsx 2>&1 | tee "$EVIDENCE/task4-red.catalogProgressIsolation.log" | grep -E "theme-colors|ℹ (pass|fail) "
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/showcase/buildShowcaseSite/buildShowcaseSite.test.ts 2>&1 | tee "$EVIDENCE/task4-red.buildShowcaseSite.log" | grep -E "theme-colors|ℹ (pass|fail) "
```

Run the three commands one after another, never together. Expected: `palette removed`. Each file reports `ℹ fail` of 1 or more. The first two name a missing module or file for `src/gallery/theme-colors.json`. `buildShowcaseSite.test.ts` fails "the Vite production build emits every showcase page" with `ENOENT` for `<fixture>/src/gallery/theme-colors.json`.

- [ ] **Step 2: Name the palette path once, in `makeShowcasePathsFromAppRoot.ts`**

Add to the `ShowcasePaths` type, after `theme`:

```ts
  /** The gallery palette JSON generated from the Avandar theme. */
  palette: string;
```

Add to the returned object, after `theme`:

```ts
    palette: path.join(appRoot, "src/gallery/theme-colors.json"),
```

- [ ] **Step 3: Read it in the showcase theme plugin**

In `showcaseVitePluginHelpers.ts`, add the import:

```ts
import { makeShowcasePathsFromAppRoot } from "./makeShowcasePathsFromAppRoot";
```

and replace the `paletteFile` line inside `createShowcaseThemePlugin`'s `buildStart`:

```ts
        paletteFile: makeShowcasePathsFromAppRoot(appRoot).palette,
```

- [ ] **Step 4: Write the palette in the test command, after the licence guard**

Replace the top of `runProducerTestsCommand.ts`, up to and including the `enumerateProducerTests` call, with:

```ts
import { spawnSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { requireLicense } from "../requireLicense";
import { ProducerCli } from "../runProducerCommand/ProducerCli/ProducerCli.mjs";
import { makeShowcasePathsFromAppRoot } from "../showcase/makeShowcasePathsFromAppRoot";
import { refreshPalette } from "../showcase/refreshPalette";
import { enumerateProducerTests } from "./enumerateProducerTests/enumerateProducerTests";

requireLicense();
const appRoot = process.cwd();
// Tests read the generated gallery palette, directly or through a showcase
// fixture's copy of `src/`. Writing it before any test file starts keeps them
// independent of the order a parallel run starts them in. Later showcase
// builds compute the same bytes, so `refreshPalette` leaves the file alone.
const showcasePaths = makeShowcasePathsFromAppRoot(appRoot);
await mkdir(showcasePaths.theme, { recursive: true });
await refreshPalette({
  root: appRoot,
  outputDirectory: showcasePaths.theme,
  paletteFile: showcasePaths.palette,
});
const files: string[] = await enumerateProducerTests(appRoot);
```

The `spawnSync` call and everything after it stay as they are. The `ProducerCli` import is existing code and stays.

- [ ] **Step 5: Say so in the command help**

In `lifecycleCommands.constants.mjs`, replace the `test` entry's `purpose` and `details`:

```js
    purpose:
      "Build product components and the gallery palette, then run producer-owned unit and integration tests.",
    synopsis: "[node-test-options...]",
    details: [
      "Node test-runner options are forwarded unchanged. Default: run all producer-owned test files.",
      "The Remotion license is required before the product build or test runner starts.",
      "The gallery palette (src/gallery/theme-colors.json) is written before the first test file starts.",
      "The pretest lifecycle hook is inert; this command owns its build prerequisites.",
    ],
```

and in the `pretest` entry's `details`, replace `"The test command checks the license and builds product components itself."` with:

```js
      "The test command checks the license and builds product components and the gallery palette itself.",
```

Check the help, which runs before the licence guard:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
pnpm test --help | grep -E "gallery palette"
```

Expected: the purpose line and the palette detail line.

- [ ] **Step 6: Record the green: the command writes the palette before its first test file**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
git clean -fdX -- src/gallery/theme-colors.json
test ! -e src/gallery/theme-colors.json && echo "palette removed"
"$TOOLS/watchDuring.sh" "$PWD/src/gallery" "$EVIDENCE/task4-green.gallery-events.log" "$TOOLS/runSuite.sh" "$EVIDENCE/task4-green" --test-shard=1/100000; echo "exit=$?"
first_result="$(grep -m1 -E '^[^ ]+ +[✔✖]' "$EVIDENCE/task4-green.log" | cut -d' ' -f1)"
palette_event="$(grep -m1 ' theme-colors\.json$' "$EVIDENCE/task4-green.gallery-events.log" | cut -d' ' -f1)"
echo "palette_event=$palette_event first_result=$first_result"
[[ -n "$palette_event" && "$palette_event" < "$first_result" ]] && echo "palette written before the first test result"
grep -E "^[^ ]+ ℹ (tests|fail) " "$EVIDENCE/task4-green.log"
```

Expected: `palette removed`, `exit=0`, `palette written before the first test result`, a small `ℹ tests` count (one file) and `ℹ fail 0`. Then run the three consumers one after another:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/builtInVideoThemes/builtInVideoThemes.test.ts 2>&1 | grep -E "ℹ (pass|fail) "
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/gallery/MotionGallery/__tests__/catalogProgressIsolation.integration.test.tsx 2>&1 | grep -E "ℹ (pass|fail) "
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/showcase/buildShowcaseSite/buildShowcaseSite.test.ts 2>&1 | grep -E "ℹ (pass|fail) "
```

Expected: `ℹ fail 0` for each. Then check that the commands run by the `test` chain are still in order (this test fakes `node` and intercepts `runProducerTests.ts`, so it is unaffected by the new code but guards the chain):

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/__tests__/package-work-preserves-prerequisites.integration.test.ts 2>&1 | grep -E "ℹ (pass|fail) "
```

Expected: `ℹ fail 0`.

- [ ] **Step 7: Type, format and lint**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
./node_modules/.bin/tsc -p tsconfig.tools.json --noEmit --pretty false 2>&1 | grep -E "makeShowcasePathsFromAppRoot|showcaseVitePluginHelpers|runProducerTestsCommand"
```

Expected: no output. From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
pnpm format:oxfmt apps/ava-video-producer/scripts/showcase/makeShowcasePathsFromAppRoot.ts apps/ava-video-producer/scripts/showcase/showcaseVitePluginHelpers.ts apps/ava-video-producer/scripts/testing/runProducerTestsCommand.ts apps/ava-video-producer/scripts/runProducerCommand/lifecycleCommands.constants.mjs
./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error apps/ava-video-producer/scripts/showcase/makeShowcasePathsFromAppRoot.ts apps/ava-video-producer/scripts/showcase/showcaseVitePluginHelpers.ts apps/ava-video-producer/scripts/testing/runProducerTestsCommand.ts apps/ava-video-producer/scripts/runProducerCommand/lifecycleCommands.constants.mjs
```

Expected: no warnings or errors.

- [ ] **Step 8: Commit**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
git add scripts/showcase/makeShowcasePathsFromAppRoot.ts scripts/showcase/showcaseVitePluginHelpers.ts scripts/testing/runProducerTestsCommand.ts scripts/runProducerCommand/lifecycleCommands.constants.mjs
git commit -m "fix(ava-video-producer): generate the gallery palette before producer tests start" -m "Three test files read src/gallery/theme-colors.json, which only a real-tree showcase build wrote, about a minute into a run and never on a fresh CI checkout. The test command now writes it with refreshPalette after the licence guard, at the path the showcase theme plugin also reads from makeShowcasePathsFromAppRoot." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Spawned-script time limits come from one module

help-me-pick: implement L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec design section 3, causes C3 and C4, decision M10-D6. No deterministic red exists for a time limit (spec "Test-first approach"). The acceptance runs and their headroom check are the evidence.

**Files:**
- Create: `tests/SpawnTimeLimits.ts`
- Modify: the 12 files below and `scripts/showcase/__tests__/showcase-server-starts-and-serves-bounded-routes.integration.test.ts`

- [ ] **Step 1: Write `tests/SpawnTimeLimits.ts`**

```ts
/**
 * Time limits on child processes producer tests start and wait for. A test
 * that waits with `spawnSync` blocks its own process, so the runner's per-test
 * timeout cannot stop a hung child, and these limits are the only guard. They
 * are hang guards, not speed assertions: a full parallel run loads the
 * machine enough that a cold start takes several times longer than on an idle
 * one.
 *
 * Use them for any child a test waits on, for example a licence refusal check
 * or a help-output check.
 */
export const SpawnTimeLimits = {
  /**
   * For a spawned script expected to exit early, such as on missing licence
   * keys, `--help`, invalid options or missing inputs. Under a full parallel
   * run a script with a large module graph took up to about 40 seconds to
   * reach its guard. Ninety seconds leaves more than twice that.
   */
  spawnedScriptMs: 90_000,
  /**
   * For a child that builds the product and every showcase page before it
   * can exit, such as the showcase server on an occupied port. That build
   * took up to about 175 seconds under a full parallel run. Three hundred and
   * sixty seconds leaves more than twice that.
   */
  showcaseBuildMs: 360_000,
} as const;
```

- [ ] **Step 2: Point every 8 or 10 second spawn limit at it**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
# Every one of these files imports LicenseFixtures. Add the limits import
# right after that import, at the same relative depth.
perl -0pi -e 's{(from "((?:\.\./)+)tests/LicenseFixtures";\n)}{$1import { SpawnTimeLimits } from "$2tests/SpawnTimeLimits";\n}' "${SPAWN_LIMIT_FILES[@]}" "$PORT_TEST"
# `\b`, not a trailing comma: two sites end in `timeout: 10000 }`.
perl -pi -e 's/timeout: (?:8000|10000)\b/timeout: SpawnTimeLimits.spawnedScriptMs/g' "${SPAWN_LIMIT_FILES[@]}"
perl -0pi -e 's/\}, 120000\);/}, SpawnTimeLimits.showcaseBuildMs);/' "$PORT_TEST"
```

These three commands were checked on scratch copies of the 13 files at the start revision: 18 replacements, 1 kill timer, 13 imports (10 at `../../tests/`, 3 at `../../../tests/`), nothing left over.

- [ ] **Step 3: Check the counts**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
grep -c "SpawnTimeLimits.spawnedScriptMs" "${SPAWN_LIMIT_FILES[@]}"
grep -rho "SpawnTimeLimits.spawnedScriptMs" scripts | wc -l
grep -c "SpawnTimeLimits.showcaseBuildMs" "$PORT_TEST"
grep -c 'from "[./]*tests/SpawnTimeLimits"' "${SPAWN_LIMIT_FILES[@]}" "$PORT_TEST"
grep -rnE "timeout: (8000|10000|8_000|10_000)\b|\b120000\b" scripts src tests showcase avandar-adapter
```

Expected: per-file counts of 5 for `producer-commands-require-valid-license`, 3 for `composition-output-paths-stop-before-license` and 1 for each of the other ten; a total of `18`; `1` for the port test; `1` import in each of the 13 files; and no output from the last command. `scripts/showcase/watchShowcaseSite/watchShowcaseSite.test.ts` (20 s) and the stock-contracts watch test (60 s) are in-process watcher waits, not spawn limits, and stay unchanged (spec design section 3). The Playwright limits under `tests/e2e/` are outside `pnpm test` and stay unchanged.

The occupied-port test's kill timer now reads:

```ts
  // The server builds the product and every page before it listens.
  const timeout = setTimeout(() => {
    return child.kill("SIGKILL");
  }, SpawnTimeLimits.showcaseBuildMs);
```

- [ ] **Step 4: Type, format and lint**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
./node_modules/.bin/tsc -p tsconfig.tools.json --noEmit --pretty false 2>&1 | grep -E "SpawnTimeLimits|__tests__/(producer-commands|composition-output|StudioLicense|direct-help|help-consults|invalid-public|license-loading|package-help|package-work|shared-cli|terminal-cli|new-project|showcase-server)"
```

Expected: no output. From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
TOUCHED=(tests/SpawnTimeLimits.ts "${SPAWN_LIMIT_FILES[@]}" "$PORT_TEST")
cd "$WORKTREE"
pnpm format:oxfmt "${TOUCHED[@]/#/apps/ava-video-producer/}"
./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error "${TOUCHED[@]/#/apps/ava-video-producer/}"
```

Expected: no warnings or errors. oxfmt sorts the new import into place and rewraps lines the longer name pushed past 80 columns.

- [ ] **Step 5: Run the 12 test files serially**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-concurrency=1 "${SPAWN_LIMIT_TEST_FILES[@]}" "$PORT_TEST" > "$EVIDENCE/task5-serial.log" 2>&1; echo "exit=$?"
grep -E "ℹ (tests|pass|fail) " "$EVIDENCE/task5-serial.log"
```

`StudioLicenseTestHelpers.ts` is a helper, not a test file. `producer-commands-require-valid-license` runs its spawn. Expected: `exit=0` and `ℹ fail 0`. `--test-concurrency=1` runs the files one at a time, so this is one run, not several. The occupied-port test builds the showcase in the real tree and takes a few minutes.

- [ ] **Step 6: Commit**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
git add tests/SpawnTimeLimits.ts "${SPAWN_LIMIT_FILES[@]}" "$PORT_TEST"
git commit -m "test(ava-video-producer): size spawned-script time limits for a full parallel run" -m "Eighteen spawnSync limits of 8 or 10 seconds killed producer scripts that needed longer to reach their licence or help guard under a full parallel run, and the occupied-port test killed a showcase build after 120 seconds. Both limits now come from tests/SpawnTimeLimits.ts: 90 seconds for a script expected to exit early, 360 seconds for a child that builds the showcase." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: The `video-producer-changes` job

help-me-pick: implement L2 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec design section 4.1, decisions M10-Q2 and M10-D2, plan decisions P2 and P6. Depends on Task 1. Commit after Tasks 2 to 5, so this branch's range against its start contains producer changes.

**Files:**
- Modify: `.github/workflows/pr-develop.yaml` (append only)
- Create (not committed): `$TOOLS/extractWorkflowStep.mjs`, `$TOOLS/dryRunChangeDetection.sh`

- [ ] **Step 1: Write `$TOOLS/extractWorkflowStep.mjs`**

```js
// Writes one step's `run` script from a workflow file to a file.
// Usage: node extractWorkflowStep.mjs <workflow> <job id> <step id or name> <output>
import fs from "node:fs";
import { createRequire } from "node:module";

const APP_PACKAGE =
  "/Users/pablo/src/worktrees/avandar/feat/fs-m10-suite-ci/apps/ava-video-producer/package.json";
const { parse } = createRequire(APP_PACKAGE)("yaml");
const [workflowFile, jobId, stepKey, output] = process.argv.slice(2);
const job = parse(fs.readFileSync(workflowFile, "utf8")).jobs?.[jobId];
const step = job?.steps?.find((candidate) => {
  return candidate.id === stepKey || candidate.name === stepKey;
});
if (!step?.run) {
  console.error(`No run step "${stepKey}" in job "${jobId}".`);
  process.exit(1);
}
fs.writeFileSync(output, step.run);
```

- [ ] **Step 2: Write `$TOOLS/dryRunChangeDetection.sh`**

```bash
#!/usr/bin/env bash
# Runs the video-producer-changes job's script against real commit ranges and
# prints one PASS or FAIL line per scenario. Exits with the number of FAILs.
# Usage: dryRunChangeDetection.sh
set -uo pipefail
worktree=/Users/pablo/src/worktrees/avandar/feat/fs-m10-suite-ci
tools="$(cd "$(dirname "$0")" && pwd)"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
cd "$worktree" || exit 1
node "$tools/extractWorkflowStep.mjs" .github/workflows/pr-develop.yaml \
  video-producer-changes match "$scratch/match.sh" || exit 1
failures=0
_scenario() {
  local label="$1" base="$2" head="$3" expected="$4" status actual verdict=PASS
  : > "$scratch/output"
  RUNNER_TEMP="$scratch" GITHUB_OUTPUT="$scratch/output" \
    BASE_SHA="$base" HEAD_SHA="$head" \
    bash --noprofile --norc -eo pipefail "$scratch/match.sh" > "$scratch/log" 2>&1
  status=$?
  if [ "$status" -ne 0 ]; then
    actual="red(exit $status)"
  else
    actual="$(cat "$scratch/output")"
  fi
  if [ "$expected" = red ]; then
    { [ "$status" -ne 0 ] && [ ! -s "$scratch/output" ]; } || verdict=FAIL
  else
    [ "$actual" = "$expected" ] || verdict=FAIL
  fi
  [ "$verdict" = PASS ] || failures=$((failures + 1))
  echo "$verdict $label: expected $expected, got $actual"
}
head_sha="$(git rev-parse HEAD)"
_scenario "this branch against its start revision" \
  6a45715c8971b8f7dde79d8a8b6fdd92946a44c8 "$head_sha" changed=true
_scenario "develop commit touching only docs/" \
  "$(git rev-parse 8549169ec1c300f0bd22acc011e371a58e99efa3^)" \
  8549169ec1c300f0bd22acc011e371a58e99efa3 changed=false
_scenario "develop commit touching only supabase/" \
  "$(git rev-parse ad2d948b528bf91703a61a6ea5dfbb012f352fd4^)" \
  ad2d948b528bf91703a61a6ea5dfbb012f352fd4 changed=false
_scenario "develop commit touching only pnpm-lock.yaml" \
  "$(git rev-parse cfd7f96beb2294243fe1182f7db5e626a8fc0e85^)" \
  cfd7f96beb2294243fe1182f7db5e626a8fc0e85 changed=true
_scenario "unknown base SHA" \
  0000000000000000000000000000000000000001 "$head_sha" red
exit "$failures"
```

The three `develop` commits were found by listing `develop` commits whose every changed file sits under `docs/`, under `supabase/`, or is `pnpm-lock.yaml`. Confirm each before relying on it:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
for sha in 8549169ec1c300f0bd22acc011e371a58e99efa3 ad2d948b528bf91703a61a6ea5dfbb012f352fd4 cfd7f96beb2294243fe1182f7db5e626a8fc0e85; do echo "== $sha"; git diff --name-only "$sha^" "$sha"; done
```

Expected: the first lists only `docs/` files, the second only `supabase/` files, the third only `pnpm-lock.yaml`.

- [ ] **Step 3: Run the dry run and watch it fail**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
chmod +x "$TOOLS/dryRunChangeDetection.sh"
"$TOOLS/dryRunChangeDetection.sh"; echo "exit=$?"
```

Expected: `No run step "match" in job "video-producer-changes".` and `exit=1`.

- [ ] **Step 4: Append the job to `.github/workflows/pr-develop.yaml`**

Append after the last job (`review-skills`), with one blank line before it:

```yaml
  # Reports whether the pull request changes the video producer or a file its
  # install, product build or test suite reads, so `test-video-producer` runs
  # only then. Cheap, so it runs on every pull request event.
  video-producer-changes:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      contents: read
    outputs:
      changed: ${{ steps.match.outputs.changed }}
    steps:
      - uses: actions/checkout@v5
        with:
          fetch-depth: 0
          filter: blob:none
          persist-credentials: false
      - id: match
        name: Match the changed files against the producer's inputs
        env:
          BASE_SHA: ${{ github.event.pull_request.base.sha }}
          HEAD_SHA: ${{ github.event.pull_request.head.sha }}
        run: |
          # The file list is written before it is matched, so a failing
          # `git diff` fails this step instead of reading as "no change".
          changed_files="$RUNNER_TEMP/video-producer-changed-files.txt"
          git diff --name-only "$BASE_SHA...$HEAD_SHA" > "$changed_files"
          # src/, shared/, packages/ and public/ are the product roots the
          # producer's product build compiles from, as listed in
          # apps/ava-video-producer/scripts/lib/ProductSources.ts. The root
          # files are the ones pnpm install, TypeScript and the product
          # build's Lingui macro read. This workflow is listed so a change to
          # the job runs the job.
          set +e
          grep -Eq \
            -e '^apps/ava-video-producer/' \
            -e '^(src|shared|packages|public)/' \
            -e '^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc)$' \
            -e '^tsconfig[^/]*\.json$' \
            -e '^lingui\.config\.ts$' \
            -e '^\.env\.video-producer\.example$' \
            -e '^\.github/workflows/pr-develop\.yaml$' \
            "$changed_files"
          match_status=$?
          set -e
          case "$match_status" in
            0) echo "changed=true" >> "$GITHUB_OUTPUT" ;;
            1) echo "changed=false" >> "$GITHUB_OUTPUT" ;;
            *) exit "$match_status" ;;
          esac
```

- [ ] **Step 5: Run the dry run and watch it pass**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
"$TOOLS/dryRunChangeDetection.sh" > "$EVIDENCE/task6-change-detection.txt" 2>&1; echo "exit=$?"
cat "$EVIDENCE/task6-change-detection.txt"
```

Expected: `exit=0` and five `PASS` lines (`changed=true`, `changed=false`, `changed=false`, `changed=true`, `red(exit 128)`).

- [ ] **Step 6: Lint the workflow**

From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
actionlint .github/workflows/pr-develop.yaml
```

Expected: exactly one finding, `constant expression "false" in condition` at the existing `pr-test-e2e` `if: false` (outside M10). `shellcheck` is on `PATH`, so `actionlint` also checks the new `run:` script.

- [ ] **Step 7: Commit**

From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
git add .github/workflows/pr-develop.yaml
git commit -m "chore(ava-video-producer): detect video producer changes in pull request CI" -m "A new video-producer-changes job diffs the pull request against its base and reports whether it touches the producer, the product roots its build compiles from, or the root files install, TypeScript and the Lingui macro read. A failing diff fails the job instead of skipping the suite." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: The `test-video-producer` job

help-me-pick: implement L2 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: yes (credentials)

Spec design sections 4.2 to 4.5, decisions M10-Q1, M10-Q3, M10-D1, M10-D3, M10-D4 and M10-D5. Depends on Task 6.

**Files:**
- Modify: `.github/workflows/pr-develop.yaml` (append only)
- Create (not committed): `$TOOLS/dryRunKeyFile.sh`

- [ ] **Step 1: Write `$TOOLS/dryRunKeyFile.sh`**

```bash
#!/usr/bin/env bash
# Runs the test-video-producer job's key-file step with inert values in an
# empty environment and checks the outcomes the spec requires. Prints one
# PASS or FAIL line per check and exits with the number of FAILs.
# Usage: dryRunKeyFile.sh
set -uo pipefail
worktree=/Users/pablo/src/worktrees/avandar/feat/fs-m10-suite-ci
tools="$(cd "$(dirname "$0")" && pwd)"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
cd "$worktree" || exit 1
node "$tools/extractWorkflowStep.mjs" .github/workflows/pr-develop.yaml \
  test-video-producer "Write the Remotion license key file" "$scratch/keyfile.sh" || exit 1
inert_public="rm_pub_m10_dry_run_fixture"
inert_private="rm_sec_m10.dry-run/private+fixture=="
key_file="$scratch/runner/remotion-license.env"
failures=0
_run_step() {
  rm -rf "$scratch/runner"
  mkdir "$scratch/runner"
  env -i PATH="$PATH" RUNNER_TEMP="$scratch/runner" \
    REMOTION_PUBLIC_KEY="$1" REMOTION_PRIVATE_KEY="$2" \
    bash --noprofile --norc -eo pipefail "$scratch/keyfile.sh" > "$scratch/step.out" 2>&1
}
_check() {
  if [ "$1" -eq 0 ]; then
    echo "PASS $2"
  else
    echo "FAIL $2"
    failures=$((failures + 1))
  fi
}
_run_step "$inert_public" "$inert_private"
status=$?
_check "$status" "valid values exit 0 (exit $status)"
[ ! -s "$scratch/step.out" ]
_check $? "valid values print nothing"
[ "$(stat -f %Lp "$key_file" 2>/dev/null)" = 600 ]
_check $? "the key file has mode 0600"
(cd apps/ava-video-producer &&
  env -i PATH="$PATH" HOME="$HOME" REMOTION_KEYS_FILE="$key_file" \
    node --import tsx scripts/requireLicense.ts > "$scratch/guard.out" 2>&1)
guard_status=$?
_check "$guard_status" "the licence guard accepts the key file (exit $guard_status)"
_run_step "$inert_public" ""
status=$?
[ "$status" -ne 0 ] &&
  grep -q '^::error::The REMOTION_PUBLIC_KEY and REMOTION_PRIVATE_KEY repository secrets are required' "$scratch/step.out" &&
  [ ! -e "$key_file" ]
_check $? "an empty value exits non-zero with the annotation and writes no file (exit $status)"
_run_step "$inert_public" "rm_sec_m10'quote"
status=$?
[ "$status" -ne 0 ] &&
  grep -q '^::error::A Remotion license secret contains a quote or a line break' "$scratch/step.out" &&
  [ ! -e "$key_file" ]
_check $? "a value with a quote exits non-zero and writes no file (exit $status)"
exit "$failures"
```

- [ ] **Step 2: Run the dry run and watch it fail**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
chmod +x "$TOOLS/dryRunKeyFile.sh"
"$TOOLS/dryRunKeyFile.sh"; echo "exit=$?"
```

Expected: `No run step "Write the Remotion license key file" in job "test-video-producer".` and `exit=1`.

- [ ] **Step 3: Append the job after `video-producer-changes`**

```yaml

  # Runs the video producer suite (`pnpm test` in apps/ava-video-producer),
  # including the font manifest digest test, when the pull request changes the
  # producer or what it builds from. The font gates that need a reference
  # browser or Python (fonts:oracle, fonts:verify, fonts:test) stay manual.
  # Pull requests from forks skip it: GitHub withholds the license secrets
  # from them. Not part of `test-quick`, so a skipped run never holds it up.
  test-video-producer:
    needs: [check-skip, video-producer-changes]
    if: >-
      needs.check-skip.outputs.should-skip != 'true' &&
      needs.video-producer-changes.outputs.changed == 'true' &&
      github.event.pull_request.head.repo.full_name == github.repository
    # Pinned for the reason `pr-test-e2e` gives: `ubuntu-latest` can resolve
    # to Ubuntu 26.04.
    runs-on: ubuntu-24.04
    timeout-minutes: 60
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - run: corepack enable
      - uses: actions/setup-node@v5
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: pnpm
          package-manager-cache: true
      - run: pnpm install --frozen-lockfile
      - name: Install ffmpeg and ffprobe
        run: sudo apt-get update && sudo apt-get install --yes --no-install-recommends ffmpeg
      # Written after `pnpm install`, so no dependency install script runs
      # while the key file exists.
      - name: Write the Remotion license key file
        env:
          REMOTION_PUBLIC_KEY: ${{ secrets.REMOTION_PUBLIC_KEY }}
          REMOTION_PRIVATE_KEY: ${{ secrets.REMOTION_PRIVATE_KEY }}
        run: |
          # Refuses empty values and values a single-quoted dotenv line cannot
          # hold. Prints fixed messages only, nothing derived from either value.
          if [ -z "$REMOTION_PUBLIC_KEY" ] || [ -z "$REMOTION_PRIVATE_KEY" ]; then
            echo "::error::The REMOTION_PUBLIC_KEY and REMOTION_PRIVATE_KEY repository secrets are required (Settings, Secrets and variables, Actions)."
            exit 1
          fi
          case "$REMOTION_PUBLIC_KEY$REMOTION_PRIVATE_KEY" in
            *"'"* | *$'\n'* | *$'\r'*)
              echo "::error::A Remotion license secret contains a quote or a line break, which the key file cannot hold."
              exit 1
              ;;
          esac
          umask 077
          printf "REMOTION_PUBLIC_KEY='%s'\nREMOTION_PRIVATE_KEY='%s'\n" \
            "$REMOTION_PUBLIC_KEY" "$REMOTION_PRIVATE_KEY" \
            > "$RUNNER_TEMP/remotion-license.env"
      - name: Run the producer suite
        working-directory: apps/ava-video-producer
        env:
          REMOTION_KEYS_FILE: ${{ runner.temp }}/remotion-license.env
        run: pnpm test
      - name: Remove the license key file
        if: always()
        run: rm -f "$RUNNER_TEMP/remotion-license.env"
```

- [ ] **Step 4: Run the dry run and watch it pass**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
"$TOOLS/dryRunKeyFile.sh" > "$EVIDENCE/task7-key-file.txt" 2>&1; echo "exit=$?"
cat "$EVIDENCE/task7-key-file.txt"
"$TOOLS/dryRunChangeDetection.sh"; echo "exit=$?"
```

Expected: `exit=0` and six `PASS` lines for the key file, then five `PASS` lines and `exit=0` for change detection.

- [ ] **Step 5: Lint the workflow**

From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
actionlint .github/workflows/pr-develop.yaml
```

Expected: only the existing `if: false` finding on `pr-test-e2e`.

- [ ] **Step 6: Review checklist (spec "Workflow dry check")**

From the repository root, run each check and record the result in `$EVIDENCE/task7-review-checklist.txt`:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
{
  echo "== secrets.REMOTION lines (expect exactly the two key-file env lines)"
  grep -n 'secrets\.REMOTION' .github/workflows/pr-develop.yaml
  echo "== secrets expressions inside run scripts of the new jobs (expect none)"
  node --input-type=module -e '
    import fs from "node:fs";
    import { createRequire } from "node:module";
    const { parse } = createRequire(`${process.cwd()}/apps/ava-video-producer/package.json`)("yaml");
    const jobs = parse(fs.readFileSync(".github/workflows/pr-develop.yaml", "utf8")).jobs;
    ["video-producer-changes", "test-video-producer"].forEach((jobId) => {
      jobs[jobId].steps.filter((step) => {
        return (step.run ?? "").includes("${{");
      }).forEach((step) => {
        console.log(`${jobId}: ${step.name ?? step.id ?? step.run.slice(0, 40)}`);
      });
    });
  '
  echo "== triggers (expect pull_request only, no pull_request_target)"
  sed -n '/^on:/,/^env:/p' .github/workflows/pr-develop.yaml
  grep -n "pull_request_target" .github/workflows/pr-develop.yaml
  echo "== fork condition (expect one line)"
  grep -n "head.repo.full_name == github.repository" .github/workflows/pr-develop.yaml
  echo "== permissions and checkout credentials in the new jobs (expect 2 and 2)"
  sed -n '/^  video-producer-changes:/,$p' .github/workflows/pr-develop.yaml | grep -c "contents: read"
  sed -n '/^  video-producer-changes:/,$p' .github/workflows/pr-develop.yaml | grep -c "persist-credentials: false"
  echo "== removed or changed lines against the start revision (expect 0)"
  git diff 6a45715c8971b8f7dde79d8a8b6fdd92946a44c8 -- .github/workflows/pr-develop.yaml | grep -c '^-[^-]'
  echo "== test-quick needs (expect unchanged)"
  grep -n "needs: \[test-frontend, test-workspace-suites, test-db\]" .github/workflows/pr-develop.yaml
  echo "== skip-licence variables added on this branch (expect none)"
  git diff 6a45715c8971b8f7dde79d8a8b6fdd92946a44c8 -- . ':!docs/superpowers' | grep '^+' | grep -i -E "skip.?licen[cs]e"
} 2>&1 | tee "$EVIDENCE/task7-review-checklist.txt"
```

Then read both new jobs once more for anything that prints a value: no `echo` or `printf` of either key variable to the log, no `cat` of the key file, no `set -x`, no `::add-mask::` or `::debug::` with a value, no length or prefix output.

- [ ] **Step 7: Commit**

From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
git add .github/workflows/pr-develop.yaml
git commit -m "chore(ava-video-producer): run the video producer suite in pull request CI" -m "A new test-video-producer job runs pnpm test in apps/ava-video-producer, including the font manifest digest test, when video-producer-changes reports a change and check-skip allows it. One step writes the Remotion secrets to a 0600 key file in the runner's temporary folder, and the test step receives only its path in REMOTION_KEYS_FILE. Fork pull requests skip the job, and test-quick is unchanged." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Docs that travel with the change

help-me-pick: implement L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec design section 5. The help text changed in Task 4.

**Files:**
- Modify: `README.md` (licence section)
- Modify: `docs/font-system/font-assets.md` ("Regression checks")

- [ ] **Step 1: README, licence section**

Replace:

```markdown
assembled, preserving them across Studio config reloads. Environment variables
take precedence over the file for CI. An explicit
file override is available without copying credentials between worktrees:
```

with:

```markdown
assembled, preserving them across Studio config reloads. Environment variables
take precedence over the key file. An explicit
file override is available without copying credentials between worktrees:
```

Then insert this paragraph after the `REMOTION_KEYS_FILE=/absolute/path/to/.env.local pnpm showcase` code block, before the paragraph that starts "`pnpm studio` and `pnpm studio:licensed`":

```markdown
Pull requests that change the producer, the product source it builds from
(`src/`, `shared/`, `packages/` or `public/` at the workspace root) or the
workspace's install and build configuration run `pnpm test` in CI, in the
`test-video-producer` job of `.github/workflows/pr-develop.yaml`. CI supplies
the keys through the same file override. One step writes the
`REMOTION_PUBLIC_KEY` and `REMOTION_PRIVATE_KEY` repository secrets to a key
file in the runner's temporary folder that only the runner user can read
(mode 0600), and the test step receives only the file's path in
`REMOTION_KEYS_FILE`. The key values never enter the test step's environment,
and no step prints them. Pull requests from forks skip the job, because GitHub
withholds secrets from them. The font gates (`fonts:oracle`, `fonts:verify`
and `fonts:test`) stay manual.
```

- [ ] **Step 2: `docs/font-system/font-assets.md`**

Replace:

```markdown
Current repository CI does not execute the producer suite; no CI setup is
changed. Any future CI job running the font gate must run the same bootstrap.
```

with:

```markdown
Pull request CI runs the ordinary producer suite, including the font manifest
digest test, in the `test-video-producer` job of
`.github/workflows/pr-develop.yaml`. It does not run this gate. Any future CI
job running the font gate must run the same bootstrap.
```

- [ ] **Step 3: Search the inventories for other descriptions**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
grep -rn -e "ShowcaseFilms.load" -e "theme-colors" -e "CI does not" -e "for CI" -e "10 s" -e "10 seconds" -e "120 s" -e "120000" -e "spawnSync" README.md AGENTS.md docs ../../docs/video-producer-nomenclature.md | grep -v -e "docs/superpowers/" -e "docs/motion-atlas/" -e "implementation-source-reports"
```

Expected hits and their disposition, none needing a change:

| Hit | Why it stays |
| --- | --- |
| `docs/motion-vocabulary.md`: `ShowcaseFilms.load` returns a `helper` film, colours from `theme-colors.json` | Still true. It does not describe the themes source |
| `docs/theme-coverage/review.md`: the product's `theme-colors.json` | A review record of the palette, not of how it is generated |

Any other hit that describes the `test` command's prerequisites, `ShowcaseFilms.load`'s theme source, the suite's spawn limits, or CI for the producer is updated in this step.

- [ ] **Step 4: Commit**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
git add README.md docs/font-system/font-assets.md
git commit -m "docs(ava-video-producer): describe the producer suite in pull request CI" -m "The README's licence section says how CI supplies the keys through a 0600 key file named by REMOTION_KEYS_FILE and which pull requests run pnpm test. The font asset doc no longer says CI never runs the producer suite." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Type checks, strict lint and formatting before acceptance

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Run each command alone. The acceptance runs certify the head these checks pass on.

**Files:** none changed unless a check fails.

- [ ] **Step 1: Type checks**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
pnpm typecheck > "$EVIDENCE/task9-typecheck.log" 2>&1; echo "exit=$?"
tail -n 20 "$EVIDENCE/task9-typecheck.log"
```

Expected: `exit=0` with no TypeScript errors. It runs the licence guard and a real-tree showcase build first.

- [ ] **Step 2: Strict lint**

From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
pnpm lint > "$EVIDENCE/task9-lint.log" 2>&1; echo "exit=$?"
tail -n 20 "$EVIDENCE/task9-lint.log"
```

Expected: `exit=0`, oxlint reports 0 errors with unused disable directives as errors, and stylelint passes. The trailing react-doctor step is advisory (`|| true`).

- [ ] **Step 3: Formatting of every touched TypeScript and JavaScript file**

From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
git diff --name-only 6a45715c8971b8f7dde79d8a8b6fdd92946a44c8..HEAD -- 'apps/ava-video-producer/**/*.ts' 'apps/ava-video-producer/**/*.mjs' | xargs pnpm format:oxfmt --check
```

Expected: every listed file formatted.

- [ ] **Step 4: Workflow lint**

From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
actionlint .github/workflows/pr-develop.yaml
```

Expected: only the existing `if: false` finding.

- [ ] **Step 5: Diff guard**

From the repository root:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
cd "$WORKTREE"
git diff --stat 6a45715c8971b8f7dde79d8a8b6fdd92946a44c8..HEAD
git status --porcelain
```

Expected: the stat lists only the files in this plan's Files table and the spec, and the status is empty.

- [ ] **Step 6: If any check forced a change**

Commit the fix with its own Conventional Commit, then rerun this task from Step 1.

---

### Task 10: Acceptance tools

help-me-pick: implement L1 (hours=0.4 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Not committed. Spec acceptance steps 1 to 9, plan decision P5. Depends on Task 1.

**Files:** create `$TOOLS/runAcceptance.sh` and `$TOOLS/checkAcceptanceRun.mjs`.

- [ ] **Step 1: Write `$TOOLS/checkAcceptanceRun.mjs`**

```js
// Prints the M10 acceptance summary for one run as JSON, from the files
// runAcceptance.sh wrote: <prefix>.log, .events.log, .junit.xml and .meta.
// Exits 0 when the run passes (spec acceptance steps 6, 7 and 9).
// Usage: node checkAcceptanceRun.mjs <run prefix>
import fs from "node:fs";

// The spec's "Time limits" files that hold a test. The spawn in
// StudioLicenseTestHelpers runs inside producer-commands-require-valid-license.
const SPAWN_LIMIT_TEST_FILES = [
  "scripts/__tests__/producer-commands-require-valid-license.integration.test.ts",
  "scripts/__tests__/composition-output-paths-stop-before-license.integration.test.ts",
  "scripts/__tests__/direct-help-precedes-license-and-effects.integration.test.ts",
  "scripts/__tests__/help-consults-no-business-configuration.integration.test.ts",
  "scripts/__tests__/invalid-public-options-stop-before-work.integration.test.ts",
  "scripts/__tests__/license-loading-synchronizes-root-environment.integration.test.ts",
  "scripts/__tests__/package-help-precedes-license-and-builds.integration.test.ts",
  "scripts/__tests__/package-work-preserves-prerequisites.integration.test.ts",
  "scripts/__tests__/shared-cli-navigation-and-search.integration.test.ts",
  "scripts/__tests__/terminal-cli-preserves-batched-input.integration.test.ts",
  "scripts/newVideo/__tests__/new-project-failures-preserve-unowned-files.integration.test.ts",
];
const PORT_TEST =
  "an occupied showcase port exits with actionable guidance and no build errors";
const DIGEST_TEST_FILE =
  "src/textMetrics/__tests__/fontManifestDigests.integration.test.ts";
const ALLOWED_ANY_TIME = [
  /^out(\/|$)/,
  /^\.env\.local$/,
  /^\.env\.local\.\d+\.tmp$/,
];
const ALLOWED_BEFORE_FIRST_RESULT = [
  /^src\/avandar\/generated(\/|$)/,
  /^src\/gallery\/theme-colors\.json$/,
];

const prefix = process.argv[2];
const read = (suffix) => {
  return fs.readFileSync(`${prefix}${suffix}`, "utf8");
};
const lines = (suffix) => {
  return read(suffix).split("\n").filter(Boolean);
};
const matchesAny = (patterns, file) => {
  return patterns.some((pattern) => {
    return pattern.test(file);
  });
};
const logLines = lines(".log").map((line) => {
  const space = line.indexOf(" ");
  return { stamp: line.slice(0, space), text: line.slice(space + 1) };
});
const counts = Object.fromEntries(
  logLines
    .map(({ text }) => {
      return text.match(
        /^ℹ (tests|pass|fail|cancelled|skipped|todo|duration_ms) ([\d.]+)$/,
      );
    })
    .filter(Boolean)
    .map((match) => {
      return [match[1], Number(match[2])];
    }),
);
const wallLine = logLines.find(({ text }) => {
  return /^real [\d.]+$/.test(text);
});
const firstResultStamp = logLines.find(({ text }) => {
  return /^\s*[✔✖]/.test(text);
})?.stamp;
const events = lines(".events.log")
  .map((line) => {
    const [stamp, type, ...rest] = line.split(" ");
    return { stamp, type, file: rest.join(" ") };
  })
  .filter((event) => {
    return event.type !== "ready";
  });
const realTreeWrites = events.filter((event) => {
  return (
    !matchesAny(ALLOWED_ANY_TIME, event.file) &&
    !matchesAny(ALLOWED_BEFORE_FIRST_RESULT, event.file)
  );
});
const lateGeneratedWrites = events.filter((event) => {
  return (
    matchesAny(ALLOWED_BEFORE_FIRST_RESULT, event.file) &&
    !(firstResultStamp && event.stamp < firstResultStamp)
  );
});
const cases = [...read(".junit.xml").matchAll(/<testcase\b([^>]*?)\/?>/g)].map(
  (match) => {
    return Object.fromEntries(
      [...match[1].matchAll(/(\w+)="([^"]*)"/g)].map((attribute) => {
        return [attribute[1], attribute[2]];
      }),
    );
  },
);
const isInFile = (testCase, file) => {
  return (testCase.file ?? "").endsWith(`/apps/ava-video-producer/${file}`);
};
const spawnCases = cases.filter((testCase) => {
  return SPAWN_LIMIT_TEST_FILES.some((file) => {
    return isInFile(testCase, file);
  });
});
const slowestSpawn = spawnCases.reduce(
  (slowest, testCase) => {
    return Number(testCase.time) > Number(slowest.time) ? testCase : slowest;
  },
  { time: "0" },
);
const portTest = cases.find((testCase) => {
  return testCase.name === PORT_TEST;
});
const meta = Object.fromEntries(
  lines(".meta").map((line) => {
    const equals = line.indexOf("=");
    return [line.slice(0, equals), line.slice(equals + 1)];
  }),
);
const summary = {
  head: meta.head,
  start: meta.start,
  loadBefore: meta.uptime,
  tsxStartSeconds: meta.tsx_start,
  tsxStartAfterClearSeconds: meta.tsx_start_after_clear ?? null,
  exit: Number(meta.exit),
  wallSeconds: wallLine ? Number(wallLine.text.split(" ")[1]) : null,
  durationMs: counts.duration_ms,
  tests: counts.tests,
  pass: counts.pass,
  fail: counts.fail,
  statusBefore: meta.status_before,
  statusAfter: meta.status_after,
  firstResultStamp,
  realTreeWrites,
  lateGeneratedWrites,
  spawnCaseCount: spawnCases.length,
  slowestSpawnSeconds: Number(slowestSpawn.time),
  slowestSpawnTest: slowestSpawn.name ?? null,
  portTestSeconds: portTest ? Number(portTest.time) : null,
  digestCaseCount: cases.filter((testCase) => {
    return isInFile(testCase, DIGEST_TEST_FILE);
  }).length,
  gateCaseCount: cases.filter((testCase) => {
    return /\/tests\/font-(oracle|generation)\//.test(testCase.file ?? "");
  }).length,
};
summary.treeCheck =
  realTreeWrites.length === 0 &&
  lateGeneratedWrites.length === 0 &&
  summary.statusBefore === "0" &&
  summary.statusAfter === "0";
summary.passed =
  summary.exit === 0 &&
  summary.fail === 0 &&
  summary.treeCheck &&
  summary.digestCaseCount >= 3 &&
  summary.gateCaseCount === 0;
summary.headroom =
  summary.slowestSpawnSeconds <= 45 &&
  summary.portTestSeconds !== null &&
  summary.portTestSeconds <= 180;
console.log(JSON.stringify(summary, null, 2));
process.exitCode = summary.passed ? 0 : 1;
```

- [ ] **Step 2: Write `$TOOLS/runAcceptance.sh`**

```bash
#!/usr/bin/env bash
# One M10 acceptance run of the producer suite (spec acceptance steps 1 to 9),
# in the M10 worktree only. Writes run-<n>.* files into the evidence folder.
# Usage: runAcceptance.sh <run number>
set -uo pipefail
run_number="$1"
worktree=/Users/pablo/src/worktrees/avandar/feat/fs-m10-suite-ci
evidence=/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance
tools="$evidence/tools"
prefix="$evidence/run-$run_number"
cd "$worktree/apps/ava-video-producer" || exit 1
if [ "$(git rev-parse --show-toplevel)" != "$worktree" ]; then
  echo "Refusing: not the M10 worktree." >&2
  exit 1
fi
if [ -e "$prefix.log" ]; then
  echo "Refusing: $prefix.log exists. Use the next run number." >&2
  exit 1
fi
# Step 1: head, time, load, and no other test run on the machine.
ps -axo pid=,etime=,command= |
  grep -E -- "node .*--test( |$)|runProducerCommand\.mjs|scripts/testing/runProducerTests" |
  grep -v -e "grep" -e "runAcceptance" > "$prefix.ps"
if grep -qE -- "--test( |$)" "$prefix.ps"; then
  echo "Refusing: a node --test run is active (see $prefix.ps)." >&2
  exit 1
fi
{
  echo "head=$(git rev-parse HEAD)"
  echo "start=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "uptime=$(uptime)"
  echo "status_before=$(git status --porcelain | wc -l | tr -d ' ')"
} > "$prefix.meta"
# Step 2: tsx start time, three times. Clear the tsx cache if any start
# takes more than 2 seconds, then time it again.
_time_tsx() {
  for _ in 1 2 3; do
    /usr/bin/time -p node --import tsx -e 1 2>&1 >/dev/null |
      awk '/^real/ { printf "%s ", $2 }'
  done
}
tsx_start="$(_time_tsx)"
echo "tsx_start=$tsx_start" >> "$prefix.meta"
if echo "$tsx_start" | awk '{ for (i = 1; i <= NF; i++) if ($i > 2) slow = 1 } END { exit !slow }'; then
  find /tmp/tsx-501 -mindepth 1 -delete
  echo "tsx_start_after_clear=$(_time_tsx)" >> "$prefix.meta"
fi
# Step 3: remove only the ignored generated outputs under three paths.
git clean -fdX -- out src/avandar/generated src/gallery/theme-colors.json > "$prefix.clean"
# Steps 4 to 6: the suite under the file-event logger, lines timestamped.
"$tools/watchDuring.sh" "$PWD" "$prefix.events.log" \
  "$tools/runSuite.sh" "$prefix" \
  --test-reporter=spec --test-reporter-destination=stdout \
  --test-reporter=junit "--test-reporter-destination=$prefix.junit.xml"
echo "exit=$?" >> "$prefix.meta"
echo "status_after=$(git status --porcelain | wc -l | tr -d ' ')" >> "$prefix.meta"
# Steps 7 to 9.
node "$tools/checkAcceptanceRun.mjs" "$prefix" | tee "$prefix.summary.json"
exit "${PIPESTATUS[0]}"
```

- [ ] **Step 3: Make it executable and check the tool against a short run**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
chmod +x "$TOOLS/runAcceptance.sh"
"$TOOLS/watchDuring.sh" "$PWD" "$EVIDENCE/tools-check.events.log" "$TOOLS/runSuite.sh" "$EVIDENCE/tools-check" --test-shard=1/100000 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit "--test-reporter-destination=$EVIDENCE/tools-check.junit.xml"; echo "exit=$?"
printf 'head=%s\nstart=check\nuptime=check\nstatus_before=0\nstatus_after=0\nexit=0\ntsx_start=check\n' "$(git rev-parse HEAD)" > "$EVIDENCE/tools-check.meta"
node "$TOOLS/checkAcceptanceRun.mjs" "$EVIDENCE/tools-check"; echo "check_exit=$?"
```

Expected: `exit=0`. The summary prints counts for one file, `wallSeconds` as a number, `firstResultStamp` set, `realTreeWrites` empty, and `check_exit=1` only because `digestCaseCount` is 0 for a one-file shard. Then remove the check files: `rm -f "$EVIDENCE"/tools-check.*`.

---

### Task 11: Three consecutive full parallel runs

help-me-pick: implement L2 (hours=1.5 cause=unknown material=familiar stakes=none verified=no)

High-risk: no

Spec "Acceptance, Local". Depends on Tasks 2 to 10. Each run takes about 15 minutes. Run them one at a time, with nothing else heavy on the machine, and nothing else running in this worktree.

**Files:** none changed unless a run fails.

- [ ] **Step 1: Run 1**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
git status --porcelain
"$TOOLS/runAcceptance.sh" 1; echo "acceptance_exit=$?"
```

Expected: an empty status first, then a summary with `"passed": true` and `acceptance_exit=0`. Read `run-1.ps`: at most the coordinator checkout's showcase server appears there, idle. Any other producer command means the run was not alone. Discard it (keep its files, renamed `run-1.discarded.*`) and repeat with the next number.

- [ ] **Step 2: Run 2**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
"$TOOLS/runAcceptance.sh" 2; echo "acceptance_exit=$?"
```

Same expectations as run 1.

- [ ] **Step 3: Run 3**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
"$TOOLS/runAcceptance.sh" 3; echo "acceptance_exit=$?"
```

Same expectations as run 1.

- [ ] **Step 4: Check headroom**

For each run read `slowestSpawnSeconds` (at most 45, half the spawned-script limit) and `portTestSeconds` (at most 180, half the showcase build limit). `"headroom": true` in every summary is the expected result. A run outside the headroom still counts. Report the measured numbers to the controller with `orca orchestration ask` before the milestone closes, so the limit is reconsidered. Never lower a limit to fit.

- [ ] **Step 5: If a run fails**

Keep the failing run's files and record its failures. Use `superpowers:systematic-debugging` on the first failure in that run. Then:

| Cause | Action |
| --- | --- |
| Another spawn limit or real-tree writer of the kinds the spec covers | Fix it test-first as a new task in this plan's style, commit, rerun Task 9, then start again at run number `n+1` with the count at zero |
| An in-process watcher wait (`watchShowcaseSite.test.ts` 20 s, the stock-contracts watch test 60 s) | Ask the controller before changing it. The spec keeps them unless a run shows one failing |
| A machine condition (slow tsx start that a cache clear fixes, another heavy process) | Record it, fix the condition, discard the run, and rerun with the next number |
| Anything else, or a fix outside the Files table | Ask the controller with the evidence before changing code |

Three consecutive passing runs meet the criterion.

---

### Task 12: Acceptance record and end-of-milestone check

help-me-pick: implement L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** create `$EVIDENCE/summary.md` (not committed).

- [ ] **Step 1: Write the summary table**

Replace `1 2 3` with the three passing run numbers:

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
node --input-type=module -e '
import fs from "node:fs";
const [evidence, ...runs] = process.argv.slice(1);
const header = [
  "| Run | Head | Start | Load before | tsx start | Command | Wall | `duration_ms` | Tests / fail | Exit | Tree check | Slowest spawn / port test |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
];
const rows = runs.map((run) => {
  const s = JSON.parse(fs.readFileSync(`${evidence}/run-${run}.summary.json`, "utf8"));
  const load = s.loadBefore.replace(/^.*load averages?: /, "");
  const tsx = s.tsxStartAfterClearSeconds ? `${s.tsxStartSeconds}(cleared: ${s.tsxStartAfterClearSeconds})` : s.tsxStartSeconds;
  return `| ${run} | \`${s.head.slice(0, 9)}\` | ${s.start} | ${load} | ${tsx.trim()} | \`pnpm test\` with spec and JUnit reporters | ${s.wallSeconds} s | ${Math.round(s.durationMs)} | ${s.tests} / ${s.fail} | ${s.exit} | ${s.treeCheck ? "clean" : "FAIL"} | ${s.slowestSpawnSeconds.toFixed(1)} s / ${s.portTestSeconds.toFixed(1)} s |`;
});
fs.writeFileSync(`${evidence}/summary.md`, `${[...header, ...rows].join("\n")}\n`);
console.log(fs.readFileSync(`${evidence}/summary.md`, "utf8"));
' "$EVIDENCE" 1 2 3
```

Expected: three rows on the same head, each with exit `0`, fail `0`, tree check `clean`.

- [ ] **Step 2: Confirm the head is unchanged since the checks**

```bash
source /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/tools/env.sh
git log --oneline -1
git status --porcelain
```

Expected: the head in all three summary rows, and an empty status. A later change to anything other than Markdown under a `docs/` directory reruns Task 9 and all three acceptance runs on the new head.

- [ ] **Step 3: Report**

Give the controller the summary table, the evidence folder path, the dry-run outputs (`task6-change-detection.txt`, `task7-key-file.txt`, `task7-review-checklist.txt`), the Task 3 and Task 4 red/green logs, and any headroom question from Task 11 Step 4. The walkthrough carries the summary table.

---

## Final review

help-me-pick: bug-hunting-and-code-review L3 (hours=1.5 cause=unknown material=familiar stakes=none verified=no)

Review the branch from the start revision `6a45715c8` to HEAD after Task 12. Then run `super-wrapper`'s "Finishing a plan" sequence (`avandar-code-review`, then the full `review-prep`), which the controller owns.

| Check | How |
| --- | --- |
| No test writes into the real tree | The three event logs show only `out/`, `.env.local` and the two generated paths before the first result, and `git status` stayed empty |
| The parity test never touches `themes/` | Task 3 red and green event logs |
| `ShowcaseFilms.load` defaults are unchanged | Every existing caller passes no `themesDirectory`, and `loadVideoThemeSnapshot` still defaults to the app's `themes/`. The stock fingerprint still hashes the real `themes/` |
| The palette prerequisite runs after the guard and before enumeration | `runProducerTestsCommand.ts` order, Task 4 green event log |
| One palette path | `git grep -n "theme-colors.json" -- apps/ava-video-producer/scripts` finds only `makeShowcasePathsFromAppRoot.ts`. The fixture's stub reader in `tests/createShowcaseFixture.ts` reads the copied file by its own relative URL, which is unchanged |
| Every 8 or 10 s spawn limit uses the shared module | Task 5 Step 3 counts |
| Workflow security | Task 7 review checklist, plus a read of both jobs for anything that prints a key value |
| Existing jobs untouched | `git diff 6a45715c8 -- .github/workflows/pr-develop.yaml` shows only added lines after `review-skills` |
| Renders with the real key | Plan decision P8 still holds: no new test reaches `bundle`, `selectComposition`, `renderStill`, `renderMedia` or `renderFrames` with the guard's key |
| Docs travel with the code | Help text, README licence section, `font-assets.md` |
| Repository rules | Functions of 45 lines or fewer, `_` prefixes, block-bodied arrows, docstrings that say what each export is for, no em dashes, Conventional Commit subjects with the trailer |

## Spec coverage

| Spec item | Task |
| --- | --- |
| Design 1: themes directory on `ShowcaseFilms.load` | 2 |
| Design 1: parity test uses its own copy | 3 |
| Design 2: palette before any test, one path definition, help text | 4 |
| Design 3: shared limits, 18 sites, occupied-port timer | 5 |
| Design 4.1: `video-producer-changes`, path list, `ProductSources.ts` comment, root files confirmed | 6, plan decision P2 |
| Design 4.2 to 4.5: `test-video-producer`, gating, runner, ffmpeg, timeout, key file, forks | 7 |
| Design 5: README, help text, inventory search | 4, 8 |
| Test-first table | 2, 3, 4 (red and green), 5 (no deterministic red, acceptance evidence) |
| Acceptance, local: three runs, steps 1 to 9, evidence and summary table | 10, 11, 12 |
| Acceptance, workflow dry check: `actionlint`, change-detection scenarios, key-file scenarios, review checklist | 6, 7, 9 |
| Risks: renders with the real key | Plan decision P8, final review |
| End-of-milestone verification: typecheck, strict lint, full suite | 9, 11, 12 |
| CI proof at the end of the run | Coordinator, below |

## CI proof (coordinator, end of the run)

Not part of this plan's tasks. On the single authorized push of `feat/video-producer-font-system`, PR 338's `pull_request` run proves the job. Record that `video-producer-changes` reported `true`, that `test-video-producer` ran and passed with its duration, that the digest test appears in the job log, and that the log contains neither key value. A Linux-only failure becomes a finding with its fix or a follow-up. A run over 30 minutes becomes a follow-up to shard with `--test-shard`.

## Notes for the reviewer

- **Overlap with M3.** M3 may change `stockPreviewDeliveryParity.integration.test.ts` and nearby `ShowcaseFilms` code. Task 3 keeps its diff to the second test, the imports and the deleted `THEMES_DIR` constant so the later merge has little to resolve.
- **Task order.** Tasks 2 to 5 are independent code changes. Task 6 commits after them, so the dry run's first scenario sees producer changes. Task 9 precedes the acceptance runs, so the runs certify the final head.
