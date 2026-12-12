# Font System M6: Preflight Runs Once per Command, Slow Presets Profiled (Design)

- **Roadmap:** `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, milestone M6.
- **Sources:** Linear `AVA-789` (two presets take about a second for one sampled check) and review finding 6 of the 2026-12-07 review of PR 338: component 2 findings F3 (the gallery keeps a second fit report cache) and F4 (three preflight calls repeat a check), with the stock fit cache note under F1. F1 itself was resolved by M3 and M4.
- **Branch:** `feat/fs-m6-preflight-once`, cut from `6f4774d19` on `feat/video-producer-font-system` (the integrated head after M1, M10, M2, M3, M4 and M11). M5 runs in parallel from `718834cc8`.
- **Kickoff default applied, with one revision:** internal render helpers stop re-checking, and every CLI and showcase entry point still checks once. The two slow presets land within five times the median sampled check. The revision: the slow-preset fix is a per-check measurement memo in the shared stock fit entry point rather than a change in either preset, because profiling shows the repeated measurement is shared behaviour that the two presets amplify (M6-D4).
- **Decisions:** the spec writer sent the design questions to the milestone controller on 2026-12-12. The controller stopped without answering and the run told the spec writer to decide. Every decision below is therefore the spec writer's recommended answer, and the controller or coordinator may revise any of them at spec signoff: M6-D1 (question 1), M6-D4 (question 2), M6-D5 (question 3), M6-D6 (question 4, decided by the milestone's own rule), M6-D8 (question 5) and M6-D10 (question 6).

Paths are relative to `apps/ava-video-producer` unless they start with `docs/roadmaps`, `docs/superpowers` or name the repository root.

## Intent

Each CLI command evaluates a plan's text fit once per distinct input and coverage, at its entry point. No helper the command calls afterwards checks the same input again. One check measures each distinct text run once, however many frames paint it. That brings Linked Parameter Rehearsal under Figtree Studio from about 19 times the median sampled check (1,233 against 64.5 ms) to under 3 times. A fit cache stays only where a recorded measurement shows it saves a render. Nothing a user sees, renders or exports changes. The conversion gate proves that for all 170 presets, because the memo sits in shared stock fit code. The milestone is a net deletion of code.

## Live state at the start revision

Every item was re-checked at `6f4774d19`, because the review's line numbers predate M3, M4 and M11.

### Where each command checks text fit

| Command | Entry check (stays) | Repeat checks (go) | Composition check (out of scope) |
| --- | --- | --- | --- |
| `video validate` | `validate()` in `_runValidatedCommand` (`scripts/video/runVideoCommand.ts:112`), all frames | None | None |
| `video preview` | The same `validate()` call, all frames | `preview()` (`scripts/video/preview/preview.ts:71`), sampled, on a theme `runPictureCommand` loaded from disk a second time (`scripts/video/runPictureCommand.ts:22-24`) | `ThemedStoryFilm` in the stills browser |
| `video render` | The same `validate()` call, all frames | `render()` (`scripts/video/render/render.ts:70`), sampled. `runPictureRender()` (`scripts/video/render/runPictureRender.ts:44-47`), sampled, with a fallback that reads the theme back from the props file (`:20-31`). Both on the second theme load | `ThemedStoryFilm` in the render browser |
| `motion preview` | `MotionRequests.fromArgs` (`scripts/MotionRequests/MotionRequests.ts:120-126`), all frames | `previewMotionRequests` (`scripts/motion/previewMotionRequests.ts:178-180`), sampled | `StockClip` in each still's page |
| `motion render` | The same `fromArgs` check, all frames | `renderMotionRequests` (`scripts/motion/renderMotionRequests.ts:251-259`), all frames | `StockClip` in the render browser |

Facts that decide the design:

- `runPictureRender` has one production caller, `render()` (`render.ts:58`), which always passes `theme`. Only `scripts/video/__tests__/themedTextPreflight.integration.test.ts` reaches the props-file fallback.
- `getStoryboardTextFitReport` themes the plan itself (`_prepareThemedPlanContext`), so checking `runPictureCommand`'s themed plan evaluates the same shots, captions and stock requests as `validate()` checking the authored plan.
- Every one of the 170 stock contracts loops 180 frames, and the 19 sampled frames (`DEFAULT_TEXT_FIT_FRAMES`: every tenth frame plus frame 179) all lie inside the loop. A sampled check after an all-frame check of the same input therefore cannot find anything new. Coverage only affects stock rendering: caption and stage checks do not depend on it.
- `scripts/video/validate.ts` needs no edit. It stays the `video` command's one check, and M5 owns the rest of its body.

### Showcase and browser callers (unchanged)

The showcase entry points each check once: film load (`scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts:204` stock, `:264` storyboard, sampled), export request (`scripts/showcase/server/handleApiRequest.ts:77`, all frames), export job (`scripts/showcase/renderFilm.ts:328`, all frames) and caption request (`scripts/showcase/makeCaptionFilesFromRequest/makeCaptionFilesFromRequest.ts:112`). The export request loads the film, which checks sampled frames, then checks all frames. That is two entry points chained in one request, not a helper repeat, and it costs one sampled pass (about a tenth of the all-frame pass). It stays (M6-D7). Browser callers are the gated live player (`src/showcase/GatedLiveFilm/useGatedFilmReadiness.ts:43-45`), the gallery fit state, the dialog's proposed-fix evaluator and the catalog worker.

### Measured baseline

All measurements were taken at `6f4774d19`. Before each run, `pgrep -fl "node --test|theme:parity|comparePaintMeasured|remotion"` printed nothing. The 1-minute load average was 3.6 to 6.2 on 14 cores, mostly the Virtualization framework VM (about 30 to 130 percent of one core) and `mediaanalysisd`. Counts come from V8 precise coverage (`NODE_V8_COVERAGE`) and a frame counter wrapped around `stockRenderers`. The measurement scripts are kept with the run evidence (`m6-evidence/`), outside the repository. None of them edits a source file, except the gallery cache bypass below, a temporary edit reverted at once.

**Fit passes per command (Classic).** `motion-reference` is the tracked plan with three stock shots. A pass is one call of `getStoryboardTextFitReport` or `getStockRequestTextFitReport`. Each command runs to its first step after preflight and stops there, before anything is staged.

| Command | Passes | Stock frames rendered |
| --- | ---: | ---: |
| `video validate storyboards/motion-reference.json` | 1 | 540 |
| `video preview storyboards/motion-reference.json` | 2 | 597 (540 + 57) |
| `video render storyboards/motion-reference.json` | 2 measured before the preview proof, plus `runPictureRender`'s pass by reading | 597 measured, 654 by reading (the three stock shots share one theme source, so the single-entry stock fit cache misses each of them again) |
| `motion preview metric-counter` | 2 | 199 (180 + 19) |
| `motion render metric-counter` | 2 | 180 (the second pass is a stock fit cache hit) |
| `motion render all` | 340 | 61,200 (both passes render every frame: the cache keeps one entry per theme source, and all 170 requests share one source) |

**`motion render all` preflight, Classic, one run:** 75.2 s from command start to the first step after preflight, of which `MotionRequests.fromArgs` took 38.6 s. Under Figtree Studio the command stops at preset 74, `pooled-donor-allocation` (`AVA-792`, fixed in M8), so until M8 lands Classic is the only theme where the whole-catalog preflight can be timed end to end.

**One sampled check of each default input, median of 5 runs, fresh snapshot per run (the `AVA-789` method):**

| Preset | Classic | Figtree Studio |
| --- | ---: | ---: |
| Linked Parameter Rehearsal | 32.8 ms | 1,233 ms |
| Reject and Replace | 21.8 ms | 43.6 ms |
| Bar Race | 18.2 ms | 253 ms |
| Median of 170 presets | 27.9 ms | 64.5 ms |
| All 170 presets | 5.3 s | 13.1 s |

Reject and Replace is no longer slow. `AVA-789`'s 430 ms and 998 ms predate its move to paint-measured text fit (`01d00807f`, "make paint-measured text fit the only model"). It sits at the median under Classic and below it under Figtree Studio.

**What Linked Parameter Rehearsal measures repeatedly.** A CPU profile puts about 80 percent of one check in `RehearsalValue`. On every frame, each value lane measures its whole loop envelope (every value the label shows across the 180-frame loop) to prove that sampled preflight cannot miss a wider value between samples. The envelope is identical on every frame. Counted through `getRenderedTextFitReport`'s `onCollector` hook, one sampled check under Figtree Studio makes 5,377 slot measurements for 285 distinct slots. The 285 distinct layouts also exceed the 128-entry text metrics cache (`TEXT_METRICS_LIMITS.cacheEntries`), so most measurements miss it and lay the text out again. Bar Race does the same in `useRacingBarValueFit` (6,745 measurements for 379 distinct slots). Every preset repeats its measurements across frames to some degree: the median preset makes 285 measurements per sampled check, and repeat ratios of 12 to 19 are common. Linked Parameter Rehearsal and Bar Race are the outliers because their envelopes do not fit the text metrics cache.

### The two caches

| Cache | Where | What it keys on | Measured |
| --- | --- | --- | --- |
| Stock fit cache (`LAST_RENDER`) | `src/stock/textFit/getStockFitFromParsedRequest.ts:16-49` | Theme source object, then frame coverage, then one entry: the last request | Saves the second check of a **stock film** twice: in the live player, where `FilmComposition` re-checks the film that `useGatedFilmReadiness` checked (the Remotion Player spreads `inputProps` into the component without cloning, so the theme object is shared), and in the showcase export job, where `renderFilm` re-checks the film the export request checked (`withNarration` returns a stock film unchanged). Replays of both sequences: 2 evaluations, 1 render. It never hits for films with two or more stock requests on one source (`qetl-motion` live player: 9 evaluations, 9 renders). In the CLI, its only hit is `motion render <preset>`'s repeat, which M6 removes. It never hits in the gallery |
| Gallery fit cache (`STOCK_FIT_REPORT_CACHE`) | `src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts:63-91` | Preset, outer-scope theme hash, snapshot content digest, request JSON, outer override ids. Up to 256 entries | Saves renders. In a JSDOM harness with the real hooks (two cards and the dialog under the gallery theme context), the same sequences with the cache bypassed through a temporary local edit, reverted at once, render 3 instead of 2 times (cards, then the dialog opens), 6 instead of 4 (theme A to B to A) and 4 instead of 2 (dialog opens, closes, opens). Each hook instance builds its own snapshot object (`ThemeDrafts.toSnapshot` returns a new object), so the stock fit cache cannot answer across instances or after a theme returns. F3's premise is gone: before M3 the cache key needed a font signature whose computation rendered the graphic. Since M3 the identity only resolves the theme |

## Decisions

| ID | Decision | Alternatives considered | Reason |
| --- | --- | --- | --- |
| M6-D1 | `video preview` and `video render` drop all three repeat checks (`preview()`, `render()`, `runPictureRender()`) and the props-file fallback. `runPictureCommand` receives the theme `_runValidatedCommand` loaded, so one command uses one snapshot | Remove only `runPictureRender`'s check, as the roadmap names it, and keep the sampled checks in `preview()` and `render()` | With one snapshot, those checks re-run the same input on frames the all-frame check has just passed. Keeping them adds 57 frames for `motion-reference` (11 percent) and protects nothing |
| M6-D2 | `motion preview` and `motion render` drop their repeat checks. `MotionRequests.fromArgs` is the one check | None | The roadmap names both. `fromArgs` checks every frame of every request before either function runs |
| M6-D3 | The theme snapshot is loaded once per `video` command, in `_runValidatedCommand`. `motion` already loads it once, in `fromArgs` | Load it again in `runPictureCommand`, as today | A second disk load is the only way the repeat checks could ever see a different input, and only if the theme file changes mid-command. One snapshot makes the command's check and its render agree by construction |
| M6-D4 | One check measures each distinct slot once: `getRenderedTextFitReport` memoizes its measure function for the duration of one call, keyed by the slot's JSON. Neither preset changes | Each slow preset measures its loop envelope once per check (preset drawing code changes, benefits only those two). Raise the text metrics cache size (shared with stage and caption text, every hit still clones, not enough on its own) | The repetition is shared behaviour, not a defect of two presets. A prototype through the `onCollector` hook cut Linked Parameter Rehearsal under Figtree Studio from 1,233 to 148 ms sampled (2.9 times the new median of 50.7 ms) and from 11.7 to 0.6 s at all-frame coverage. It cut Bar Race from 253 to 75 ms, and the 170-preset all-frame totals from 35.6 to 27.9 s (Classic) and from 106 to 66 s (Figtree Studio). It changes about 5 lines in one file |
| M6-D5 | The stock fit cache stays as it is | Key it by request so films with several stock requests also hit (about line-neutral, but entries pile up for every typed input in the gallery dialog until the theme changes, unless capped). Remove it (costs one render per stock film in the live player and in the export job) | It saves the second check of a stock film in two production flows that M6 does not own (the composition's preflight and the export job's entry check) |
| M6-D6 | The gallery fit cache stays as it is | Delete it as F3 proposed | Measured above: it saves one to two renders in each of three ordinary gallery sequences, and nothing else can answer those calls |
| M6-D7 | The showcase export request keeps both its film-load check and its all-frame check | Let `ShowcaseFilms.load` skip its check for exports | They are two entry points chained in one request. Skipping would need a new option on `load` (more code), and the roadmap scopes M6 to CLI repeats |
| M6-D8 | Defence-in-depth tests move from helpers to commands (design 5) | Spawn the CLIs. Keep the helper checks as defence in depth | A helper that no longer checks cannot be tested for refusing. The command is what a user runs, so the refusal is proven where it matters, and one test turns red if a repeat check comes back |
| M6-D9 | The slow-preset target is five times the median sampled check of the same run, under Classic, Figtree Studio and Inter Studio | A fixed time in milliseconds | A ratio within one run cancels machine load, which moves every absolute number by 20 to 30 percent on this host |
| M6-D10 | `motion render all` failing with `EMFILE` (see "Out of scope and deferred") stays out of M6 and goes on the deferred-work list as high priority | Fix it in M6, since M6 edits `renderMotionRequests` anyway | It belongs to the preview proof path, not to text fit, and needs its own test. M6's preflight timing stops at the first step after preflight, so the failure does not affect M6's proofs |

## Design

### 1. Video picture commands check through `validate()` only

- `scripts/video/runVideoCommand.ts`: `_runValidatedCommand` passes the `theme` it loaded to `runPictureCommand`. The `preview` and `render` branches always have a theme, because the load covers `validate`, `preview` and `render`.
- `scripts/video/runPictureCommand.ts`: takes `theme: VideoThemeSnapshot` in its options and no longer imports `loadVideoThemeSnapshot`. Its docstring says the command passes in the snapshot it validated.
- `scripts/video/preview/preview.ts` and `scripts/video/render/render.ts`: delete the `assertTextFitReport(getStoryboardTextFitReport(...))` line and both imports. Each docstring states that the caller has already checked the plan's text fit.
- `scripts/video/render/runPictureRender.ts`: delete `_readThemeFromPropsFile`, the check, the `theme` option and the `fs` import. `render.ts` stops passing `theme` to it. The docstring becomes "Runs the shared render script, which renders, encodes and gates the picture." The props file still carries the theme for the composition, unchanged.

### 2. Motion commands check through `fromArgs` only

- `scripts/motion/renderMotionRequests.ts` and `scripts/motion/previewMotionRequests.ts`: delete the `requests.forEach(... assertTextFitReport ...)` block and its two imports. Each docstring says that it expects requests from `MotionRequests.fromArgs`, which has checked every frame of each.
- `scripts/motion/runMotionCommand.ts`: `_main` becomes the exported `runMotionCommand(argv = process.argv.slice(2))`, mirroring `runVideoCommand(argv)`, so a test can drive the command in-process. It still calls `requireLicense()` first. The direct-run guard calls `runMotionCommand()`. This is a rename and a parameter, with no new logic. The licence entry-point tests (`scripts/__tests__/ProducerLicenseEntryPoints.ts` and the tests that read it) keep passing unchanged. The plan checks whether any of them names `_main`.

### 3. One check measures each distinct slot once

In `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`, the function passed to `createTextFitCollector` (`:186-189`) keeps a `Map` from `JSON.stringify(slot)` to the `StockTextLayoutResult` that `getTextFitInsideOwnBounds(slot)` returned, created per `getRenderedTextFitReport` call. On a repeat it returns the stored result. It still calls `onSlot` for every slot, as now.

Invariants the plan must keep and check:

- **Same verdicts and markup.** `getTextFitInsideOwnBounds` is a pure function of the slot's data. A `TextSlot` holds only plain data (strings, numbers, booleans, `ResolvedTypeStyle`, bounds, hints), so equal JSON means equal input. The plan confirms that no slot field holds a function, a `Map` or a value that JSON loses (`undefined` inside an array, `NaN`).
- **Per-frame issue recording is unchanged.** The memo wraps only the measurement. `createTextFitCollector`'s recorder still runs for every report call and records each issue with the current frame. `report.layouts` still keeps the first layout per slot id.
- **No caller mutates a measured result.** A memo hit returns the same object a previous frame received. The plan searches the readers of measured layouts (`measureSlotForPaint`, the primitives, the presets that read `fitted.slot`) for writes into the result, and shows none. The 170-preset gate would show any difference in markup or verdict.
- **Scope is one check.** The memo is created inside the call and discarded with it. Drawing (no collector) is untouched: `measureSlotForPaint`, `Text` and `FitText` call `getTextFitInsideOwnBounds` directly, as now.

`docs/font-system/paint-measured-conversion.md` gains one sentence beside its coverage paragraph: one check measures each distinct text run once, however many frames paint it.

### 4. Caches

No cache behaviour changes (M6-D5, M6-D6). The plan re-runs both cache measurements at the final head and records them in the walkthrough. Each cache keeps a docstring line saying which repeat it saves, so the next reader does not have to measure again: the stock fit cache saves a stock film's second check in the live player and the export job, and the gallery cache saves checks across cards, the dialog and a theme returning.

### 5. Tests

**Kept unchanged.** In `scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts`: `validate rejects a frame missed by sampled storyboard preflight`, `motion request resolution rejects before returning a request` (the motion entry check, every frame), `showcase export rejects before enqueueing`, `showcase rendering rejects before rendering a film` and `film reports expose their effective coverage`. In `scripts/video/__tests__/themedTextPreflight.integration.test.ts`: the wrapped-lines agreement test, the curated-theme acceptance test, the non-text semantic rejection test and both showcase draft tests. `src/stock/textFit/getStockFitFromParsedRequest.test.ts` stays, because the cache stays.

**Restated.**

- `themedTextPreflight.integration.test.ts`, first test: `_makeFailingEntryActions` drops the `preview()` and `runPictureRender()` actions, which no longer check. Its title becomes "CLI validate, showcase render and caption requests report the same overflowing nested slot before rendering". The command-level test below covers what the two actions proved.
- `themedTextPreflight.integration.test.ts`, `standalone stock render preflight rejects an overflowing request before staging or rendering`: replaced by the `motion render` command test below.
- `validate-and-export-check-every-frame.integration.test.ts`, `motion rendering rejects before checking previews or starting a render`: deleted. It called `renderMotionRequests` directly with a cloned theme to dodge the stock fit cache. The all-frame refusal at the motion entry point is the kept `fromArgs` test, and the command-level test covers the stop before staging.

**Added**, in one file that spans both CLIs: `scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts`. The tests run in-process with an inert licence file from `tests/LicenseFixtures.ts` and restore `process.env` afterwards. They use a real Classic overflow: `word-reveal` with the masked word `"WWWWWW"`, which Classic refuses as `word-overflow` at `input.words.0.word` (the same input `legacy-authored-contracts-preserve-rendering.integration.test.ts` uses). Plans and input files live in a temporary directory outside the repository, so the command's workspace is the producer app and nothing under `.videos/` is touched.

1. `video render stops at an overflowing field before staging`: `runVideoCommand(["render", planFile])` rejects with `TextFitPreflightError` whose first issue is field `shots.0.props.input.words.0.word`, reason `word-overflow`, and `out/<plan id>/render` does not exist afterwards.
2. `video preview stops at an overflowing field before staging`: the same with `"preview"`, and `out/<plan id>/preview` does not exist afterwards.
3. `motion render stops at an overflowing field before staging`: `runMotionCommand(["render", "word-reveal", "--input", inputFile])` rejects with field `input.words.0.word`, and no new directory appears under `out/motion/render/word-reveal`.
4. `video render checks each stock frame once before requiring preview proof`: a plan with one `metric-counter` stock shot that fits. `context.mock.method` wraps `stockRenderers["metric-counter"]` to count frames. `runVideoCommand(["render", planFile])` rejects at the missing preview proof (`requireMatchingPreview`, before any staging), and the count is exactly 180. At the start revision it is 199 (the all-frame check, then `render()`'s 19 sampled frames), so the test is red before design 1 and green after.

`motion render` gets no frame-count test: for a single preset the stock fit cache hides the repeat, and `motion render all` takes too long for the suite. The recorded pass counts cover it.

### 6. Docs

- `docs/video-pipeline.md` (line 41 at the start revision): "`preview` and `render` run the same checks first" stays true. The plan adds "once" if the sentence would otherwise suggest a re-check. Nothing else in the pipeline docs names the removed checks.
- `docs/font-system/paint-measured-conversion.md`: the sentence from design 3.
- `docs/stock-motion-library.md` ("The CLI validates before bundling") stays true and is not edited.
- The plan searches the producer docs and inventories for `runPictureRender`, `renderMotionRequests`, `previewMotionRequests` and the two caches, and corrects any statement M6 makes false.

## Boundary with M5

M6 does not edit `src/showcase/textFit/evaluateStageShotTextFit.ts`, the stage layout modules, the storyboard schema refinement, the scene layouts or `scripts/video/validate.ts`. Its source edits are the eight script files in designs 1 and 2, `getRenderedTextFitReport.tsx`, and one docstring line each in `getStockFitFromParsedRequest.ts` and `useStockPreviewFitState.ts` (design 4). None of them is in M5's scope. The pass counter needs no source edit: it reads V8 coverage counts and wraps `stockRenderers` (an object, as existing tests do) in a measurement script. If M5 changes `getStoryboardTextFitReport`'s structure before M6 measures again, the counter still counts calls of that function by name.

## Acceptance proofs

1. **Refusal before staging.** The four tests of design 5 pass, along with the kept and restated tests in `themedTextPreflight.integration.test.ts` and `validate-and-export-check-every-frame.integration.test.ts`. Test 4 is shown red on the start revision before design 1 lands (red/green).
2. **Fit passes per command, before and after.** Rerun the counts above at the final head with the same scripts and commands. Expected after: every `video` row and every single-preset `motion` row has 1 pass, and `motion render all` has 170 (one per request). `video preview` and `video render` render 540 frames, `motion preview` and `motion render` of one preset render 180, and `motion render all` renders 30,600 frames.
3. **Timing ratios.** On an idle machine (the `pgrep` above prints nothing), record `date -u`, `uptime`, the `pgrep` output and the five busiest processes (`ps -Ao pcpu,comm -r | head -6`) before and after every timing run. Report the median of at least 3 runs for each:
   - The `motion render all` preflight under Classic, from command start to the first step after preflight, before and after, as a ratio. The before figure is taken at the start revision in the same session, or the plan explains why the recorded 75.2 s is comparable. Expected: about 0.4.
   - One sampled check of each default input (5 runs each, the `AVA-789` method) under Classic, Figtree Studio and Inter Studio, before and after. Report Linked Parameter Rehearsal, Reject and Replace and Bar Race as ratios to the same run's median of 170 presets. Target: Linked Parameter Rehearsal and Reject and Replace at or below 5 times that median under all three themes (M6-D9).
   - The 170-preset all-frame total under Figtree Studio, before and after, as the whole-catalog figure that M8 currently blocks for the command itself.
4. **Cache justification.** Rerun both cache measurements of the table above at the final head and record them in the walkthrough. If either cache no longer saves a render, it is removed and the coordinator is told.
5. **Conversion gate.** `getRenderedTextFitReport.tsx` is shared stock fit code, so all 170 presets run on the final head with `"failures":0`, from a scratch copy of the recorded baselines, as the shared brief describes.
6. **Checks.** `pnpm type-check:video-producer` from the repository root, strict lint, and the full producer suite pass on the final head. No file outside `apps/ava-video-producer` and `docs/superpowers` changes, so the root type check is not needed.
7. **Size.** The measured line change against `6f4774d19`, split into code, tests and docs. Code is a net deletion: about 45 lines go (the five repeat checks and their imports, the props-file fallback, the second theme load) and about 6 come in (the memo and the theme parameter).

## Risks

- **A memo hit returns a shared object.** If any reader mutates a measured layout, a later frame would see the change. Design 3's search and the 170-preset gate cover it. If the search finds a writer, the memo returns a structured clone instead, at a small cost.
- **Tests that relied on the helpers' refusals.** Any other test that expects `preview()`, `render()` or `renderMotionRequests()` to throw on overflow will fail. The plan searches `scripts`, `src` and `tests` for direct calls and restates each one like design 5.
- **Timing noise.** The host runs a VM and media analysis in the background, which can move medians by 20 to 30 percent. Within-run ratios (M6-D9) and recorded machine state address that. A timing taken while another milestone's heavy job runs is discarded and repeated.

## Out of scope and deferred

- The refusal inside the text primitives at draw time, and the compositions' own preflight (`ThemedStoryFilm`, `StockClip`, `FilmComposition`).
- Keying the stock fit cache by request (M6-D5 alternative).
- **`motion render all` cannot complete at the start revision.** `npm run motion -- render all` (Classic) exited 1 with `EMFILE: too many open files` after 2 minutes 4 seconds, after the text fit check and before anything was staged. `renderMotionRequests` starts 170 `StockFingerprintModule.fromRequest` calls together, and each one re-reads and re-hashes every stock source file (`_getStockSourceHashFromRoot`). `previewMotionRequests` does the same through `verifySources`, so `motion preview all` is likely affected too (not run). Disposition (M6-D10): a high-priority deferred-work item, fixed by hashing the sources once per command, with its own test.

## Open questions

None open. Every decision above was taken by the spec writer after the controller stopped without answering, and any of them may be revised at spec signoff.
