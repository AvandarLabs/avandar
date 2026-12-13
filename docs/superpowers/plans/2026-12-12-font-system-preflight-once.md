# Font System M6: Preflight Runs Once per Command, Slow Presets Profiled. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task, with `super-wrapper` choosing the execution mode. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each `video` and `motion` CLI command checks a plan's text fit once, at its entry point, and one check measures each distinct text slot once, so Linked Parameter Rehearsal lands within five times the median sampled check under every theme. Nothing a user sees, renders or exports changes.

**Architecture:** `getRenderedTextFitReport` keeps a per-call memo around its measure function, keyed by an exact JSON of the slot. `runVideoCommand` loads one theme snapshot, validates the plan with it and hands it to `runPictureCommand`; `preview()`, `render()` and `runPictureRender()` lose their repeat checks and the props-file fallback. `previewMotionRequests` and `renderMotionRequests` lose theirs, and `runMotionCommand(argv)` is exported so tests drive both CLIs in-process. Both fit caches stay, each with a docstring saying which repeat it saves.

**Tech Stack:** Node `node:test` with `tsx`, React 19 server rendering (`renderToStaticMarkup`), zod 4, TypeScript, oxlint and oxfmt, V8 precise coverage for the measurement scripts.

**Spec:** [`docs/superpowers/specs/2026-12-10-font-system-preflight-once-design.md`](../specs/2026-12-10-font-system-preflight-once-design.md) (commit `7bd808e37`, approved; decisions M6-D1 to M6-D10 settled). **Start revision:** `6f4774d1905ce2cbf3069b14df652aec7dfbc831`. **Linear:** `AVA-789`.

---

## Ground rules

- **Paths and working directory.** Paths are relative to `apps/ava-video-producer` unless they start with `docs/superpowers`, `docs/roadmaps` or the step says "(repository root)". The worktree is `/Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once`.
- **Start every command block with the shared setup.** Agent shells keep no variables, functions or directory between calls:

  ```bash
  cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once/apps/ava-video-producer
  EVIDENCE=/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m6-impl; mkdir -p "$EVIDENCE"
  SCRIPTS="$EVIDENCE/scratchpad"
  START=6f4774d1905ce2cbf3069b14df652aec7dfbc831
  BASELINES=/Users/pablo/jpsyx-downloads/font-paint-measured-worktree-evidence/font-paint-measured-bulk/paint-measured/task-17-evidence/baselines
  _machineState() { { echo "== $1"; date -u; uptime; echo "-- pgrep"; pgrep -fl "node --tes[t]|theme:parit[y]|comparePaintMeasure[d]|remotio[n]"; echo "-- busiest"; ps -Ao pcpu,comm -r | head -6; } >> "$EVIDENCE/machine-state.txt"; }
  ```

  `$EVIDENCE` holds logs and measurement scripts only. It is never committed. The bracket in each `pgrep` word keeps the pattern from matching the agent shell's own `zsh -c` command line, which contains the pattern text; without it the idle check never passes.
- **Node.** Run `node --version` once per session. It must print `v24.x`. If it prints `v26`, prefix every node, pnpm and npx command with `PATH="$HOME/.nvm/versions/node/v24.18.0/bin:$PATH"`.
- **Focused test command.** `node --import tsx --import ./scripts/yaml/registerYaml.ts --test <file> [<file>...]` from `apps/ava-video-producer`. Spell every file out (zsh does not split an unquoted variable into words). If a run fails because `src/gallery/theme-colors.json` or `src/avandar/generated/` is missing, run Task 1 Step 2 again.
- **Per-task checks.** After a task's focused tests, from the repository root: `pnpm type-check:video-producer`, then `./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error <every touched .ts/.tsx/.mts file>` and `pnpm format:oxfmt --check <same files>` (paths prefixed with `apps/ava-video-producer/`). On a format difference run `pnpm format:oxfmt <files>` and recheck. Markdown is not checked by oxfmt.
- **Long runs.** The Bash tool's foreground limit is 10 minutes. Run anything longer (the all-frame timing, the conversion gate, the full suite) with `run_in_background` and wait for its completion notice. Never start the next heavy run before the last one finishes.
- **One heavy run at a time.** Never run two test runs, builds, type checks, lint runs, gate runs, timing runs or e2e runs at once in this worktree. Another milestone may be running on this machine: keep heavy runs serial. If a spawned script needs more than 10 seconds to start, time `node --import tsx -e "1"` and, when it is slow, clear `/tmp/tsx-501` with `find /tmp/tsx-501 -type f -delete`.
- **Timing runs.** Before every timing run, `pgrep -fl "node --tes[t]|theme:parit[y]|comparePaintMeasure[d]|remotio[n]"` must print nothing (another milestone's `node --test`, `theme:parity`, gate or Remotion render). If it prints a process, do not time: wait (check again every five minutes) until it prints nothing. Call `_machineState "<label>"` before and after every timing run. Discard and repeat any timing run during which another milestone's heavy job appears in the busiest list.
- **Ports.** A showcase server runs from the coordinator checkout on port 4273. Never stop, restart or load it. This plan serves nothing.
- **Credentials.** Never open, print, copy or create `.env.local` or `.env.video-producer.local`. Never add a skip-licence variable. Every executable entry point keeps the licence guard, and `requireLicense()` stays the first call in `runVideoCommand` and `runMotionCommand`.
- **No Supabase.** Never run a command that rebuilds, resets or reseeds a database.
- **Baselines.** Never edit the conversion gate baselines in place. Copy `$BASELINES` into a fresh folder under `$EVIDENCE` and point `RECORD_DIR` at the copy.
- **Commits.** One commit per task that changes files, on `feat/fs-m6-preflight-once`, Conventional Commit subject with the `ava-video-producer` scope. Each commit ends with a `Co-Authored-By` trailer naming the model that wrote the commit. The commands below show `Claude Opus 5.5`; replace it when another model commits. Never push, merge or rebase. Never put session or Slack links in commits.
- **Writing.** No em dashes in code, comments, docs or commit messages. Functions of 45 lines or fewer, files of 400 lines or fewer, `_` prefixes on private helpers, block-bodied arrows, no `for` or `while` loops in TypeScript, explicit return types on helpers. Comments describe the code as it is, never this plan, its task numbers or what the code used to do.
- **Scope.** Change only the files in the Files table. Never edit M5's files: `src/showcase/textFit/evaluateStageShotTextFit.ts`, the stage layout modules under `src/scenes/layout/`, the storyboard schema refinement under `src/storyboard/schema/`, the scene layouts, or `scripts/video/validate.ts` (M6 needs no edit there). Any other file needs the controller's approval first and is listed in the final report with a one-sentence reason.
- **Out of scope.** The `motion render all` `EMFILE` failure in `StockFingerprintModule` (M6-D10, deferred as high priority). The refusal inside the text primitives at draw time. The compositions' own preflight (`ThemedStoryFilm`, `StockClip`, `FilmComposition`). Keying the stock fit cache by request.

## Coordinator conditions

| Condition (spec signoff) | Where the plan meets it |
| --- | --- |
| The memo key covers every input the wrapped measure function reads within one call, or the plan shows with code evidence that an input from outside the slot is fixed for the call | P1 and [Memo key evidence](#memo-key-evidence). Task 2 Step 2 re-runs the searches before any edit |
| Full 170-preset conversion gate on the final head, from a scratch copy of the baselines | Task 9. Task 2 also runs a five-preset sample before and after the memo |
| In-process command tests use the existing licence test helper pattern, add no skip or bypass path, and keep `requireLicense` first in `runMotionCommand` | P7. Tasks 3 and 4 |
| No edits to M5's files; edits to `scripts/video/validate.ts` small | Files table (no `validate.ts` edit). Task 11 Step 1 proves the M5 paths unchanged |
| The `EMFILE` fingerprint issue stays out of scope (M6-D10) | Ground rule "Out of scope" |
| Red/green TDD per task | RED logs in Tasks 2, 3, 4 and 5. Task 6 changes comments only and Task 7 docs only, each said so in the task |
| Measured before and after timing and fit-pass counts: idle machine check, median of 3 or more, machine state recorded | Task 1 (before) and Task 8 (after), with the shared `_machineState` helper and the timing ground rule |
| Docs and inventory updates, full producer suite, type check, lint, and the net-deletion line measurement as the final tasks | Tasks 7, 10 and 11 |
| Per-task routing annotations | Every task and the final review |

## Plan decisions

Where the spec left a choice to the plan or did not fix a detail. Every "measured" value was read with a read-only probe at the start revision on 2026-12-12 (Node 24.19), from scratch scripts outside the repository.

| ID | Decision | Reason |
| --- | --- | --- |
| P1 | The memo key is `_buildSlotKey(slot)`: `JSON.stringify` of the slot with a replacer that writes NaN, `Infinity`, `-Infinity` and `-0` as `{ number: "<text>" }` instead of `null` or `0` | Plain `JSON.stringify` merges NaN, both infinities and `null`, and `-0` with `0`, so two slots could share a key while the measurement reads different values. The audit below found none of those values in 1,688,475 real slot measurements, but a computed position or an author's number can produce one. Measured cost over 20,000 real slots: 13 to 16 ms plain, 28 ms with the replacer, about 0.7 µs a slot, under 1 percent of a check. A TextSlot field never holds an object where another slot holds a number, so the tag cannot collide |
| P2 | The memo wraps only `getTextFitInsideOwnBounds(slot)` inside the function passed to `createTextFitCollector`. `onSlot` still runs on every report, and the recorder (`_createRecorder`) still records each issue with the current frame | Spec design 3. Per-frame issue recording and "first layout per slot id" stay outside the memo |
| P3 | The memo tests go in the module's existing `getRenderedTextFitReport.test.ts`. "Measured once" is observed as one result object per distinct slot JSON across an all-frame check, with a precondition that some slot repeats | One test file per module. The only observable of a measurement count without mocking the module's imports is that repeats return the stored result. `metric-counter` at all frames reports 67 distinct slots, 8 of them on many frames (up to 180) |
| P4 | Two helper-level tests are added to the spec's four: `motion preview renders no stock frame after its entry check` and `motion render renders no stock frame after its entry check`. Each takes requests from the real `MotionRequests.fromArgs`, gives them a stale `sourceHash` so the helper stops at its first step after the removed check, before anything is staged, and counts `metric-counter` frames the helper renders. The render test copies the theme so the stock fit cache cannot hide a repeat | Gives design 2 a red test, which the spec lacked for both motion helpers. Measured at the start revision: 19 frames (preview) and 180 (render, copied theme), stopping with "Stock renderer changed during preview or render" and "Stock sources changed during request resolution". After: 0 and 0 |
| P5 | `_runValidatedCommand` keeps its `match(command)...exhaustive()` and splits it into a `plan` branch (no theme, as today) and one branch for `validate`, `preview` and `render` that loads the snapshot, validates with it and passes it to `runPictureCommand` | TypeScript cannot narrow a theme loaded through a ternary on `command`, and a plain `if` chain would give up the exhaustive match the TypeScript rules require |
| P6 | `runPictureCommand`'s options become a named `PictureCommandOptions` type | Four properties. TypeScript rule: an object of 4 or more properties gets its own type |
| P7 | In-process licence: write `LicenseFixtures.makeFixtureFromDirectory()` to `inert.keys` in a temporary directory, set `process.env = LicenseFixtures.licenseTestEnvironment(keysFile)`, and restore the original `process.env` in `context.after` | The same helper pair the licence entry-point tests give their child processes. `copyRootEnvFile` returns early when `REMOTION_KEYS_FILE` is set, so no `.env.local` is touched. No new variable or code path |
| P8 | Before figures are taken in Task 1, at the untouched branch head, whose code equals the start revision. After figures use the same commands in Task 8. If the machine state shifted between the two (rule in Task 8 Step 7), the before figure of the `motion render all` preflight is re-taken in Task 8 by checking out the start revision's `src` and `scripts`, then restoring them | The spec asks for a before figure from the start revision in the same session. Task 1 and Task 8 are one implementation session; the re-take covers a load shift |
| P9 | The measurement scripts are copied into `$EVIDENCE/scratchpad/` | `fitPassCounter.mts` skips its own stack frames by matching `/scratchpad/` in the path. Copied anywhere else, every pass is missed |
| P10 | No frame-count test for `video preview` | `preview()` creates its stage folder right after fingerprinting, so a test has no stop point before staging (spec design 5) |
| P11 | The full gate is Task 9. Task 2 also runs `linked-parameter-rehearsal`, `bar-race`, `reject-and-replace`, `word-reveal` and `metric-counter` before and after the memo | Coordinator condition, plus an early signal on the presets the memo speeds most and the two the new tests use |
| P12 | One full producer suite, in Task 10 | Each code task runs its focused tests, the producer type check and strict lint on its files |
| P13 | Commit types: `fix` for the memo (it closes `AVA-789`), `refactor` for the command changes, `docs` for the cache docstrings | Conventional Commit prefixes allowed by the root `CLAUDE.md` |

### Open decisions for the coordinator

None. P1 differs from the spec's wording "keyed by the slot's JSON" only in keeping NaN, the infinities and `-0` distinct; the plan is written for it.

## Memo key evidence

The measure function is `getTextFitInsideOwnBounds(slot)`. It takes only the slot. Its runtime import closure (58 files, listed by a scratch import walker from `src/stock/textFit/getTextFitInsideOwnBounds.ts`) is `src/stock/contracts/stockTextLayout/*`, `src/stock/primitives/stockTextSlots.ts`, `src/textMetrics/**` (metric records, wrapping, runs, bounds, the cache) and `src/videoTheme/videoFontRegistry/*` (registry JSON, `VideoFonts.ts`, `CuratedFontInstances.ts`). It imports no React context, no theme provider, no collector and no frame or coverage value.

| Input the measurement reads | Where it comes from | Covered |
| --- | --- | --- |
| Text, size, position, width, height, line budget, policy, bounds, envelope texts, Classic reference and validation, token policy, unsupported-geometry marks, identity fields | The slot | In the key |
| Role: font id, family, weight, style, line height, letter spacing, transform, numeric variant (and the paint fields the measurement does not read) | `slot.role`, a `ResolvedTypeStyle` of strings, numbers and plain objects | In the key |
| Theme | Reaches the measurement only as `slot.role` and `slot.fontSize`, which the drawing code resolves from the theme before it reports the slot. `getTextStyleFromTypeStyle` reads `role` and `sizePx` only | In the key, through those fields |
| Frame | `createTextFitCollector` keeps it for the recorder (`getFrame()` in `_createRecorder`); the measure function never receives it. Text that changes per frame arrives as `slot.text` | Not read by the measurement. The recorder that reads it runs on every report, outside the memo |
| Coverage | Picks the frames list once per call in `getRenderedTextFitReport` (`getTextFitFramesFromCoverage`) and is never passed on | Not read by the measurement |
| `VIDEO_FONT_REGISTRY`, `CuratedFontInstances.all`, `ClassicTextMetrics`, the font metric records | Module constants built from imported JSON at load. `rg` finds no write to them anywhere in `src` or `scripts` (Task 2 Step 2a) | Fixed for the process |
| The text metrics cache (`getCachedTextCalculation`) | Keyed by `JSON.stringify([TEXT_METRICS_ALGORITHM_VERSION, input])` over the complete calculation input; stores and returns `structuredClone`s, so a hit equals a fresh calculation | Changes no output |
| `Intl.Segmenter` instances | Module constants | Fixed |
| Anything a concurrent task could change | `getRenderedTextFitReport` is synchronous: `_renderFrames` renders every frame with no `await`, so no other task runs during the call | Not possible |

**JSON fidelity.** `TextSlot` types hold strings, numbers, booleans, string arrays, identity arrays and plain objects: no function, `Map`, `Set`, `Date` or class instance. A runtime audit of every slot reported during all-frame checks of all 170 presets' default inputs under `classic`, `figtree-studio` and `inter-studio` (1,688,475 reports) found no function, non-finite number, `-0`, `undefined` inside an array, symbol or non-plain object. It found only `undefined`-valued properties (about 3.4 per report), which JSON drops. Those read exactly like missing properties: the closure has no `in` operator, `hasOwnProperty`, `Reflect.has`, `Reflect.ownKeys`, `Object.keys`, `Object.entries` or `Object.getOwnPropertyNames` (Task 2 Step 2b), and every read uses `=== undefined`, `??`, `?.` or truthiness. With P1's replacer the key is exact for every value a slot can hold.

**No reader mutates a measured result.** A memo hit returns the object an earlier frame received. The result types are `Readonly` at every level readers touch (`StockTextLayoutResult`, `StockTextLayout`, `readonly string[]` lines), and a search of `src/stock` and `src/textMetrics` for writes into `.value`, `.layout`, `.lines`, `.slot`, `.envelope`, `.style`, `.issues`, `.run`, `.graphemes` or bounds finds only arrays a calculation builds locally (`state.lines`, `state.issues`, `paragraph.segments`, `result.segments`, `line.value`), never a measured result (Task 2 Step 2c). The 170-preset gate would show any markup or verdict change.

## Files

| File | Change | Task |
| --- | --- | --- |
| `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx` | Per-call memo with `_buildSlotKey`; docstring | 2 |
| `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.test.ts` | Two memo tests | 2 |
| `docs/font-system/paint-measured-conversion.md` | One sentence | 2 |
| `scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts` | New: command and helper tests | 3, 4, 5 |
| `scripts/video/runVideoCommand.ts` | One snapshot, passed to `runPictureCommand` | 3 |
| `scripts/video/runPictureCommand.ts` | Takes `theme`; no second load | 3 |
| `scripts/video/preview/preview.ts` | Repeat check removed | 3 |
| `scripts/video/render/render.ts` | Repeat check removed; no `theme` to `runPictureRender` | 3 |
| `scripts/video/render/runPictureRender.ts` | Check, `theme` option and props-file fallback removed | 3 |
| `scripts/video/__tests__/themedTextPreflight.integration.test.ts` | First test restated (3); standalone stock test deleted (5) | 3, 5 |
| `docs/video-pipeline.md` | "once" | 3 |
| `scripts/motion/runMotionCommand.ts` | Exported `runMotionCommand(argv)` | 4 |
| `scripts/motion/previewMotionRequests.ts` | Repeat check removed | 5 |
| `scripts/motion/renderMotionRequests.ts` | Repeat check removed | 5 |
| `scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts` | Helper refusal test deleted | 5 |
| `src/stock/textFit/getStockFitFromParsedRequest.ts` | `LAST_RENDER` docstring | 6 |
| `src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts` | `STOCK_FIT_REPORT_CACHE` docstring | 6 |
| Producer docs and inventories | Only if Task 7's search finds a statement M6 makes false | 7 |

---

### Task 1: Baseline facts, test prerequisites and before measurements

help-me-pick: agents-following-long-procedures L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none (evidence only).

- [ ] **Step 1: Confirm no code differs from the start revision**

```bash
git -C ../.. diff --name-only "$START" HEAD; git -C ../.. status --short; node --version
```

Expected: only `docs/superpowers/specs/2026-12-10-font-system-preflight-once-design.md` and `docs/superpowers/plans/2026-12-12-font-system-preflight-once.md`, a clean status, `v24.x`. Stop and report if any other file differs.

- [ ] **Step 2: Build the test prerequisites once**

```bash
pnpm test --test-shard=1/100000 > "$EVIDENCE/prerequisites.log" 2>&1; echo "exit=$?"; ls src/gallery/theme-colors.json
```

Expected: `exit=0` and the palette file exists. This runs the licence guard, the product build, the palette writer and one test file.

- [ ] **Step 3: Copy the measurement scripts and write the timing summarizer**

```bash
mkdir -p "$SCRIPTS"; cp /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m6-evidence/spec-measurements/{commandPasses.mts,fitPassCounter.mts,presetTiming.mts,coverageCounts.mjs,galleryCacheMeasure.tsx,stockCacheReplay.mts} "$SCRIPTS/"; ls "$SCRIPTS"
```

Expected: the six files. Then create `$SCRIPTS/summarizeTimings.mjs` (the absolute path is `/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m6-impl/scratchpad/summarizeTimings.mjs`) with exactly this content:

```js
// Summarizes one evidence folder's before and after timing files as a
// Markdown table, then states whether the slow-preset target holds.
// Usage: node summarizeTimings.mjs <evidence folder>
import fs from "node:fs";
import path from "node:path";

const [folder] = process.argv.slice(2);
const phases = ["before", "after"];
const read = (name) => {
  return fs.readFileSync(path.join(folder, name), "utf8");
};
const median = (values) => {
  const sorted = [...values].sort((left, right) => {
    return left - right;
  });
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};
const ratio = (top, bottom) => {
  return (top / bottom).toFixed(2);
};
const motionRuns = phases.map((phase) => {
  return read(`timing-motion-all-${phase}.jsonl`)
    .split("\n")
    .filter((line) => {
      return line.startsWith("{");
    })
    .map((line) => {
      return JSON.parse(line);
    });
});
motionRuns.forEach((runs, index) => {
  if (runs.length < 3 || !runs.every((run) => run.stoppedAtSentinel)) {
    throw new Error(`${phases[index]}: need 3 runs that stopped at the sentinel`);
  }
});
const motion = motionRuns.map((runs) => {
  return median(runs.map((run) => run.elapsedMs));
});
const sampled = phases.map((phase) => {
  return JSON.parse(read(`timing-sampled-${phase}.json`)).summary;
});
const allFrames = phases.map((phase) => {
  return JSON.parse(read(`timing-all-figtree-${phase}.json`)).summary[
    "figtree-studio"
  ].total;
});
const rows = [
  "| Measure | Before | After | After / before |",
  "| --- | ---: | ---: | ---: |",
  `| motion render all preflight, classic, median of ${motionRuns[1].length} runs (ms) | ${motion[0]} | ${motion[1]} | ${ratio(motion[1], motion[0])} |`,
  `| 170-preset all-frame total, figtree-studio (ms) | ${allFrames[0]} | ${allFrames[1]} | ${ratio(allFrames[1], allFrames[0])} |`,
];
const misses = [];
Object.keys(sampled[1]).forEach((theme) => {
  const [before, after] = sampled.map((summary) => {
    return summary[theme];
  });
  rows.push(
    `| Median sampled check, ${theme} (ms) | ${before.median} | ${after.median} | ${ratio(after.median, before.median)} |`,
  );
  Object.keys(after.requested).forEach((preset) => {
    const beforeTimes = ratio(before.requested[preset], before.median);
    const afterTimes = ratio(after.requested[preset], after.median);
    rows.push(
      `| ${preset}, ${theme}: ms (times the median) | ${before.requested[preset]} (${beforeTimes}) | ${after.requested[preset]} (${afterTimes}) | ${ratio(after.requested[preset], before.requested[preset])} |`,
    );
    if (preset !== "bar-race" && Number(afterTimes) > 5) {
      misses.push(`${preset} under ${theme} is ${afterTimes} times the median`);
    }
  });
});
console.log(rows.join("\n"));
console.log(
  misses.length
    ? `TARGET MISSED: ${misses.join("; ")}`
    : "TARGET MET: linked-parameter-rehearsal and reject-and-replace are at or below 5 times the median under every theme",
);
```

- [ ] **Step 4: Idle check**

```bash
pgrep -fl "node --tes[t]|theme:parit[y]|comparePaintMeasure[d]|remotio[n]"; echo "pgrep-exit=$?"; _machineState "before block start"
```

Expected: no process line and `pgrep-exit=1`. If a process prints, wait and repeat this step (timing ground rule).

- [ ] **Step 5: Record fit passes per command before the change**

Each command runs to its first step after preflight and stops at a sentinel there, before anything is staged (`commandPasses.mts` header). Run them one after the other:

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts "$SCRIPTS/commandPasses.mts" video validate storyboards/motion-reference.json classic >> "$EVIDENCE/passes-before.jsonl" 2>> "$EVIDENCE/passes-before.err"
node --import tsx --import ./scripts/yaml/registerYaml.ts "$SCRIPTS/commandPasses.mts" video preview storyboards/motion-reference.json classic >> "$EVIDENCE/passes-before.jsonl" 2>> "$EVIDENCE/passes-before.err"
node --import tsx --import ./scripts/yaml/registerYaml.ts "$SCRIPTS/commandPasses.mts" video render storyboards/motion-reference.json classic >> "$EVIDENCE/passes-before.jsonl" 2>> "$EVIDENCE/passes-before.err"
node --import tsx --import ./scripts/yaml/registerYaml.ts "$SCRIPTS/commandPasses.mts" motion preview metric-counter classic >> "$EVIDENCE/passes-before.jsonl" 2>> "$EVIDENCE/passes-before.err"
node --import tsx --import ./scripts/yaml/registerYaml.ts "$SCRIPTS/commandPasses.mts" motion render metric-counter classic >> "$EVIDENCE/passes-before.jsonl" 2>> "$EVIDENCE/passes-before.err"
node -e 'require("node:fs").readFileSync(process.argv[1], "utf8").split("\n").filter((line) => line.startsWith("{")).forEach((line) => { const row = JSON.parse(line); console.log(row.tool, row.command, row.target, "passes=" + row.passCount, "frames=" + row.totalFrames, "sentinel=" + row.stoppedAtSentinel); })' "$EVIDENCE/passes-before.jsonl"
```

Expected (the spec's baseline):

| Command | Passes | Frames | Stopped at sentinel |
| --- | ---: | ---: | --- |
| `video validate storyboards/motion-reference.json` | 1 | 540 | false (validate runs to its summary) |
| `video preview storyboards/motion-reference.json` | 2 | 597 | true |
| `video render storyboards/motion-reference.json` | 2 | 597 | true |
| `motion preview metric-counter` | 2 | 199 | true |
| `motion render metric-counter` | 2 | 180 | true |

Stop and report if a row differs.

- [ ] **Step 6: Time the `motion render all` preflight before the change, three runs**

```bash
_machineState "motion render all before, run 1"; node --import tsx --import ./scripts/yaml/registerYaml.ts "$SCRIPTS/commandPasses.mts" motion render all classic >> "$EVIDENCE/timing-motion-all-before.jsonl" 2>> "$EVIDENCE/timing-motion-all-before.err"; _machineState "motion render all before, run 2"; node --import tsx --import ./scripts/yaml/registerYaml.ts "$SCRIPTS/commandPasses.mts" motion render all classic >> "$EVIDENCE/timing-motion-all-before.jsonl" 2>> "$EVIDENCE/timing-motion-all-before.err"; _machineState "motion render all before, run 3"; node --import tsx --import ./scripts/yaml/registerYaml.ts "$SCRIPTS/commandPasses.mts" motion render all classic >> "$EVIDENCE/timing-motion-all-before.jsonl" 2>> "$EVIDENCE/timing-motion-all-before.err"; _machineState "motion render all before, done"
node -e 'require("node:fs").readFileSync(process.argv[1], "utf8").split("\n").filter((line) => line.startsWith("{")).forEach((line) => { const row = JSON.parse(line); console.log("elapsedMs=" + row.elapsedMs, row.passes, "frames=" + row.totalFrames, "sentinel=" + row.stoppedAtSentinel); })' "$EVIDENCE/timing-motion-all-before.jsonl"; grep fromArgsMs "$EVIDENCE/timing-motion-all-before.err"
```

Expected: three lines with `340 passes (detail omitted)`, `frames=61200`, `sentinel=true`, and `elapsedMs` near 75,000 (the spec recorded 75.2 s). About four minutes in all.

- [ ] **Step 7: Time one sampled check of every preset before the change (the `AVA-789` method)**

```bash
_machineState "sampled timing before"; RUNS=5 THEMES=classic,figtree-studio,inter-studio PRESETS=all COVERAGE=sampled node --import tsx --import ./scripts/yaml/registerYaml.ts "$SCRIPTS/presetTiming.mts" > "$EVIDENCE/timing-sampled-before.json" 2> "$EVIDENCE/timing-sampled-before.err"; echo "exit=$?"; _machineState "sampled timing before, done"
node -e 'const { summary } = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")); Object.entries(summary).forEach(([theme, row]) => { console.log(theme, "median=" + row.median, JSON.stringify(row.requested)); })' "$EVIDENCE/timing-sampled-before.json"
```

Expected: `exit=0`; under `figtree-studio` a median near 64.5 ms and `linked-parameter-rehearsal` near 1,233 ms (the spec's figures). Each value is the median of 5 runs on a fresh snapshot.

- [ ] **Step 8: Time the 170-preset all-frame total under Figtree Studio before the change**

Run with `run_in_background` (about five to six minutes):

```bash
_machineState "all-frame figtree timing before"; RUNS=3 THEMES=figtree-studio PRESETS=all COVERAGE=all node --import tsx --import ./scripts/yaml/registerYaml.ts "$SCRIPTS/presetTiming.mts" > "$EVIDENCE/timing-all-figtree-before.json" 2> "$EVIDENCE/timing-all-figtree-before.err"; echo "exit=$?"; _machineState "all-frame figtree timing before, done"
```

Then:

```bash
node -e 'const { summary } = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")); console.log(JSON.stringify(summary["figtree-studio"].total))' "$EVIDENCE/timing-all-figtree-before.json"
```

Expected: `exit=0` and a total near 106,000 ms.

- [ ] **Step 9: Confirm the block stayed idle**

```bash
awk '/^-- pgrep/ { inside = 1; next } /^-- busiest/ { inside = 0 } inside' "$EVIDENCE/machine-state.txt" > "$EVIDENCE/pgrep-hits.txt"; wc -l < "$EVIDENCE/pgrep-hits.txt"
```

Expected: `0` (no process recorded under any `-- pgrep` heading). If a process was recorded, find its label in `machine-state.txt` and repeat the affected timing step.

No commit (nothing changed).

---

### Task 2: One check measures each distinct slot once

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no. The edit is in shared stock fit code, so the gate sample runs here and the full gate in Task 9.

**Files:**
- Modify: `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx` (type import at lines 11-14, a helper above the docstring at line 173, the docstring, the collector at lines 186-189)
- Modify: `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.test.ts`
- Modify: `docs/font-system/paint-measured-conversion.md:23`

- [ ] **Step 1: Run the gate sample before the change**

```bash
GATE_DIR=$(mktemp -d "$EVIDENCE/gate-task2-before-XXXX"); cp -R "$BASELINES"/. "$GATE_DIR"/; PRESETS=linked-parameter-rehearsal,bar-race,reject-and-replace,word-reveal,metric-counter RECORD_DIR="$GATE_DIR" node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts > "$EVIDENCE/task2-gate-before.log" 2>&1; echo "exit=$?"; tail -1 "$EVIDENCE/task2-gate-before.log"
```

Expected: `exit=0` and `"failures":0` for all five presets. If any preset fails here, the failure predates M6: stop and report it to the controller.

- [ ] **Step 2: Re-run the memo key and reader searches**

(a) No code writes the font registries:

```bash
rg -n -e '(VIDEO_FONT_REGISTRY|CuratedFontInstances\.all|ClassicTextMetrics|CURATED_FONT_INSTANCES)(\[[^]]*\]|\.[A-Za-z_]+)*\s*(=[^=>]|\+\+|\.(push|splice|set)\()' -e 'Object\.(assign|defineProperty)\((VIDEO_FONT_REGISTRY|CuratedFontInstances|ClassicTextMetrics)' src scripts
```

Expected: exactly the two declarations, `src/textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics.ts:14:export const ClassicTextMetrics = {` and `src/videoTheme/videoFontRegistry/VideoFonts.ts:44:export const VIDEO_FONT_REGISTRY = registry as Readonly<`.

(b) No measurement code tells an `undefined` property from a missing one:

```bash
rg -n -g '!**/*.test.*' -g '!**/__tests__/**' -e '"[A-Za-z_]+" in ' -e "' in " -e 'hasOwnProperty' -e 'Reflect\.(has|ownKeys)' -e 'Object\.(keys|entries|getOwnPropertyNames)\(' src/stock/contracts/stockTextLayout src/stock/textFit/getTextFitInsideOwnBounds.ts src/stock/primitives/stockTextSlots.ts src/textMetrics src/videoTheme/videoFontRegistry; echo "exit=$?"
```

Expected: no output and `exit=1`.

(c) No reader writes into a measured result:

```bash
rg -n -g '!**/*.test.*' -g '!**/__tests__/**' -e '\.(value|layout|lines|slot|envelope|style|issues|run|graphemes|bounds|inkBounds)(\.[A-Za-z_]+|\[[^]]+\])*\s*(=[^=>]|\+=|-=|\+\+|--)' -e '\.(lines|issues|graphemes|segments)\.(sort|reverse|splice|push|pop|shift|unshift|fill|copyWithin)\(' -e 'Object\.assign\((measured|fitted|result|layout|reported)' -e 'delete (measured|fitted|result|layout|reported)\.' src/stock src/textMetrics
```

Expected: only locally built arrays: `state.lines.push` and `state.issues.push` in `src/textMetrics/getWrappedLinesFromParagraph.ts` and `src/textMetrics/getTextLayoutFromText.ts`, `paragraph.segments.push` in `src/textMetrics/getParagraphsFromText.ts`, `result.segments.push` in `src/stock/presets/ChosenServiceAccess/ServiceSvgGeometry.ts` and `line.value += segment` in `src/stock/presets/PdfGridReconstruction/getGridLiteralCellLines.ts`.

If (a), (b) or (c) prints anything else, the evidence in this plan no longer holds: stop and report to the controller before editing.

- [ ] **Step 3: Write the failing tests**

Replace the whole of `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.test.ts` with:

```ts
/** Coverage schedules and per-check measurement of rendered stock text fit. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { stockContracts } from "../../registry/stockContracts";
import {
  getRenderedTextFitReport,
  getTextFitFramesFromCoverage,
} from "./getRenderedTextFitReport";
import type { StockRequest } from "../../contracts/StockContract.types";
import type { StockTextLayoutResult } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitCollector } from "../textFit.types";

const REQUEST = {
  preset: "metric-counter",
  schemaVersion: 1,
} satisfies StockRequest;

/** Classic refuses this masked word as `word-overflow` on every frame. */
const OVERFLOW_REQUEST = {
  preset: "word-reveal",
  schemaVersion: 1,
  input: {
    ...stockContracts["word-reveal"].defaultInput,
    words: [{ word: "WWWWWW", accented: false }],
  },
} satisfies StockRequest;

type SlotReports = {
  reports: number;
  results: Set<StockTextLayoutResult>;
};

function _getRenderedFrames(
  frameCoverage: "sampled" | "all" | undefined,
): number[] {
  const frames: number[] = [];
  getRenderedTextFitReport({
    request: REQUEST,
    frameCoverage,
    onCollector: (collector) => {
      const setFrame = collector.setFrame;
      collector.setFrame = (frame) => {
        frames.push(frame);
        setFrame(frame);
      };
    },
  });
  return frames;
}

/**
 * Runs one all-frame check and returns, for each distinct slot the drawing
 * reported, how often it was reported and every result object handed back.
 */
function _getReportsBySlot(request: StockRequest): SlotReports[] {
  const reportsBySlot = new Map<string, SlotReports>();
  getRenderedTextFitReport({
    request,
    frameCoverage: "all",
    onCollector: (collector) => {
      const report = collector.report;
      collector.report = (slot) => {
        const result = report(slot);
        const key = JSON.stringify(slot);
        const known = reportsBySlot.get(key);
        reportsBySlot.set(key, {
          reports: (known?.reports ?? 0) + 1,
          results: new Set([...(known?.results ?? []), result]),
        });
        return result;
      };
    },
  });
  return [...reportsBySlot.values()];
}

/**
 * Runs one all-frame check and returns its collector with the frames on
 * which the drawing reported a failing slot.
 */
function _getFailingFrames(request: StockRequest): {
  collector: TextFitCollector | undefined;
  failingFrames: number[];
} {
  const failingFrames: number[] = [];
  const collectors: TextFitCollector[] = [];
  getRenderedTextFitReport({
    request,
    frameCoverage: "all",
    onCollector: (collector) => {
      collectors.push(collector);
      const { report, setFrame } = collector;
      let frame = 0;
      collector.setFrame = (nextFrame) => {
        frame = nextFrame;
        setFrame(nextFrame);
      };
      collector.report = (slot) => {
        const result = report(slot);
        if (!result.ok && !failingFrames.includes(frame)) {
          failingFrames.push(frame);
        }
        return result;
      };
    },
  });
  return { collector: collectors[0], failingFrames };
}

test("sampled coverage is the default nineteen frames", () => {
  const expected = [
    ...Array.from({ length: 18 }, (_, frame) => {
      return frame * 10;
    }),
    179,
  ];
  assert.deepEqual(
    getTextFitFramesFromCoverage({ frameCoverage: "sampled", loopFrames: 180 }),
    expected,
  );
  assert.deepEqual(_getRenderedFrames(undefined), expected);
});

test("all coverage renders every frame of the loop once, in order", () => {
  const expected = Array.from({ length: 180 }, (_, frame) => {
    return frame;
  });
  assert.deepEqual(
    getTextFitFramesFromCoverage({ frameCoverage: "all", loopFrames: 180 }),
    expected,
  );
  assert.deepEqual(_getRenderedFrames("all"), expected);
});

test("one check measures each distinct slot once across its frames", () => {
  const slots = _getReportsBySlot(REQUEST);
  assert.ok(
    slots.some((slot) => {
      return slot.reports > 1;
    }),
    "some slot is reported on more than one frame",
  );
  assert.deepEqual(
    slots.map((slot) => {
      return slot.results.size;
    }),
    slots.map(() => {
      return 1;
    }),
  );
});

test("a repeated overflowing slot records its issue on every frame that draws it", () => {
  const { collector, failingFrames } = _getFailingFrames(OVERFLOW_REQUEST);
  assert.ok(collector);
  assert.ok(failingFrames.length > 1);
  assert.deepEqual(
    collector.getIssueFrames().get("words.0.word|word-overflow"),
    failingFrames,
  );
});
```

- [ ] **Step 4: Run the tests and watch the memo test fail**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.test.ts 2>&1 | tee "$EVIDENCE/task2-red.log" | tail -40
```

Expected: `ℹ tests 4`, `ℹ fail 1`. The failing test is `one check measures each distinct slot once across its frames`, with a `deepStrictEqual` diff whose actual array holds counts above 1 (up to 180) where the expected array holds 1. The repeated-overflow test passes now and must keep passing: it guards per-frame issue recording.

- [ ] **Step 5: Add the memo**

In `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`, change the type import at lines 11-14 to:

```ts
import type {
  StockTextLayoutResult,
  TextFitReport,
  TextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
```

Insert this helper between `_getRenderSource` (ends at line 171) and the docstring of `getRenderedTextFitReport`:

```ts
/**
 * Keys a slot for the per-check measurement memo by its JSON. NaN, Infinity
 * and -0, which JSON writes as null or 0, stay distinct, so two slots share
 * a key only when every value the measurement reads is equal.
 */
function _buildSlotKey(slot: TextSlot): string {
  return JSON.stringify(slot, (_key, value: unknown) => {
    if (
      typeof value !== "number" ||
      (Number.isFinite(value) && !Object.is(value, -0))
    ) {
      return value;
    }
    return { number: Object.is(value, -0) ? "-0" : String(value) };
  });
}
```

Replace the docstring of `getRenderedTextFitReport` (lines 173-177) with:

```ts
/**
 * Measures a stock graphic by rendering its selected frames to static markup.
 * Each distinct slot is measured once per call, however many frames draw it,
 * and its later reports return that same result. A drawing exception adds an
 * invalid-input issue if collection found no fit issues.
 */
```

Replace the collector creation (lines 186-189):

```ts
  const collector = createTextFitCollector(request.preset, (slot) => {
    onSlot?.(slot);
    return getTextFitInsideOwnBounds(slot);
  });
```

with:

```ts
  // Frames repeat most slots, and equal keys mean equal measurement input.
  const measuredSlots = new Map<string, StockTextLayoutResult>();
  const collector = createTextFitCollector(request.preset, (slot) => {
    onSlot?.(slot);
    const key = _buildSlotKey(slot);
    const measured = measuredSlots.get(key) ?? getTextFitInsideOwnBounds(slot);
    measuredSlots.set(key, measured);
    return measured;
  });
```

`getRenderedTextFitReport` grows from 37 to 42 lines, inside the 45-line limit.

- [ ] **Step 6: Run the tests and watch them pass**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.test.ts 2>&1 | tee "$EVIDENCE/task2-green.log" | tail -12
```

Expected: `ℹ tests 4`, `ℹ pass 4`, `ℹ fail 0`.

- [ ] **Step 7: Run the related stock fit tests**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.test.ts src/stock/textFit/createTextFitCollector/createTextFitCollector.test.tsx src/stock/textFit/getStockFitFromParsedRequest.test.ts src/stock/textFit/measureSlotForPaint.test.ts src/stock/textFit/__tests__/ownBoxDrawingDiagnostics.integration.test.tsx src/stock/__tests__/stockTextLayout.paint.integration.test.ts src/stock/__tests__/stockTextLayout.policies.integration.test.ts src/stock/__tests__/legacy-authored-contracts-preserve-rendering.integration.test.ts src/showcase/textFit/__tests__/filmTextFit.integration.test.ts 2>&1 | tee "$EVIDENCE/task2-focused.log" | tail -12
```

Expected: `ℹ fail 0`.

- [ ] **Step 8: Run the gate sample after the change**

```bash
GATE_DIR=$(mktemp -d "$EVIDENCE/gate-task2-after-XXXX"); cp -R "$BASELINES"/. "$GATE_DIR"/; PRESETS=linked-parameter-rehearsal,bar-race,reject-and-replace,word-reveal,metric-counter RECORD_DIR="$GATE_DIR" node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts > "$EVIDENCE/task2-gate-after.log" 2>&1; echo "exit=$?"; tail -1 "$EVIDENCE/task2-gate-after.log"
```

Expected: `exit=0` and `"failures":0` for all five. A failure here is caused by the memo: stop and report it with the preset's `.compare.json` from `$GATE_DIR`.

- [ ] **Step 9: Check the speed-up on the slow presets**

```bash
RUNS=5 THEMES=figtree-studio PRESETS=linked-parameter-rehearsal,bar-race,reject-and-replace COVERAGE=sampled node --import tsx --import ./scripts/yaml/registerYaml.ts "$SCRIPTS/presetTiming.mts" 2> /dev/null | tee "$EVIDENCE/task2-slow-presets.json"
```

Expected: `linked-parameter-rehearsal` near 150 ms (from about 1,233 ms) and `bar-race` near 75 ms (from about 253 ms). This is an early signal, not the recorded measurement (Task 8).

- [ ] **Step 10: Add the docs sentence**

In `docs/font-system/paint-measured-conversion.md` line 23, replace:

```markdown
- Preflight renders 19 sampled frames while a film is edited and every frame of the loop when a film is validated or exported (`frameCoverage` in `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`). Drawing refuses the same runs on every frame it draws.
```

with:

```markdown
- Preflight renders 19 sampled frames while a film is edited and every frame of the loop when a film is validated or exported (`frameCoverage` in `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`). One check measures each distinct text run once, however many frames paint it. Drawing refuses the same runs on every frame it draws.
```

- [ ] **Step 11: Type check, lint and format (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && pnpm type-check:video-producer > /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m6-impl/task2-typecheck.log 2>&1; echo "typecheck exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && ./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error apps/ava-video-producer/src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx apps/ava-video-producer/src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.test.ts; echo "lint exit=$?"; pnpm format:oxfmt --check apps/ava-video-producer/src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx apps/ava-video-producer/src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.test.ts; echo "format exit=$?"
```

Expected: all three `exit=0`.

- [ ] **Step 12: Commit**

```bash
git -C ../.. add apps/ava-video-producer/src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx apps/ava-video-producer/src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.test.ts apps/ava-video-producer/docs/font-system/paint-measured-conversion.md
git -C ../.. commit -m "$(cat <<'EOF'
fix(ava-video-producer): measure each distinct stock text slot once per check

A stock text fit check renders every covered frame, and most slots repeat
across frames. getRenderedTextFitReport now measures each distinct slot
once per call, keyed by an exact JSON of the slot, so Linked Parameter
Rehearsal and Bar Race no longer re-measure their loop envelopes on every
frame. Issue frames are still recorded on every frame. Closes AVA-789.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: Video picture commands check through `validate` only

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Create: `scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts`
- Modify: `scripts/video/runVideoCommand.ts:97-134`
- Modify: `scripts/video/runPictureCommand.ts` (whole file)
- Modify: `scripts/video/preview/preview.ts:3-4,64-71`
- Modify: `scripts/video/render/render.ts:3-4,58,60-70`
- Modify: `scripts/video/render/runPictureRender.ts` (whole file)
- Modify: `scripts/video/__tests__/themedTextPreflight.integration.test.ts:1-5,30-31,76-111`
- Modify: `docs/video-pipeline.md:41`

- [ ] **Step 1: Write the command tests**

Create `scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts`:

```ts
/**
 * The video and motion commands check text fit once, at their entry point.
 * An overflowing input stops each command before it stages anything, and no
 * later step renders a stock frame to check the same input again.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { makeMixedStoryboardPlan } from "../../src/showcase/textFit/__tests__/filmTextFit.fixtures";
import { TextFitPreflightError } from "../../src/showcase/textFit/TextFitPreflightError";
import { stockContracts } from "../../src/stock/registry/stockContracts";
import { stockRenderers } from "../../src/stock/registry/stockRenderers/stockRenderers";
import { createRealTempDirectory } from "../../tests/createRealTempDirectory";
import { LicenseFixtures } from "../../tests/LicenseFixtures";
import { runVideoCommand } from "../video/runVideoCommand";
import type { StockRequest } from "../../src/stock/contracts/StockContract.types";

const APP_ROOT = fileURLToPath(new URL("../../", import.meta.url));

/**
 * Classic refuses this masked word as `word-overflow` at
 * `input.words.0.word` on every frame.
 */
const OVERFLOW_REQUEST = {
  preset: "word-reveal",
  schemaVersion: 1,
  input: {
    ...stockContracts["word-reveal"].defaultInput,
    words: [{ word: "WWWWWW", accented: false }],
  },
} satisfies StockRequest;

const FITTING_REQUEST = {
  preset: "metric-counter",
  schemaVersion: 1,
  input: stockContracts["metric-counter"].defaultInput,
} satisfies StockRequest;

/**
 * Points the license guard at inert keys, as the license entry-point tests
 * do for their child processes, and restores the environment after the
 * test. Returns the temporary directory holding the keys and the test's
 * plans and inputs.
 */
async function _useInertLicense(context: TestContext): Promise<string> {
  const directory = await createRealTempDirectory("render-check-once-");
  const keysFile = path.join(directory, "inert.keys");
  await writeFile(keysFile, LicenseFixtures.makeFixtureFromDirectory());
  const previousEnvironment = process.env;
  process.env = LicenseFixtures.licenseTestEnvironment(keysFile);
  context.after(async () => {
    process.env = previousEnvironment;
    await rm(directory, { recursive: true, force: true });
  });
  return directory;
}

/**
 * Writes a one-shot stock storyboard with a fresh id, so nothing exists yet
 * under `out/<id>/`, and removes that folder after the test.
 */
async function _writeStockPlan(
  options: Readonly<{
    context: TestContext;
    directory: string;
    request: StockRequest;
  }>,
): Promise<{ filename: string; id: string }> {
  const { context, directory, request } = options;
  const id = `render-check-once-${randomUUID().slice(0, 8)}`;
  const filename = path.join(directory, `${id}.json`);
  await writeFile(
    filename,
    JSON.stringify({
      ...makeMixedStoryboardPlan(),
      id,
      captions: false,
      narration: [],
      shots: [
        {
          id: "shot-stock",
          scene: "stock",
          durationInFrames: 180,
          transitionInFrames: 0,
          props: request,
        },
      ],
    }),
  );
  context.after(async () => {
    await rm(path.join(APP_ROOT, "out", id), { recursive: true, force: true });
  });
  return { filename, id };
}

/** Accepts a preflight error whose first issue is the overflowing word. */
function _isWordOverflowAt(field: string): (error: unknown) => boolean {
  return (error) => {
    assert.ok(error instanceof TextFitPreflightError);
    assert.equal(error.issues[0].field, field);
    assert.equal(error.issues[0].reason, "word-overflow");
    return true;
  };
}

/** Counts every `metric-counter` frame a check or a drawing renders. */
function _countMetricCounterFrames(context: TestContext): { frames: number } {
  const counter = { frames: 0 };
  const original = stockRenderers["metric-counter"];
  context.mock.method(
    stockRenderers,
    "metric-counter",
    (...args: Parameters<typeof original>) => {
      counter.frames += 1;
      return original(...args);
    },
  );
  return counter;
}

test("video render stops at an overflowing field before staging", async (context) => {
  const directory = await _useInertLicense(context);
  const { filename, id } = await _writeStockPlan({
    context,
    directory,
    request: OVERFLOW_REQUEST,
  });
  await assert.rejects(
    runVideoCommand(["render", filename]),
    _isWordOverflowAt("shots.0.props.input.words.0.word"),
  );
  assert.equal(existsSync(path.join(APP_ROOT, "out", id, "render")), false);
});

test("video preview stops at an overflowing field before staging", async (context) => {
  const directory = await _useInertLicense(context);
  const { filename, id } = await _writeStockPlan({
    context,
    directory,
    request: OVERFLOW_REQUEST,
  });
  await assert.rejects(
    runVideoCommand(["preview", filename]),
    _isWordOverflowAt("shots.0.props.input.words.0.word"),
  );
  assert.equal(existsSync(path.join(APP_ROOT, "out", id, "preview")), false);
});

test("video render checks each stock frame once before requiring preview proof", async (context) => {
  const directory = await _useInertLicense(context);
  const { filename } = await _writeStockPlan({
    context,
    directory,
    request: FITTING_REQUEST,
  });
  const counter = _countMetricCounterFrames(context);
  await assert.rejects(
    runVideoCommand(["render", filename]),
    /Run preview before render/,
  );
  assert.equal(counter.frames, 180);
});
```

- [ ] **Step 2: Run the tests and watch the frame count fail**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts 2>&1 | tee "$EVIDENCE/task3-red.log" | tail -30
```

Expected: `ℹ tests 3`, `ℹ fail 1`. The two "stops at an overflowing field" tests pass already: `validate()` refuses first today, and they pin that refusal at the command level before the helper checks go. `video render checks each stock frame once before requiring preview proof` fails with `199 !== 180` (the all-frame check, then `render()`'s 19 sampled frames).

- [ ] **Step 3: Load one snapshot per command in `runVideoCommand`**

In `scripts/video/runVideoCommand.ts`, replace `_runValidatedCommand` (lines 97-134) with:

```ts
async function _runValidatedCommand({
  command,
  options,
  plan,
  workspace,
}: VideoCommandRequest &
  Readonly<{
    command: "validate" | "plan" | "preview" | "render";
  }>): Promise<void> {
  await match(command)
    .with("plan", async () => {
      await validate({ plan, workspace });
      console.log("Plan artifacts:", await exportPlan({ plan, workspace }));
    })
    .with("validate", "preview", "render", async (themedCommand) => {
      // One snapshot serves the command's only text fit check and its picture.
      const theme = await loadVideoThemeSnapshot({
        request: { id: options.theme ?? "classic" },
      });
      await validate({ plan, workspace, theme });
      if (themedCommand === "validate") {
        console.log(makeValidationSummaryFromStoryboard(plan));
        return;
      }
      await runPictureCommand({ options, plan, theme, workspace });
    })
    .exhaustive();
}
```

`plan` validates without a theme, as it does today (Classic), and loads none.

- [ ] **Step 4: Take the snapshot in `runPictureCommand`**

Replace the whole of `scripts/video/runPictureCommand.ts` with:

```ts
import { ContinuityThemePlans } from "../../src/continuity/ContinuityThemePlans/ContinuityThemePlans";
import { preview } from "./preview/preview";
import { render } from "./render/render";
import type { Storyboard } from "../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { Options } from "./video.types";

type PictureCommandOptions = {
  options: Options;
  plan: Storyboard;
  theme: VideoThemeSnapshot;
  workspace: string;
};

/**
 * Runs `preview` or `render`, the two commands that draw a picture, under the
 * theme snapshot `runVideoCommand` validated the plan in, so the command's
 * one text fit check and its picture share a theme. Its camera preset can
 * lengthen beats, so the stills, the audio mix, and the gates use the themed
 * plan. The composition themes it again, which changes nothing.
 */
export async function runPictureCommand({
  options,
  plan,
  theme,
  workspace,
}: Readonly<PictureCommandOptions>): Promise<void> {
  const themedPlan = ContinuityThemePlans.fromVideoThemeSnapshot({
    plan,
    snapshot: theme,
    overrideIds: [plan.id],
  });
  if (options.command === "preview") {
    console.log(
      "Inspect preview:",
      await preview({
        plan: themedPlan,
        filename: options.filename,
        workspace,
        theme,
      }),
    );
  } else {
    console.log(
      "Finished video:",
      await render({
        plan: themedPlan,
        filename: options.filename,
        workspace,
        theme,
      }),
    );
  }
}
```

- [ ] **Step 5: Remove the repeat check from `preview()`**

In `scripts/video/preview/preview.ts`, delete lines 3-4:

```ts
import { assertTextFitReport } from "../../../src/showcase/textFit/assertTextFitReport";
import { getStoryboardTextFitReport } from "../../../src/showcase/textFit/getStoryboardTextFitReport";
```

Replace the docstring and the first body line (lines 64-71):

```ts
/** Render actual composition frames with one reusable headless browser. */
export async function preview({
  plan,
  filename,
  workspace,
  theme,
}: Readonly<PreviewParameters>): Promise<string> {
  assertTextFitReport(getStoryboardTextFitReport({ plan, theme }));
```

with:

```ts
/**
 * Render actual composition frames with one reusable headless browser.
 * `runPictureCommand` passes a plan whose text fit `validate` has already
 * checked on every frame under the same theme snapshot.
 */
export async function preview({
  plan,
  filename,
  workspace,
  theme,
}: Readonly<PreviewParameters>): Promise<string> {
```

- [ ] **Step 6: Remove the repeat check from `render()`**

In `scripts/video/render/render.ts`, delete lines 3-4 (the same two imports as Step 5, with the same paths). Change line 58:

```ts
  await runPictureRender({ plan, directory, props, publicDir, theme });
```

to:

```ts
  await runPictureRender({ plan, directory, props, publicDir });
```

Replace the docstring and first body line (lines 60-70):

```ts
/**
 * Delegate picture creation to the original JPEG, encode and mandatory gate
 * path.
 */
export async function render({
  plan,
  filename,
  workspace,
  theme,
}: Readonly<RenderParameters>): Promise<string> {
  assertTextFitReport(getStoryboardTextFitReport({ plan, theme }));
```

with:

```ts
/**
 * Delegate picture creation to the original JPEG, encode and mandatory gate
 * path. `runPictureCommand` passes a plan whose text fit `validate` has
 * already checked on every frame under the same theme snapshot.
 */
export async function render({
  plan,
  filename,
  workspace,
  theme,
}: Readonly<RenderParameters>): Promise<string> {
```

`_renderPicture` still writes `theme` into `props.json` for the composition.

- [ ] **Step 7: Remove the check and the props-file fallback from `runPictureRender()`**

Replace the whole of `scripts/video/render/runPictureRender.ts` with:

```ts
import path from "node:path";
import { StoryboardTimeline } from "../../../src/storyboard/schema/StoryboardTimeline";
import { MediaHelpers } from "../../lib/MediaHelpers/MediaHelpers";
import { productRequirements } from "../../lib/productRequirements/productRequirements";
import { ROOT } from "../video.constants";
import type { Storyboard } from "../../../src/storyboard/schema/schema";

type PictureRenderOptions = {
  plan: Storyboard;
  directory: string;
  props: string;
  publicDir: string;
};

/**
 * Runs the shared render script, which renders, encodes, and gates the
 * picture. `render` calls it after staging the props file and assets.
 */
export async function runPictureRender({
  plan,
  directory,
  props,
  publicDir,
}: Readonly<PictureRenderOptions>): Promise<void> {
  const last = StoryboardTimeline.timeline(plan).at(-1)!;
  const poster = last.startFrame + Math.floor(last.durationInFrames * 0.65);
  await MediaHelpers.run({
    command: "sh",
    args: [path.join(ROOT, "scripts/render.sh"), "story-film", String(poster)],
    options: {
      cwd: ROOT,
      env: {
        ...process.env,
        RENDER_OUT_DIR: directory,
        RENDER_OUTPUT_ID: plan.id,
        RENDER_ENTRY_POINT: productRequirements(plan).needsProduct
          ? "src/avandar-entry.tsx"
          : "src/index.ts",
        RENDER_PUBLIC_DIR: publicDir,
        RENDER_GL: productRequirements(plan).needsMap ? "angle" : "",
        REMOTION_PROPS_FILE: props,
        DELIVER: `${plan.delivery.width}:${plan.delivery.height}`,
        STANDALONE: plan.purpose === "standalone" ? "1" : "0",
        // Always set, even empty, so an exported value never leaks in.
        DECLARED_CUTS: StoryboardTimeline.declaredCutFrames(plan).join(","),
        KEEP_RENDER_FRAMES: "1",
      },
    },
  });
}
```

The body from `const last` to the end is unchanged from the start revision.

- [ ] **Step 8: Run the command tests and watch them pass**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts 2>&1 | tee "$EVIDENCE/task3-green.log" | tail -12
```

Expected: `ℹ tests 3`, `ℹ pass 3`, `ℹ fail 0`.

- [ ] **Step 9: Restate the cross-entry-point test**

In `scripts/video/__tests__/themedTextPreflight.integration.test.ts`:

Replace the header (lines 1-5):

```ts
/**
 * Cross-entry-point preflight tests proving CLI validation, preview, direct
 * rendering, stock motion rendering, showcase export preparation, and caption
 * requests share one fit report and never trust client validity flags.
 */
```

with:

```ts
/**
 * Cross-entry-point preflight tests proving CLI validation, stock motion
 * rendering, showcase export preparation, and caption requests share one fit
 * report and never trust client validity flags.
 */
```

Delete the two imports at lines 30-31:

```ts
import { preview } from "../preview/preview";
import { runPictureRender } from "../render/runPictureRender";
```

In `_makeFailingEntryActions`, replace the returned array:

```ts
  return [
    () => {
      return validate({ plan, workspace: "/nonexistent", theme });
    },
    () => {
      return preview({
        plan,
        filename: "/none.json",
        workspace: "/none",
        theme,
      });
    },
    () => {
      return runPictureRender({
        plan,
        directory: "/none",
        props: "/none.json",
        publicDir: "/none",
        theme,
      });
    },
    () => {
      return renderFilm({ film, id: "preflight-block", progress: () => {} });
    },
  ];
```

with:

```ts
  return [
    () => {
      return validate({ plan, workspace: "/nonexistent", theme });
    },
    () => {
      return renderFilm({ film, id: "preflight-block", progress: () => {} });
    },
  ];
```

Rename the test at line 111 from `"CLI validate, preview, direct render, showcase render, and caption requests report the same overflowing nested slot before rendering"` to `"CLI validate, showcase render and caption requests report the same overflowing nested slot before rendering"`. Its body is unchanged.

- [ ] **Step 10: Run the focused video tests**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts scripts/video/__tests__/themedTextPreflight.integration.test.ts scripts/video/__tests__/font-staging-and-fingerprint.integration.test.ts scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts scripts/lib/planHelpers/__tests__/preview-proof-matches-current-plan-assets.integration.test.ts 2>&1 | tee "$EVIDENCE/task3-focused.log" | tail -12
```

Expected: `ℹ fail 0`.

- [ ] **Step 11: Say "once" in the pipeline doc**

In `docs/video-pipeline.md` line 41, replace the sentence:

```markdown
`preview` and `render` run the same checks first and also take `--theme`.
```

with:

```markdown
`preview` and `render` run the same checks once, before they stage anything, and also take `--theme`.
```

Leave the rest of the line as it is.

- [ ] **Step 12: Type check, lint and format (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && pnpm type-check:video-producer > /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m6-impl/task3-typecheck.log 2>&1; echo "typecheck exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && F="apps/ava-video-producer/scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts apps/ava-video-producer/scripts/video/runVideoCommand.ts apps/ava-video-producer/scripts/video/runPictureCommand.ts apps/ava-video-producer/scripts/video/preview/preview.ts apps/ava-video-producer/scripts/video/render/render.ts apps/ava-video-producer/scripts/video/render/runPictureRender.ts apps/ava-video-producer/scripts/video/__tests__/themedTextPreflight.integration.test.ts"; ./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error ${=F}; echo "lint exit=$?"; pnpm format:oxfmt --check ${=F}; echo "format exit=$?"
```

Expected: all three `exit=0`. (`${=F}` splits the list into words in zsh.)

- [ ] **Step 13: Commit**

```bash
git -C ../.. add apps/ava-video-producer/scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts apps/ava-video-producer/scripts/video/runVideoCommand.ts apps/ava-video-producer/scripts/video/runPictureCommand.ts apps/ava-video-producer/scripts/video/preview/preview.ts apps/ava-video-producer/scripts/video/render/render.ts apps/ava-video-producer/scripts/video/render/runPictureRender.ts apps/ava-video-producer/scripts/video/__tests__/themedTextPreflight.integration.test.ts apps/ava-video-producer/docs/video-pipeline.md
git -C ../.. commit -m "$(cat <<'EOF'
refactor(ava-video-producer): check video picture text fit once, in validate

video preview and video render validate the plan on every frame, then
preview(), render() and runPictureRender() checked it again on a theme
loaded a second time. runVideoCommand now loads one snapshot, validates
with it and passes it to runPictureCommand, and the three repeat checks
and the props-file theme fallback are gone. Command tests prove an
overflowing field still stops both commands before staging and that
video render renders each stock frame once.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: The motion command runs in-process

help-me-pick: implement L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Modify: `scripts/motion/runMotionCommand.ts` (whole file)
- Modify: `scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts`

- [ ] **Step 1: Confirm nothing names `_main`**

```bash
rg -n "_main|runMotionCommand" scripts tests src --glob '!scripts/curateCapture/**' --glob '!scripts/captureAvandar/**'
```

Expected: only `scripts/motion/runMotionCommand.ts` (its `_main` declaration and call) and `scripts/motion/motion.ts` (the two `./runMotionCommand.ts` references). No test names `_main`.

- [ ] **Step 2: Write the motion render command test**

In `scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts`:

Change the `node:fs/promises` import to:

```ts
import { readdir, rm, writeFile } from "node:fs/promises";
```

Add this import directly above `import { runVideoCommand } from "../video/runVideoCommand";`:

```ts
import { runMotionCommand } from "../motion/runMotionCommand";
```

Add this helper directly below `_countMetricCounterFrames`:

```ts
/** Lists a directory's entries, or none when it does not exist. */
async function _listDirectory(directory: string): Promise<string[]> {
  return readdir(directory).catch(() => {
    return [];
  });
}
```

Append this test at the end of the file:

```ts
test("motion render stops at an overflowing field before staging", async (context) => {
  const directory = await _useInertLicense(context);
  const inputFile = path.join(directory, "word-reveal-request.json");
  await writeFile(inputFile, JSON.stringify(OVERFLOW_REQUEST));
  const stageParent = path.join(APP_ROOT, "out/motion/render/word-reveal");
  const stagedBefore = await _listDirectory(stageParent);
  await assert.rejects(
    runMotionCommand(["render", "word-reveal", "--input", inputFile]),
    _isWordOverflowAt("input.words.0.word"),
  );
  assert.deepEqual(await _listDirectory(stageParent), stagedBefore);
});
```

- [ ] **Step 3: Run the tests and watch them fail**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts 2>&1 | tee "$EVIDENCE/task4-red.log" | tail -20
```

Expected: the file fails to load with a `SyntaxError` saying `../motion/runMotionCommand` does not provide an export named `runMotionCommand`, so `ℹ fail 1`.

- [ ] **Step 4: Export `runMotionCommand(argv)`**

Replace the whole of `scripts/motion/runMotionCommand.ts` with:

```ts
#!/usr/bin/env node
import path from "node:path";
import { pathToFileURL } from "node:url";
import { MotionRequests } from "../MotionRequests/MotionRequests";
import { requireLicense } from "../requireLicense";
import { InventoryView } from "../runProducerCommand/InventoryView/InventoryView.mjs";
import { ProducerCli } from "../runProducerCommand/ProducerCli/ProducerCli.mjs";
import { previewMotionRequests } from "./previewMotionRequests";
import { renderMotionRequests } from "./renderMotionRequests";

/**
 * Runs one `motion` CLI command after the license guard: `list` shows the
 * presets, and `preview` and `render` work on the requests
 * `MotionRequests.fromArgs` resolves and checks on every frame. The `motion`
 * script runs it on the process arguments.
 */
export async function runMotionCommand(
  argv: readonly string[] = process.argv.slice(2),
): Promise<void> {
  requireLicense();
  const args = MotionRequests.parseArgs(argv);
  const { command, entries } = args;
  if (command === "list") {
    process.exitCode = await InventoryView.show({
      rows: entries.map((entry) => {
        return {
          id: entry.id,
          group: entry.category,
          name: entry.name,
        };
      }),
      words: JSON.parse(process.env.AVA_PRODUCER_LIST_FILTER ?? "[]"),
    });
  } else {
    const requests = await MotionRequests.fromArgs({ args });
    if (command === "preview") {
      await previewMotionRequests(requests);
    } else {
      await renderMotionRequests(requests);
    }
  }
}

if (
  process.env.AVA_PRODUCER_WORKER_ENTRY === import.meta.url ||
  (process.argv[1] &&
    import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
) {
  runMotionCommand().catch((error: unknown) => {
    ProducerCli.failure("motion", error);
    process.exitCode = 1;
  });
}
```

Only the name, the export, the `argv` parameter, the docstring and the guard's call change. `requireLicense()` stays the first call.

- [ ] **Step 5: Run the command tests and the license entry-point tests**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts 2>&1 | tee "$EVIDENCE/task4-green.log" | tail -12
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/__tests__/producer-commands-require-valid-license.integration.test.ts scripts/__tests__/direct-help-precedes-license-and-effects.integration.test.ts scripts/__tests__/invalid-public-options-stop-before-work.integration.test.ts 2>&1 | tee "$EVIDENCE/task4-license.log" | tail -12
```

Expected: `ℹ tests 4`, `ℹ pass 4` for the first run; `ℹ fail 0` for the second. The license tests are unchanged and spawn `scripts/motion/motion.ts list`, so they prove the guard still stops the motion entry point. If a spawned test times out, apply the tsx cache ground rule and rerun that file alone.

- [ ] **Step 6: Type check, lint and format (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && pnpm type-check:video-producer > /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m6-impl/task4-typecheck.log 2>&1; echo "typecheck exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && F="apps/ava-video-producer/scripts/motion/runMotionCommand.ts apps/ava-video-producer/scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts"; ./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error ${=F}; echo "lint exit=$?"; pnpm format:oxfmt --check ${=F}; echo "format exit=$?"
```

Expected: all three `exit=0`.

- [ ] **Step 7: Commit**

```bash
git -C ../.. add apps/ava-video-producer/scripts/motion/runMotionCommand.ts apps/ava-video-producer/scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts
git -C ../.. commit -m "$(cat <<'EOF'
refactor(ava-video-producer): export runMotionCommand with an argv parameter

The motion command's body becomes runMotionCommand(argv), mirroring
runVideoCommand, so a test can drive it in-process. The license guard
stays its first call. A command test proves an overflowing input stops
motion render before it stages anything.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: Motion helpers stop re-checking

help-me-pick: implement L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Modify: `scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts`
- Modify: `scripts/motion/previewMotionRequests.ts:9-10,170-180`
- Modify: `scripts/motion/renderMotionRequests.ts:4-5,243-259`
- Modify: `scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts:14,109-124`
- Modify: `scripts/video/__tests__/themedTextPreflight.integration.test.ts` (header, imports at lines 15, 22, 26, 37, the test at lines 173-201)

- [ ] **Step 1: Write the helper frame-count tests**

In `scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts`, add these imports so the relative imports read in this order:

```ts
import { previewMotionRequests } from "../motion/previewMotionRequests";
import { renderMotionRequests } from "../motion/renderMotionRequests";
import { runMotionCommand } from "../motion/runMotionCommand";
import { MotionRequests } from "../MotionRequests/MotionRequests";
import { runVideoCommand } from "../video/runVideoCommand";
```

Append these two tests at the end of the file:

```ts
test("motion preview renders no stock frame after its entry check", async (context) => {
  const counter = _countMetricCounterFrames(context);
  const requests = await MotionRequests.fromArgs({
    args: MotionRequests.parseArgs(["preview", "metric-counter"]),
  });
  assert.equal(counter.frames, 180);
  counter.frames = 0;
  // A stale source hash stops the preview at its first step after the entry
  // check, before anything is staged.
  await assert.rejects(
    previewMotionRequests(
      requests.map((motionRequest) => {
        return { ...motionRequest, sourceHash: "stale" };
      }),
    ),
    /Stock renderer changed during preview or render/,
  );
  assert.equal(counter.frames, 0);
});

test("motion render renders no stock frame after its entry check", async (context) => {
  const counter = _countMetricCounterFrames(context);
  const requests = await MotionRequests.fromArgs({
    args: MotionRequests.parseArgs(["render", "metric-counter"]),
  });
  assert.equal(counter.frames, 180);
  counter.frames = 0;
  // A copied theme keeps the stock fit cache from answering a repeat check,
  // and a stale source hash stops the render at its first step after the
  // entry check, before anything is staged.
  await assert.rejects(
    renderMotionRequests(
      requests.map((motionRequest) => {
        return {
          ...motionRequest,
          sourceHash: "stale",
          theme: { ...motionRequest.theme },
        };
      }),
    ),
    /Stock sources changed during request resolution/,
  );
  assert.equal(counter.frames, 0);
});
```

- [ ] **Step 2: Run the tests and watch both fail**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts 2>&1 | tee "$EVIDENCE/task5-red.log" | tail -30
```

Expected: `ℹ tests 6`, `ℹ fail 2`: `motion preview renders no stock frame after its entry check` with `19 !== 0` and `motion render renders no stock frame after its entry check` with `180 !== 0`.

- [ ] **Step 3: Remove the repeat check from `previewMotionRequests`**

In `scripts/motion/previewMotionRequests.ts`, delete lines 9-10:

```ts
import { assertTextFitReport } from "../../src/showcase/textFit/assertTextFitReport";
import { getStockRequestTextFitReport } from "../../src/showcase/textFit/getStockRequestTextFitReport";
```

Replace the docstring and the check (lines 170-180):

```ts
/**
 * Previews every request: sample stills, a contact sheet, and a manifest for
 * each, under `out/motion/preview/`. Use it to inspect presets before they
 * are rendered.
 */
export async function previewMotionRequests(
  requests: readonly MotionRequest[],
): Promise<void> {
  requests.forEach(({ request, theme }) => {
    assertTextFitReport(getStockRequestTextFitReport({ request, theme }));
  });
```

with:

```ts
/**
 * Previews every request: sample stills, a contact sheet, and a manifest for
 * each, under `out/motion/preview/`. Use it to inspect presets before they
 * are rendered. Expects requests from `MotionRequests.fromArgs`, which has
 * checked the text fit of every frame of each.
 */
export async function previewMotionRequests(
  requests: readonly MotionRequest[],
): Promise<void> {
```

- [ ] **Step 4: Remove the repeat check from `renderMotionRequests`**

In `scripts/motion/renderMotionRequests.ts`, delete lines 4-5:

```ts
import { assertTextFitReport } from "../../src/showcase/textFit/assertTextFitReport";
import { getStockRequestTextFitReport } from "../../src/showcase/textFit/getStockRequestTextFitReport";
```

Replace the docstring and the check (lines 243-259):

```ts
/**
 * Renders, gates, and delivers every request one at a time under
 * `out/motion/deliveries/`, after checking that each has a current preview.
 */
export async function renderMotionRequests(
  requests: readonly MotionRequest[],
): Promise<void> {
  requests.forEach(({ request, theme }) => {
    assertTextFitReport(
      getStockRequestTextFitReport({
        frameCoverage: "all",
        request,
        theme,
      }),
    );
  });
```

with:

```ts
/**
 * Renders, gates, and delivers every request one at a time under
 * `out/motion/deliveries/`, after checking that each has a current preview.
 * Expects requests from `MotionRequests.fromArgs`, which has checked the
 * text fit of every frame of each.
 */
export async function renderMotionRequests(
  requests: readonly MotionRequest[],
): Promise<void> {
```

- [ ] **Step 5: Run the command tests and watch them pass**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts 2>&1 | tee "$EVIDENCE/task5-green.log" | tail -12
```

Expected: `ℹ tests 6`, `ℹ pass 6`, `ℹ fail 0`.

- [ ] **Step 6: Delete the helper refusal tests the command tests replace**

In `scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts`, delete the import at line 14:

```ts
import { renderMotionRequests } from "../motion/renderMotionRequests";
```

and delete the whole test `motion rendering rejects before checking previews or starting a render` (lines 109-124) with the blank line after it. The kept test `motion request resolution rejects before returning a request` is the all-frame refusal at the motion entry point.

In `scripts/video/__tests__/themedTextPreflight.integration.test.ts`:

- Replace the header with:

  ```ts
  /**
   * Cross-entry-point preflight tests proving CLI validation, showcase export
   * preparation, and caption requests share one fit report and never trust
   * client validity flags.
   */
  ```

- Delete `OVERFLOW_FORK_INPUT,` from the `filmTextFit.fixtures` import (line 15), and delete the imports `getStockRequestTextFitReport` (line 22), `renderMotionRequests` (line 26) and `import type { MotionRequest } from "../../MotionRequests/MotionRequests";` (line 37).
- Delete the whole test `standalone stock render preflight rejects an overflowing request before staging or rendering` (lines 173-201) with the blank line after it. `motion render stops at an overflowing field before staging` replaces it.

- [ ] **Step 7: Run the focused motion and preflight tests**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts scripts/video/__tests__/themedTextPreflight.integration.test.ts scripts/MotionRequests/MotionRequests.test.ts 2>&1 | tee "$EVIDENCE/task5-focused.log" | tail -12
```

Expected: `ℹ fail 0`. `validate-and-export-check-every-frame` now has 5 tests and `themedTextPreflight` 6.

- [ ] **Step 8: Type check, lint and format (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && pnpm type-check:video-producer > /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m6-impl/task5-typecheck.log 2>&1; echo "typecheck exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && F="apps/ava-video-producer/scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts apps/ava-video-producer/scripts/motion/previewMotionRequests.ts apps/ava-video-producer/scripts/motion/renderMotionRequests.ts apps/ava-video-producer/scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts apps/ava-video-producer/scripts/video/__tests__/themedTextPreflight.integration.test.ts"; ./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error ${=F}; echo "lint exit=$?"; pnpm format:oxfmt --check ${=F}; echo "format exit=$?"
```

Expected: all three `exit=0`.

- [ ] **Step 9: Commit**

```bash
git -C ../.. add apps/ava-video-producer/scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts apps/ava-video-producer/scripts/motion/previewMotionRequests.ts apps/ava-video-producer/scripts/motion/renderMotionRequests.ts apps/ava-video-producer/scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts apps/ava-video-producer/scripts/video/__tests__/themedTextPreflight.integration.test.ts
git -C ../.. commit -m "$(cat <<'EOF'
refactor(ava-video-producer): check motion text fit once, in fromArgs

MotionRequests.fromArgs checks every frame of every request before motion
preview or motion render starts, and previewMotionRequests and
renderMotionRequests checked the same input again. Their repeat checks
are gone. Tests prove neither helper renders a stock frame after the
entry check; the helper refusal tests they replace are deleted.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 6: Each fit cache says which repeat it saves

help-me-pick: implement L1 (hours=0.2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Modify: `src/stock/textFit/getStockFitFromParsedRequest.ts:16`
- Modify: `src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts:64`

This task changes comments only, so it has no red test. The measurements that justify both caches are re-taken in Task 8.

- [ ] **Step 1: Document the stock fit cache**

In `src/stock/textFit/getStockFitFromParsedRequest.ts`, insert directly above `const LAST_RENDER = new WeakMap<` (line 16):

```ts
/**
 * The last check per theme source and coverage. It answers a stock film's
 * second check where a composition or job re-checks the film its entry
 * point has just checked: `FilmComposition` after `useGatedFilmReadiness`
 * in the live player, and `renderFilm` after the showcase export request.
 */
```

- [ ] **Step 2: Document the gallery fit cache**

In `src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts`, insert directly above `const STOCK_FIT_REPORT_CACHE = new Map<string, FilmTextFitReport>();` (line 64):

```ts
/**
 * Fit reports by preset, theme, snapshot content and request, so the cards,
 * the preview dialog and a theme the user returns to reuse one check. The
 * stock fit cache cannot answer these: each hook instance builds its own
 * snapshot object.
 */
```

- [ ] **Step 3: Run the cache tests, type check, lint and format**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/getStockFitFromParsedRequest.test.ts 2>&1 | tail -8
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && pnpm type-check:video-producer > /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m6-impl/task6-typecheck.log 2>&1; echo "typecheck exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && F="apps/ava-video-producer/src/stock/textFit/getStockFitFromParsedRequest.ts apps/ava-video-producer/src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts"; ./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error ${=F}; echo "lint exit=$?"; pnpm format:oxfmt --check ${=F}; echo "format exit=$?"
```

Expected: `ℹ fail 0` and all three `exit=0`.

- [ ] **Step 4: Commit**

```bash
git -C ../.. add apps/ava-video-producer/src/stock/textFit/getStockFitFromParsedRequest.ts apps/ava-video-producer/src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts
git -C ../.. commit -m "$(cat <<'EOF'
docs(ava-video-producer): say which repeat each text fit cache saves

The stock fit cache answers a stock film's second check in the live
player and the export job. The gallery cache answers checks repeated
across cards, the preview dialog and a returning theme. Each now says so,
so the next reader does not have to measure again.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 7: Docs and inventories match

help-me-pick: agents-following-long-procedures L1 (hours=0.2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** only a doc whose statement this search shows false. This task changes docs only, so it has no red test.

- [ ] **Step 1: Search the producer docs and inventories**

```bash
rg -n -i "runPictureRender|renderMotionRequests|previewMotionRequests|runPictureCommand|LAST_RENDER|STOCK_FIT_REPORT_CACHE|stock fit cache|gallery fit cache|props file|props-file|re-?checks?|same checks|preflight" docs AGENTS.md README.md ../../docs/video-producer-nomenclature.md --glob '!docs/superpowers/**' --glob '!docs/motion-atlas/*.json' --glob '!docs/evidence/**' --glob '!docs/theme-coverage/**'
```

- [ ] **Step 2: Correct any statement M6 makes false**

Read each hit. Known hits that stay true and need no edit: `docs/video-pipeline.md:41` (edited in Task 3), `docs/reusable-motion.md:129` ("recheck any recording-aligned absolute cues"), `docs/motion-atlas-validation.md:24` ("revised chart transition rechecked"), `docs/motion-atlas/implementation-rulings.md:124` ("recheck current files"), `docs/stock-motion-library.md` ("The CLI validates before bundling", spec design 6) and `docs/font-system/paint-measured-conversion.md` (edited in Task 2). Edit only a line that says a picture or motion helper checks text fit itself, that `runPictureRender` reads the theme from the props file, or that a fit cache works differently from Task 6's docstrings. Expected: no edit.

- [ ] **Step 3: Commit only if a doc changed**

```bash
git -C ../.. status --short
```

If a doc changed, commit it with `docs(ava-video-producer): match the docs to one text fit check per command` and the trailer. Otherwise record "no doc edit" in `$EVIDENCE/task7.txt`.

---

### Task 8: After measurements: fit passes, timings and both caches

help-me-pick: agents-following-long-procedures L2 (hours=1.5 cause=known material=familiar stakes=none verified=no)

High-risk: no

**Files:** none (evidence only). Never commit during this task.

- [ ] **Step 1: Confirm the tree and the idle machine**

```bash
git -C ../.. status --short; git -C ../.. log --oneline -1; pgrep -fl "node --tes[t]|theme:parit[y]|comparePaintMeasure[d]|remotio[n]"; echo "pgrep-exit=$?"; _machineState "after block start"
```

Expected: clean status, the last task commit, no process and `pgrep-exit=1` (wait and repeat if a process prints).

- [ ] **Step 2: Record fit passes per command after the change**

Run the five Task 1 Step 5 commands again, writing to `"$EVIDENCE/passes-after.jsonl"` and `"$EVIDENCE/passes-after.err"`, then the same `node -e` summary on `passes-after.jsonl`. Expected:

| Command | Passes | Frames | Stopped at sentinel |
| --- | ---: | ---: | --- |
| `video validate storyboards/motion-reference.json` | 1 | 540 | false |
| `video preview storyboards/motion-reference.json` | 1 | 540 | true |
| `video render storyboards/motion-reference.json` | 1 | 540 | true |
| `motion preview metric-counter` | 1 | 180 | true |
| `motion render metric-counter` | 1 | 180 | true |

Stop and report if a row differs.

- [ ] **Step 3: Time the `motion render all` preflight after the change, three runs**

Run the Task 1 Step 6 command line again with every `-before` replaced by `-after` and every `before, run` label by `after, run`, then the same `node -e` summary on `timing-motion-all-after.jsonl`. Expected: three lines with `170 passes (detail omitted)`, `frames=30600`, `sentinel=true`, and `elapsedMs` near 0.4 times the before median.

- [ ] **Step 4: Time one sampled check of every preset after the change**

Run Task 1 Step 7 with `timing-sampled-after.json` and `.err` and the label `sampled timing after`.

- [ ] **Step 5: Time the 170-preset all-frame total under Figtree Studio after the change**

Run Task 1 Step 8 (background) with `timing-all-figtree-after.json` and `.err` and the label `all-frame figtree timing after`. Expected: a total near 66,000 ms (the spec's prototype).

- [ ] **Step 6: Confirm the block stayed idle**

Run Task 1 Step 9 again. Expected: `0`.

- [ ] **Step 7: Re-take the before figure if the machine state shifted**

Compare the 1-minute load averages recorded in `machine-state.txt` at "motion render all before, run 1" and "motion render all after, run 1". If they differ by more than 2.0, or a process above 50 percent CPU appears in one block's busiest list and not in the other's, re-take the `motion render all` before figure now, in the same session:

```bash
mv "$EVIDENCE/timing-motion-all-before.jsonl" "$EVIDENCE/timing-motion-all-before-task1.jsonl"
git -C ../.. checkout "$START" -- apps/ava-video-producer/src apps/ava-video-producer/scripts
git -C ../.. diff --cached --stat | tail -1
```

Then run the Task 1 Step 6 command line again (it writes a new `timing-motion-all-before.jsonl`), and restore the branch's code at once:

```bash
git -C ../.. checkout HEAD -- apps/ava-video-producer/src apps/ava-video-producer/scripts
git -C ../.. status --porcelain; echo "status-exit=$?"
```

Expected after the restore: no output (a clean tree). Never commit between the two checkouts. If the session stops between them, the restore command above is the recovery. Otherwise (no shift), write "before figure from Task 1, no shift" to `$EVIDENCE/same-session.txt`.

- [ ] **Step 8: Summarize the timings**

```bash
node "$SCRIPTS/summarizeTimings.mjs" "$EVIDENCE" | tee "$EVIDENCE/timing-summary.md"
```

Expected: the table and `TARGET MET`. If it prints `TARGET MISSED`, stop and report the table to the controller: the spec's target (M6-D9) is not met.

- [ ] **Step 9: Re-take the stock fit cache measurement**

```bash
mkdir -p .temp/m6 && cp "$SCRIPTS/galleryCacheMeasure.tsx" "$SCRIPTS/stockCacheReplay.mts" .temp/m6/
COV=$(mktemp -d "$EVIDENCE/cov-XXXX"); NODE_V8_COVERAGE="$COV" SCENARIO=live FILM=stock-metric-counter THEME=classic node --import tsx --import ./scripts/yaml/registerYaml.ts .temp/m6/stockCacheReplay.mts 2> /dev/null | tail -1; node "$SCRIPTS/coverageCounts.mjs" "$COV" getFilmTextFitReport getRenderedTextFitReport
COV=$(mktemp -d "$EVIDENCE/cov-XXXX"); NODE_V8_COVERAGE="$COV" SCENARIO=export FILM=stock-metric-counter THEME=classic node --import tsx --import ./scripts/yaml/registerYaml.ts .temp/m6/stockCacheReplay.mts 2> /dev/null | tail -1; node "$SCRIPTS/coverageCounts.mjs" "$COV" getFilmTextFitReport getRenderedTextFitReport
COV=$(mktemp -d "$EVIDENCE/cov-XXXX"); NODE_V8_COVERAGE="$COV" SCENARIO=live FILM=qetl-motion THEME=classic node --import tsx --import ./scripts/yaml/registerYaml.ts .temp/m6/stockCacheReplay.mts 2> /dev/null | tail -1; node "$SCRIPTS/coverageCounts.mjs" "$COV" getFilmTextFitReport getRenderedTextFitReport
```

Expected (measured at the start revision on 2026-12-12): `{"getFilmTextFitReport":3,"getRenderedTextFitReport":2}` for both `stock-metric-counter` scenarios. The first film check is `ShowcaseFilms.load`'s own; the replayed pair costs one render, so the cache saves one. `qetl-motion` gives `{"getFilmTextFitReport":3,"getRenderedTextFitReport":9}` (the cache never hits for a film with several stock requests; recorded only).

- [ ] **Step 10: Re-take the gallery fit cache measurement, with and without the cache**

With the cache:

```bash
COV=$(mktemp -d "$EVIDENCE/cov-XXXX"); NODE_V8_COVERAGE="$COV" SCENARIO=cards-dialog node --import tsx --import ./scripts/yaml/registerYaml.ts .temp/m6/galleryCacheMeasure.tsx 2> /dev/null | tail -1; node "$SCRIPTS/coverageCounts.mjs" "$COV" getStockRequestTextFitReport getRenderedTextFitReport
COV=$(mktemp -d "$EVIDENCE/cov-XXXX"); NODE_V8_COVERAGE="$COV" SCENARIO=theme-return node --import tsx --import ./scripts/yaml/registerYaml.ts .temp/m6/galleryCacheMeasure.tsx 2> /dev/null | tail -1; node "$SCRIPTS/coverageCounts.mjs" "$COV" getStockRequestTextFitReport getRenderedTextFitReport
COV=$(mktemp -d "$EVIDENCE/cov-XXXX"); NODE_V8_COVERAGE="$COV" SCENARIO=dialog-reopen node --import tsx --import ./scripts/yaml/registerYaml.ts .temp/m6/galleryCacheMeasure.tsx 2> /dev/null | tail -1; node "$SCRIPTS/coverageCounts.mjs" "$COV" getStockRequestTextFitReport getRenderedTextFitReport
```

Expected `getRenderedTextFitReport`: 2, 4 and 2 (measured at the start revision).

Without the cache, through a temporary one-line edit that is reverted at once:

```bash
sed -i '' 's/^  const cached = STOCK_FIT_REPORT_CACHE.get(cacheKey);$/  const cached = undefined;/' src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts; git -C ../.. diff --stat
```

Expected: `1 file changed, 1 insertion(+), 1 deletion(-)`. Run the three commands above again, then revert:

```bash
git -C ../.. checkout -- apps/ava-video-producer/src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts; git -C ../.. status --porcelain; echo "status-exit=$?"
```

Expected bypassed `getRenderedTextFitReport`: 3, 6 and 4 (the spec's figures), and a clean status after the revert.

- [ ] **Step 11: Record the cache measurements and decide**

Write `$EVIDENCE/cache-measurements.md` with one table: sequence, film or preset, `getFilmTextFitReport` or `getStockRequestTextFitReport` count, `getRenderedTextFitReport` count with the cache, and (gallery) without it. The stock fit cache still saves a render when both `stock-metric-counter` scenarios show fewer renders than film checks. The gallery cache still saves renders when each scenario renders fewer times with it than without it. If either cache no longer saves a render, stop and report to the controller: the spec requires removing that cache and telling the coordinator, and that is not done inside this task.

---

### Task 9: Conversion gate on the final head, all 170 presets

help-me-pick: agents-following-long-procedures L1 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none (evidence only).

- [ ] **Step 1: Run the gate from a scratch copy of the baselines**

Run with `run_in_background` (about 40 minutes), alone in the worktree:

```bash
GATE_DIR=$(mktemp -d "$EVIDENCE/gate-final-XXXX"); cp -R "$BASELINES"/. "$GATE_DIR"/; PRESETS=$(ls "$BASELINES" | sed -n 's/\.baseline\.json$//p' | paste -sd, -); echo "$PRESETS" | tr ',' '\n' | wc -l; git -C ../.. rev-parse HEAD; PRESETS="$PRESETS" RECORD_DIR="$GATE_DIR" node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts > "$EVIDENCE/gate-final.log" 2>&1; echo "gate-exit=$?"
```

Expected: `170`, the head revision, then `gate-exit=0`.

- [ ] **Step 2: Count the presets and failures**

```bash
tail -1 "$EVIDENCE/gate-final.log" | node -e 'let text = ""; process.stdin.on("data", (chunk) => { text += chunk; }).on("end", () => { const rows = Object.entries(JSON.parse(text).summary); console.log(JSON.stringify({ presets: rows.length, failing: rows.filter(([, row]) => (row.failures ?? 0) > 0).map(([preset]) => preset) })); });'
```

Expected: `{"presets":170,"failing":[]}`. If any preset fails, stop and report the failing presets with their `.compare.json` files from the gate folder. Never change code or baselines in this task.

---

### Task 10: Full producer suite, type check and strict lint

help-me-pick: agents-following-long-procedures L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none (evidence only).

- [ ] **Step 1: Full producer suite**

Run with `run_in_background` (about 15 to 18 minutes), alone in the worktree:

```bash
pnpm test > "$EVIDENCE/final-suite.log" 2>&1; echo "exit=$?"; grep -E "ℹ (tests|pass|fail|cancelled|skipped|todo) " "$EVIDENCE/final-suite.log"
```

Expected: `exit=0`, `ℹ fail 0`, `ℹ cancelled 0`. If a file fails, rerun it alone with the focused command; a file that passes alone failed from load (report both runs), a file that fails alone is a real failure to fix before going on.

- [ ] **Step 2: Type check and strict lint (repository root, one after the other)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && pnpm type-check:video-producer > /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m6-impl/final-typecheck.log 2>&1; echo "typecheck exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && pnpm lint > /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m6-impl/final-lint.log 2>&1; echo "lint exit=$?"; tail -15 /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m6-impl/final-lint.log
```

Expected: both `exit=0`; oxlint reports 0 errors with unused disable directives as errors, and stylelint passes. The trailing react-doctor step is advisory. No file outside `apps/ava-video-producer` and `docs/superpowers` changed, so the root `pnpm type-check` is not needed.

- [ ] **Step 3: Format check on every changed code file**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && pnpm format:oxfmt --check $(git diff --name-only 6f4774d1905ce2cbf3069b14df652aec7dfbc831..HEAD -- '*.ts' '*.tsx' '*.mts'); echo "format exit=$?"
```

Expected: `format exit=0`.

---

### Task 11: Scope, residue and the line change

help-me-pick: agents-following-long-procedures L1 (hours=0.2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none (evidence only).

- [ ] **Step 1: M5's files and `validate.ts` are untouched**

```bash
git -C ../.. diff --stat "$START"..HEAD -- apps/ava-video-producer/src/showcase/textFit/evaluateStageShotTextFit.ts apps/ava-video-producer/src/scenes apps/ava-video-producer/src/storyboard apps/ava-video-producer/scripts/video/validate.ts; echo "done"
```

Expected: only `done`.

- [ ] **Step 2: No repeat check or fallback is left**

```bash
rg -n "_readThemeFromPropsFile|effectiveTheme" scripts; rg -n "assertTextFitReport|getStoryboardTextFitReport|getStockRequestTextFitReport" scripts/video scripts/motion; rg -n "loadVideoThemeSnapshot" scripts/video
```

Expected: nothing for the first search; only `scripts/video/validate.ts` (its two imports and its one call) for the second; only `scripts/video/runVideoCommand.ts` (import and call) for the third.

- [ ] **Step 3: Measure the line change against the start revision**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m6-preflight-once && S=6f4774d1905ce2cbf3069b14df652aec7dfbc831; echo "all:"; git diff --shortstat $S..HEAD; echo "code:"; git diff --shortstat $S..HEAD -- . ':(exclude)docs' ':(exclude)*.md' ':(exclude)*__tests__*' ':(exclude)*.test.*' ':(exclude)*.fixtures.*'; echo "tests:"; git diff --shortstat $S..HEAD -- '*__tests__*' '*.test.*' '*.fixtures.*'; echo "docs:"; git diff --shortstat $S..HEAD -- docs '*.md'
```

Expected: code is a net deletion (about 45 lines out, about 25 in, mostly the key helper, the theme parameter and four docstrings). Record all four lines in `$EVIDENCE/line-change.txt`.

- [ ] **Step 4: Clean up and report**

```bash
rm -rf .temp/m6; git -C ../.. status --short
```

Expected: a clean status. Report to the controller: branch, final revision, start revision, the spec and plan paths, each command above with its result, the RED and GREEN logs of Tasks 2 to 5, `passes-before.jsonl` and `passes-after.jsonl`, `timing-summary.md`, `cache-measurements.md`, `same-session.txt` or the re-take, `machine-state.txt`, the gate result, the suite counts, the line change, any file changed outside the Files table with a one-sentence reason, and every plan decision that changed during implementation.

---

## Run by the controller, not a task

- **Finishing a plan.** `avandar-code-review`, then the full `review-prep`, in sequence, per `super-wrapper`. If a review fix changes code under `src/stock` or `src/showcase`, rerun Task 9; if it changes any code, rerun Task 10.
- **Walkthrough.** `docs/code-walkthroughs/<date>_font-system-preflight-once.md` from the `review-prep` as-built walkthrough of the reviewed revision. It records `timing-summary.md`, the pass counts before and after, and `cache-measurements.md` (spec acceptance proofs 2 to 4).
- **Deferred work.** `motion render all` failing with `EMFILE` in `StockFingerprintModule.fromRequest` (M6-D10) goes on the deferred-work list as high priority, fixed by hashing the stock sources once per command with its own test.

## Final review

help-me-pick: bug-hunting-and-code-review L3 (hours=1.5 cause=unknown material=familiar stakes=none verified=no)

Review the branch from `6f4774d19` to HEAD after Task 11.

| Check | How |
| --- | --- |
| The memo changes no verdict or markup | `_buildSlotKey` keeps NaN, the infinities and `-0` distinct; the memo wraps only the measure function; Task 2 RED then GREEN logs; the gate samples and Task 9 show zero failures |
| Per-frame issue recording is intact | The recorder still runs on every report; the repeated-overflow test passes before and after |
| One check per command | Task 8 pass counts: 1 per `video` command and per single-preset `motion` command, 170 for `motion render all` |
| Refusal before staging | The three "stops at an overflowing field" tests; the kept `validate`, `fromArgs`, showcase export, `renderFilm` and caption tests |
| One snapshot per command | `runPictureCommand` has no `loadVideoThemeSnapshot`; `runPictureRender` reads no props file; `plan` loads no theme |
| Licence guard | `requireLicense()` first in `runVideoCommand` and `runMotionCommand`; the tests use `LicenseFixtures` only; no new environment variable |
| Caches justified | Task 8 cache table; both docstrings name the repeat each cache saves |
| Timing target | `timing-summary.md` says `TARGET MET`; machine state recorded around every run |
| Scope | Task 11 Step 1 empty; no M5 file or `validate.ts` changed; `EMFILE` untouched |
| Repository rules | Functions of 45 lines or fewer, files of 400 or fewer, `_` prefixes, block-bodied arrows, no loops in TypeScript, no em dashes, comments with no plan, task or history references, Conventional Commit subjects with the trailer, docstrings that say what each thing is for |

## Spec coverage

| Spec item | Task |
| --- | --- |
| Design 1 and M6-D1, M6-D3: one snapshot per `video` command, three repeat checks and the props-file fallback removed | 3 |
| Design 2 and M6-D2: motion repeat checks removed, `runMotionCommand(argv)` exported, `_main` named by no test | 4, 5 |
| Design 3 and M6-D4: per-check memo, its invariants (same verdicts, per-frame recording, no mutation, scope of one call) and the docs sentence | 2 (evidence in [Memo key evidence](#memo-key-evidence)) |
| Design 4, M6-D5, M6-D6: both caches stay, with docstrings; measurements re-taken | 6, 8 |
| Design 5 and M6-D8: kept, restated, deleted and added tests (plus P4's two helper tests) | 3, 4, 5 |
| Design 6: `video-pipeline.md`, `paint-measured-conversion.md`, the docs search | 3, 2, 7 |
| M6-D7: showcase export keeps both checks | No change (nothing in `scripts/showcase` is edited) |
| M6-D9: five times the median under Classic, Figtree Studio and Inter Studio | 1, 8 |
| M6-D10: `EMFILE` deferred | Ground rule "Out of scope"; controller's deferred-work list |
| Acceptance 1: refusal before staging, test 4 red then green | 3 (RED log) |
| Acceptance 2: fit passes before and after | 1, 8 |
| Acceptance 3: timing ratios with machine state | 1, 8 |
| Acceptance 4: cache justification | 8 |
| Acceptance 5: conversion gate, 170 presets | 9 (samples in 2) |
| Acceptance 6: type check, strict lint, full suite | 10 (per task: 2 to 6) |
| Acceptance 7: size, code a net deletion | 11 |
| Risks: shared result object, tests relying on helper refusals, timing noise | 2 Step 2c; 3 and 5 (every direct caller found: `themedTextPreflight` and `validate-and-export-check-every-frame` only); timing ground rule and 8 Step 7 |
