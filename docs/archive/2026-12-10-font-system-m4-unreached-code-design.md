# Font System M4: Remove Code Nothing Reaches, Add the Editor Reason Code (Design)

- **Roadmap:** `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, milestone M4.
- **Sources:** review findings 4 and 8 of the 2026-12-07 review of PR 338: component 1 finding 3 (layout operations with no caller), component 2 findings F2 (catalog single-item re-check) and F7 (capability errors classified by wording), component 3 findings 1 (structure-only schema twins), 8 (storyboard caption overrides) and 10 rows 1, 3 and 5 (the `admitted` flag, unused baseline modes, the test that reads a theme file back). Two residues M3 recorded, W18 and W19, are judged here as optional pure deletions.
- **Branch:** `feat/fs-m4-unreached-code`, cut from `e229eb370` on `feat/video-producer-font-system` (the integrated head after M1, M10, M2 and M3).
- **Kickoff decisions applied:** the catalog's single-item re-check is deleted, not re-wired (settled). The revisable default "a standalone stock request reports one issue per field, unless a consumer depends on the joined message" is kept: no consumer depends on it (see M4-D7).
- **Coordinator decisions applied:** the capability reason code also covers broken weight values through a rule keyed on the issue path, never on wording, and the rewording test covers those resolver cases too (M4-D5). `TextFitReport.revision` (W18) is deleted in M4. `getFallbackAssetsFromCuratedInstance` (W19) stays and stays on the deferred list (M4-D15).

Paths are relative to `apps/ava-video-producer` unless they start with `docs/roadmaps`, `docs/superpowers` or name the repository root.

## Intent

Delete every listed code path that only tests can reach, with the tests and types that exist only for it, and make the editor choose its capability guidance and one-click fixes from machine-readable data instead of English message text. Nothing a user sees, renders or exports changes, with one recorded exception: a standalone stock request that fails now reports each bad input field at its own path instead of one joined message at `input`, which storyboards already do. The milestone is a net deletion of code.

## Live state at the start revision

Every item was re-checked at `e229eb370`, because the review's line numbers predate M3. "Production callers" means callers outside tests, found by searching `src`, `scripts`, `showcase` entry points and the generated stock contract bundle.

| # | Item | Files and symbols | Production callers | What deletion removes | Consumers found |
| --- | --- | --- | --- | --- | --- |
| 1 | Fitted-size ladder and multi-style envelope | `src/textMetrics/getFittedTextLayoutFromText.ts` (69 lines), `src/textMetrics/getTextEnvelopeFromStyles.ts` (134), `src/textMetrics/__tests__/textLayoutFittingAndEnvelopes.integration.test.ts` (287), `TextEnvelope` in `textMetrics.types.ts`, `TEXT_METRICS_LIMITS.sizes` and `.styles` | None. Only the test file imports them. No barrel re-exports them. No inventory names them (only the archived 2026-11-22 design) | Two modules, one test file, one type, two limits | `TextIssue.knownBounds` is **not** removed: unlike the review's count, `getTextLayoutFromText.ts` now reads it (`issue.requiredBounds ?? issue.knownBounds`) |
| 2 | Catalog single-item re-check | `src/videoThemeEditor/catalogFitReport/useCatalogFitReport.ts`: `_tryIncrementalSnapshot`, the `typeof Worker !== "undefined"` gate in `_runCatalogCheckPass`, `CompletedCatalogRun`, `ActiveRunMeta`, `completedRef`, `activeRunMetaRef`, `RevisionInfo.themeBaseKey`, the docstring sentence "When only a single item's override changes, re-checks only that item's fixtures and merges the result". `catalogIncrementalHelpers.ts`: `getChangedOverrideItemIds`, `buildIncrementalCatalogSnapshot`. Test `src/videoThemeEditor/__tests__/incrementalCatalogSnapshot.integration.test.ts` (64 lines) | The hook has one caller, `MotionWorkspace.tsx`. The incremental branch runs only when `Worker` is undefined, which no browser is. Its bookkeeping (`completedRef`, `activeRunMetaRef`, `themeBaseKey`) is read only by that branch | About 95 lines of the hook, two helpers, one test file | `selectChangedStockContracts` stays: `useCatalogProposedFitFixes.ts` uses it for fix verification. No doc claims the incremental behaviour |
| 3 | Capability errors classified by wording | `src/videoThemeEditor/FontFitStatus/capabilityIssues/capabilityIssueGuidance.ts`: `/measured glyph widths/i` and `/weight/i` over `issue.message` in `formatCapabilityDiagnostic`, and `/weight/i` in `createProposedCapabilityFixesFromIssues`. Messages written in `src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.ts` `_getRoleIssues`. `VideoThemeIssue` is `{ path; message }` in `src/videoTheme/videoTheme.types.ts` | Guidance: `FitReportPanel.tsx`, `StockPreviewStatus.tsx`, `TokenRowIssue.tsx`. Fixes: `useProposedCapabilityFixes` from `ThemePanelFitReport.tsx` and `PreviewDialogContent.tsx`. All receive every draft issue (`gallery.draftIssues`), not only capability issues | Nothing deleted: adds a reason | The curated-style message always contains "at weight", so every curated style failure (weight, style, figures, dimensions) gets the weight guidance today. Three non-capability resolver messages also match `/weight/i` by accident (see design 3). `TokenRows.describeRowIssue` separately matches "does not point at a token" and "Reference cycle:" (M4-D6) |
| 4 | Structure-only schema twins | `stockRequestStructureSchema` (`src/stock/contracts/stockRequestSchema/stockRequestSchema.ts`), `structuralBeatSchema` and `continuityStructureSchema` (`src/continuity/continuitySchema/continuitySchema.ts`), `continuityStructureShotSchema` and `shotStructureSchema` (`src/storyboard/schema/shotSchema/shotSchema.ts`), the schema parameter of `makeStockShotSchemaFromRequestSchema`, the `parseStockInput` block in `validateStageShotGeometry.ts`, the second export in the generated stock bundle (`scripts/stock/buildStockContracts/buildStockContracts.ts`) | At runtime storyboards parse through the structure twins (`storyboardStructureSchema` uses `shotStructureSchema`). `scripts/MotionRequests/MotionRequests.ts` and `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts` call `stockRequestStructureSchema` through the bundle. The joined-message `stockRequestSchema` is parsed by `src/stock/StockCompositions.tsx` and `src/showcase/loadFilm/parseFilm.ts`. `shotSchema` and `continuitySchema` (the joined-message twins) are never parsed at runtime: their only non-test uses are `z.infer` types | Four twin schemas, one parameter, one dead re-parse, one bundle export | Both request bodies default the input the same way and run the same `contract.inputSchema.safeParse`, so they accept and reject the same set and return the same data. Probe at `e229eb370`: 1,098 requests (170 preset defaults, every declared fixture and binding example) all accepted by both; 45 shipped storyboards all accepted, with 3 stock shots and 23 continuity shots on which both continuity twins agree. Nothing reads the joined message: no test asserts it, the CLI already prints per-field issues, the editor calls `parseStockInput` directly. One doc sentence describes it (`docs/stock-motion-library.md`) |
| 5 | Storyboard caption overrides | `captionOptions` threaded through 19 files: `scripts/video/validate.ts`, `src/showcase/textFit/{evaluateCaptionsTextFit,filmTextFit.types,getStoryboardTextFitReport}.ts`, `src/storyboard/StoryFilm/{StoryFilm,FilmFrame,_FilmCaptions}.tsx`, `StoryFilmShared.types.ts` (`StoryFilmCaptionOptions`), `StoryFilmShared.ts` (`SceneHeightOptions` overrides), `src/storyboard/schema/schema.ts`, `storyboardSchema.ts`, and in `validateStoryboard/`: `storyboardValidation.types.ts` (`StoryboardCaptionOptions`), `validateStoryboard.ts`, `getSafeSceneHeight.ts`, `validateStoryboardShot.ts`, `validateStoryboardDimensions.ts`, `validateAvandarShot.ts`, `validateContinuityShot.ts` | None supplies a value. `validate`'s three callers (`runVideoCommand.ts`, `alignRecording.ts`, `scratchTts.ts`) omit it. `ThemedStoryFilm.tsx` and `StoryboardFilmPicture.tsx` render `StoryFilm` without it. No Remotion composition takes `StoryFilm` props from input props | The storyboard-level option end to end, plus `CaptionOverlay`'s `borderWidth` prop, which PR 338 added only to carry it (M4-D11) | `CaptionOverlay`'s documented `bottom` and `fontSize` stay (`docs/scene-api.md`). `CaptionLayout`'s `CaptionThemeOptions` stays (develop API). Two tests in `src/scenes/layout/__tests__/themedCaptionGeometry.integration.test.ts` pass `captionOptions: { bottom: 64 }` |
| 6a | `admitted` flag and duplicate id list | `src/videoTheme/videoFontRegistry/VideoFonts.ts`: `CuratedVideoFont.admitted`, `VIDEO_FONT_SCHEMA_IDS`, the filter that builds `VIDEO_FONT_IDS`. `"admitted": true` on all three curated entries of `videoFontRegistry.json` | Readers of `VIDEO_FONT_SCHEMA_IDS`: `makeValueSchemaFromDefinition.ts`, `getFontPickerOptionsFromRegistry.ts`, `VideoFonts.ts` itself, and `tests/helpers/SvgPaintAssertions/SvgTextWidth/SvgTextStyleHelpers.ts`. Nothing reads `admitted` except the filter | One flag, one list, the filter | Both lists are equal today (a test asserts it). The registry JSON is not in the font manifest and no theme hash or fingerprint reads the flag. The picker's `admittedFontIds` option is set only by a test and stays (M4-D12) |
| 6b | Two unused baseline modes | `src/scenes/layout/TextLayout.ts`: `StageBaselineMode` (`"cap-centered" \| "ink-centered" \| "line-box"`), the `mode` parameter of `getBaselineOffset` | One caller, `GraphEdgeText.tsx`, with `mode: "cap-centered"` | Two branches, one type, one test (`descender-inclusive text uses ink-centered baseline offset` in `themedStageLayout.integration.test.ts`) | Cap-centered returns `run.capHeight / 2`, unchanged, so nothing drawn moves |
| 6c | Test that reads the theme file back | `scripts/videoTheme/__tests__/every-token-has-a-reader/every-token-has-a-reader.integration.test.tsx`, test `studio semantic font and numeric tokens have actual renderer readers` (38 lines) | Not applicable | The resolved Studio asserts (covered by `studioFontAdmission.integration.test.ts`), the raw document read-back of `figtree-studio`, and five `text.*` liveness asserts (covered by the audit test beside it) | Two asserts are **not** covered elsewhere: `LIVE_TOKEN_PATHS.has("atomic.fontFamily")` and `.has("atomic.fontWeight")`, because `AUDITED_TOKEN_PATHS` skips every `atomic.` path. They stay (M4-D14) |
| 7a | W18: `TextFitReport.revision` | `src/stock/contracts/stockTextLayout/stockTextLayout.types.ts` (`TextFitReport.revision`), `src/stock/textFit/textFit.types.ts` (`toReport(revision)`), `createTextFitCollector.ts`, `getRenderedTextFitReport.tsx` (the `revision` option, its `"0"` default, `_getInvalidReport`) | Written with `"0"` by `getStockFitFromParsedRequest`, read by nothing. Catalog reports use their own snapshot revision and `FilmTextFitReport`, which has no revision. The conversion gate's rows do not hold it. No API body serializes the stock report | One field, one option, one parameter | M3's spec (M3-D7) kept the field believing catalog reports read it. They read `CatalogFitSnapshot.revision`, a different field |
| 7b | W19: `getFallbackAssetsFromCuratedInstance` | `src/videoTheme/VideoThemeHashes/typographyAssetHelpers.ts` | One caller, `getRoleDependenciesFromResolvedTiers.ts`, which reads only `.digests` | Not a pure deletion: the digests are computed from the asset list, so dropping the field saves two lines and needs a rename to stay accurate | Left as is (M4-D15) |

## Design

### 1. Fitted-size ladder and multi-style envelope

Delete `getFittedTextLayoutFromText.ts`, `getTextEnvelopeFromStyles.ts` and `__tests__/textLayoutFittingAndEnvelopes.integration.test.ts`. Delete the `TextEnvelope` type and the `sizes` and `styles` keys of `TEXT_METRICS_LIMITS` (every other key has readers). Keep `TextIssue.knownBounds`. A type check proves nothing else imports them, and the other `src/textMetrics/__tests__` files must still pass.

### 2. Catalog re-check without the single-item path

In `useCatalogFitReport.ts`:

- `_runCatalogCheckPass` always starts the runner with every fixture `makeCatalogFitFixturesFromContracts` returns for the draft (it already does when the incremental branch returns nothing).
- Delete `_tryIncrementalSnapshot`, `CompletedCatalogRun`, `ActiveRunMeta`, `completedRef`, `activeRunMetaRef` and the `meta` object. `_createSnapshotRunner` only forwards updates to state. `RevisionInfo` keeps only `revision`; the theme base key stays inside the revision string, which is what the hook compares.
- Rewrite the hook docstring to say what it does: debounced background text-fit checks of every built-in example under the draft's effective overrides, restarted from scratch on each change.

Move `selectChangedStockContracts` into its own module, `catalogFitReport/selectChangedStockContracts.ts`, update `useCatalogProposedFitFixes.ts`, and delete `catalogIncrementalHelpers.ts` and `__tests__/incrementalCatalogSnapshot.integration.test.ts` (M4-D2).

The `requestIdleCallback` branch of `createCatalogFitRunner.ts` and the main-thread fallback of `createCatalogWorkerRunner.ts` stay. The review named them as the same shape, but the fallback also runs when a fixture has no worker descriptor, and neither is in the roadmap's scope (M4-D3).

### 3. Reason code on capability issues

**Theme side, two lines plus a type.** In `src/videoTheme/videoTheme.types.ts`:

```ts
/** Why a theme cannot draw a role, for callers that act on the kind of problem. */
export type VideoThemeIssueReason =
  | "unmeasured-graphic-font"
  | "unsupported-curated-style";

export type VideoThemeIssue = Readonly<{
  path: string;
  message: string;
  reason?: VideoThemeIssueReason;
}>;
```

`_getRoleIssues` in `makeResolvedVideoThemeFromLibrary.ts` sets `reason: "unmeasured-graphic-font"` on the measured-glyph issue and `reason: "unsupported-curated-style"` on every issue mapped from `getTextStyleFromTypeStyle`. One code per site keeps today's mapping exactly: every curated style failure maps to the weight guidance now, because its message ends "Select a normal instance at weight ...". Messages are unchanged. No other issue creator changes, so the theme schema (`VideoThemeSchemas.ts`), the tier resolver and the editor's theme writer are untouched, which leaves M11's area alone.

`reason` survives `VideoThemeError`, `DraftThemeResolution` and `TokenRows.findTokenRowIssue`, which pass issue objects through. `filmThemeMessageHelpers._boundIssues` drops it when issues cross a window hop, which is harmless: nothing there classifies issues.

**Editor side, one classifier.** In `capabilityIssueGuidance.ts`, a private `_getCapabilityKind(issue)` returns `"unmeasured-font"`, `"weight"` or `"other"`:

1. `reason === "unmeasured-graphic-font"` gives `"unmeasured-font"`.
2. `reason === "unsupported-curated-style"` gives `"weight"`.
3. An issue whose `path` names a weight field, meaning it ends with `.weight` or starts with `atomic.fontWeight.`, gives `"weight"` (M4-D5).
4. Anything else gives `"other"`.

`formatCapabilityDiagnostic` switches on the kind (same three copy blocks as today). `createProposedCapabilityFixesFromIssues` treats the draft as a weight error when any issue's kind is `"weight"`. No code reads `issue.message` to choose a branch. The `why` line of the weight and generic copy still shows the resolver's message, by design: it is the detail line.

Rule 3 exists for three resolver messages that are not capability issues but match `/weight/i` today, so they get the weight headline and the weight one-click fixes, which verify because they repair the weight:

| Case | Message today | Path |
| --- | --- | --- |
| A weight reaches a literal that is not a weight, such as a role weight referencing a font stack | `Expected a fontWeight, found "..."` (`normalizeTokenValue`) | the weight field, such as `text.graphic.label.weight`, or `atomic.fontWeight.<key>` |
| A weight references a token that does not exist | `$atomic.fontWeight.<key> does not point at a token` | the field holding the reference |
| Weight references form a loop | `Reference cycle: ... → $atomic.fontWeight.<key>` | the field where the loop is detected |

Keying on the path keeps guidance and fixes for all three. It also adds one case: a schema issue on a weight field (zod messages never mention "weight") now gets the weight guidance and weight fixes, which pass verification before they are shown. That addition is accepted (M4-D5). One case is lost: a dangling `$atomic.fontWeight.*` reference written into a non-weight field (such as `size`) falls to the generic copy. It is contrived and its weight fixes would not repair it anyway.

The `/mono|courier|code/i` test in `_buildFontCapabilityCandidates` reads token paths, not wording, and stays.

### 4. One request schema

- `stockRequestSchema.ts`: the path-preserving body becomes `stockRequestSchema` (one issue per bad input field at `["input", ...path]`). Delete the `parseStockInput`-based body and `stockRequestStructureSchema`. `parseStockInput` itself and its joined message stay for its direct callers (`ContentDraftModule.ts` and tests).
- `continuitySchema.ts`: delete `structuralBeatSchema` and `continuityStructureSchema`. `stockBeatSchema` and `compositeBeatSchema` already use `stockRequestSchema`, which now carries the path-preserving body.
- `shotSchema.ts`: delete `continuityStructureShotSchema` and `shotStructureSchema`. `shotSchema` (continuity shot with `continuitySchema`, the shared shots, the stock shot) is the one shot schema. `storyboardStructureSchema.ts` (on `develop` before PR 338, kept) composes `shotSchema`. `schema.ts` drops the `shotStructureSchema` export.
- `makeStockShotSchemaFromRequestSchema.ts` becomes `stockShotSchema.ts`, exporting a constant `stockShotSchema` built from `stockRequestSchema` (M4-D9). Its docstring loses "strict and structural modes".
- `validateStageShotGeometry.ts`: delete the `parseStockInput` block and its docstring clause. Zod runs a `superRefine` only after the base parse succeeds, so the block only ever re-parses an input that already parsed. Contract schemas return inputs that re-parse unchanged (the legacy authored-contract tests assert it for authored inputs), so it can never fire.
- `buildStockContracts.ts`: the generated bundle exports only `stockRequestSchema`, and the `Contracts` pick names only it. `MotionRequests.ts` and `ShowcaseFilms.ts` call `contracts.stockRequestSchema`, which is the same implementation they call today under the other name, so CLI output and showcase films are unchanged. The fixture stub in `buildStockContracts/__tests__/buildStockContracts.fixtures.ts` drops its second export.

The only behaviour change is the error shape of a standalone `stockRequestSchema` parse (Remotion stock compositions and the showcase film loader), which moves from one joined message at `input` to one issue per field, as storyboards already report. Accept and reject sets are unchanged.

### 5. Caption overrides

Remove `captionOptions` from `validate`, `StoryboardValidationOptions`, `makeStoryboardSchemaFromOptions` / `parseStoryboard` / `safeParseStoryboard` options, the six validators and `getSafeSceneHeight`, `StoryboardTextFitOptions` and `evaluateCaptionsTextFit`, `StoryFilm`'s `Props`, `FilmFrame` and `_FilmCaptions`. Delete `StoryboardCaptionOptions` and `StoryFilmCaptionOptions` and their re-exports from `storyboardSchema.ts` and `schema.ts`. `SceneHeightOptions` keeps only `theme`. Remove `borderWidth` from `CaptionOverlayProps` and the `CaptionOverlay` call into `CaptionLayout.captionGeometry` (M4-D11). With every override undefined today, reservation and drawing already used the theme alone, so the caption band of every storyboard is unchanged.

In `themedCaptionGeometry.integration.test.ts`, the CaptionOverlay test keeps its `bottom: 64` on the component (a documented prop) and parses the plan without overrides. The "Node validator, StoryFilmShared, and StoryFilmPicture share safe and box heights" test keeps its claim with theme-only geometry. The `captionBand ... theme overrides` test passes `bottom` straight to `CaptionLayout` and stays.

### 6. Small residues

- **One font id list.** `VIDEO_FONT_IDS = objectKeys(registry)`. Delete `VIDEO_FONT_SCHEMA_IDS`, `CuratedVideoFont.admitted` and the three `"admitted": true` keys. Its readers switch to `VIDEO_FONT_IDS`. The order is the registry order both ways, so the theme schema's font enum and its JSON Schema are unchanged. Docstrings that describe internal, unadmitted families (`CuratedVideoFont`, `VIDEO_FONT_REGISTRY`, `VIDEO_FONT_IDS`) are rewritten. Delete `assert.deepEqual(VIDEO_FONT_SCHEMA_IDS, VIDEO_FONT_IDS)` from `getTextStyleFromTypeStyle.themes.test.ts`.
- **One baseline mode.** Delete `StageBaselineMode`. `getBaselineOffset({ run })` returns `run.capHeight / 2`, documented as cap-centered. Delete the ink-centered test, keep `cap-centered pills use capHeight/2 for baseline offset`.
- **Read-back test.** Replace `studio semantic font and numeric tokens have actual renderer readers` with `atomic font family and weight tokens are read through the roles that reference them`, holding only the two atomic liveness asserts (M4-D14).

### 7. W18 and W19

Delete `TextFitReport.revision`, the `revision` parameter of `toReport` (now `toReport()`), the `revision` option and default of `getRenderedTextFitReport`, and `revision` in `_getInvalidReport`. Rewrite the `TextFitReport` docstring ("Declared-slot results for Node preflight ..."). Test call sites drop the argument: `createTextFitCollector.test.tsx`, `measureSlotForPaint.test.ts`, `ownBoxDrawingDiagnostics.integration.test.tsx`, `MeasuredSvgText.test.tsx`, `stockTextLayout.fixtures.ts` (`getReportFromSlots` loses `revision`), `stockTextLayout.paint.integration.test.ts` (including the `narrow.revision` assertion and the text-free deep-equal) and `stockTextLayout.policies.integration.test.ts`.

W19 stays as it is, on the deferred list.

## Docs to update in this milestone

| Doc | Change |
| --- | --- |
| `docs/stock-motion-library.md` (around line 153) | "`stockRequestSchema` validates the strict envelope and reports content failures under `input`" becomes: reports each content failure at its own `input.<path>`, the same paths a storyboard reports |
| `docs/video-theme.md`, "Author diagnostics and export gating" | One sentence: capability issues carry a `reason` (`unmeasured-graphic-font`, `unsupported-curated-style`), and the editor picks its guidance and one-click fixes from the reason and the issue path, never from message wording |

No inventory names the ladder, the envelope, the incremental path, the twins, the caption overrides, the `admitted` flag, the baseline modes or the fit report revision (searched `docs/`, the app's `docs/`, `docs/font-system/` and the helper catalog). `docs/scene-api.md` documents only `bottom` and `fontSize` on `CaptionOverlay`, which stay. Superpowers specs, plans, walkthroughs and the archive are historical and are not edited.

## Test strategy (red/green)

### New tests

1. **Accept and reject sets, written before any twin is removed.** `src/__tests__/storyboard-and-stock-request-schemas-keep-their-accept-sets.integration.test.ts`. While the twins exist, each case also asserts that the twin gives the same outcome. The twin assertions are removed in the same commit as the twins, and every other assertion stays green. Cases:

   Stock requests accepted:
   - `{ preset }` for every preset in `stockContracts` (170).
   - `{ preset, input }` for every declared fixture and binding example of every preset (928 more, 1,098 in all at `e229eb370`).
   - `{ preset: "decision-fork", schemaVersion: 1, accent: "#12abEF", background: "#000000" }`.

   Stock requests rejected (the envelope and contract rules both twins enforce):
   - Unknown preset `{ preset: "no-such-preset" }`.
   - Unknown envelope field `{ preset: "decision-fork", unknownField: true }`.
   - `schemaVersion: 2`.
   - Accent `"#fff"`. Background `"url(https://example.com)"`.
   - `input: null`, `input: "text"` and `input: {}` (the envelope accepts them, the contract rejects them).
   - `{ ...DECISION_FORK_DENSE_INPUT, extra: true }` (strict contract input).
   - `{ ...DECISION_FORK_DENSE_INPUT, selectedBranchId: "missing" }` (a contract refinement).
   - `{ preset: "network-graph", input: DECISION_FORK_DENSE_INPUT }` (another preset's input).

   Storyboards accepted (`storyboardSchema`, Classic):
   - All 45 shipped files under `storyboards/` (top level, `explainers/`, `vocabulary/`), which hold 3 stock shots and 23 continuity shots.
   - A minimal plan from the existing storyboard fixture with a stock shot that sets `title`, `kicker` and an explicit input.

   Storyboards rejected, with the issue paths held:
   - Stock shot with an invalid input field: issue at `shots.<i>.props.input.<field path>`.
   - Stock shot with an unknown preset, an extra props key, accent `"#fff"`, or `schemaVersion: 2`.
   - Continuity shot whose stock beat request has an invalid input field: issue at `shots.<i>.props.beats.<j>.content.request.input.<field path>`.
   - Continuity shot whose composite diagram request has an invalid input field (built from a shipped composite beat): issue under `...content.diagrams.<k>.request.input`.
   - Continuity shot with duplicate beat ids ("Beat IDs must be unique") and one that authors `accent` (the theme message), so the plan rules still run on the one continuity schema.
   - A title shot whose `name` exceeds 48 characters, so the shared shot list is still in the one union.

   The 23 continuity shot `props` are also held as an accept set for `continuitySchema` on its own, with the beat-level rejections above at props level.

2. **Standalone stock request reports one issue per field** (red until design 4). In `stockRequestSchema.test.ts`: a `decision-fork` request whose input has two independent bad fields yields at least two issues, each at a path that starts with `input` and is longer than `["input"]`. Today it yields one issue at `["input"]`.

3. **Rewording leaves guidance and fixes unchanged** (red until design 3). `src/videoThemeEditor/__tests__/capabilityGuidanceIgnoresWording.integration.test.ts`. For each case, build the draft, take the real issues from `DraftThemeResolution`, compute the guidance (`headline`, `howToFix`, plus `why` for the unmeasured-font case, whose `why` is fixed copy) and the fix ids and titles. Then replace every issue's message with neutral text ("Reworded resolver message 1", ...) keeping `path` and `reason`, recompute, and assert equality. Each case also pins today's kind, so the classifier cannot drift from today's behaviour:

   | Case | Draft | Kind pinned |
   | --- | --- | --- |
   | Stage-only font on a graphic role | `atomic.fontFamily.arial` set to `figtree` on `avandar` (as the existing proposed-fix test does) | unmeasured font, font fixes only |
   | Unsupported curated weight | `atomic.fontWeight.unsupported = 900` referenced by `text.graphic.label` on the Studio test library (as `fontPickerAndMessages` does) | weight, weight fixes first |
   | Weight reaches a non-weight literal | `text.graphic.label.weight` referencing a literal that is not a weight, such as a font stack | weight |
   | Dangling weight reference | `text.graphic.label.weight = "$atomic.fontWeight.missing"` | weight |
   | Weight reference loop | `atomic.fontWeight.loopA` and `loopB` referencing each other, `text.graphic.label.weight = "$atomic.fontWeight.loopA"` | weight |

   The implementation plan confirms that each of the last three drafts produces the named message at a weight-field path before it writes the assertions. A sixth case pins the accepted addition when a draft can produce a schema issue at a role weight field through `ThemeDrafts.setTokenInDraft` (for example a boolean weight): that issue gets the weight kind and verified weight fixes. If no such draft reaches a weight path, the case is dropped and the plan says so.

4. **Every built-in example is re-checked after an edit** (red until design 2). `src/videoThemeEditor/__tests__/catalogReportRechecksEveryExample.integration.test.tsx`, using the JSDOM and module-stub harness of `src/gallery/MotionGallery/__tests__/catalogProgressIsolation.integration.test.tsx`. Only `createCatalogWorkerRunner` is stubbed: its `start` records the fixture ids it is given and returns a complete snapshot. Fixtures, drafts and theme resolution are real. Tests:
   - `an item override edit re-checks every built-in example`: render the hook for a built-in theme, let the first pass complete, then add an item-scope override for one stock preset. After the debounce, `start` is called again with the same fixture ids as the first pass (647 today, covering all 170 presets). Today Node has no `Worker`, so the incremental branch merges a one-preset result and `start` is not called: red.
   - `a theme-scope edit re-checks every built-in example`: the same with a theme-scope edit. Green before and after, kept as the regression guard.

### End-to-end assertion

Add `expectCatalogSummaryCoversEveryExample(page)` to `tests/e2e/design-tokens/design-tokens.helpers.ts`. It computes the expected total with `makeCatalogFitFixturesFromContracts({ ..., excludeLegacyScriptStressFixtures: true }).length` (fixtures are lazy, so counting is cheap; 647 today) and waits for the Atlas catalog summary to read `All <N> built-in animation examples fit` or `Built-in animation examples: <k> of <N> fit`. Call it in `design-tokens.editing.spec.ts`:

- `an item override changes only that item, and its reset clears it`, after the item override is set and before the reset (the case the deleted path used to handle).
- `changing the accent in Look and feel updates a motion thumbnail and the modal player`, after the theme-scope edit.

If a full catalog pass does not fit the 45 second budget in one of these tests, keep the assertion in the item-override test only and record the measured time.

### Rewritten tests

`themedCaptionGeometry.integration.test.ts` (design 5), `getTextStyleFromTypeStyle.themes.test.ts` (one assertion removed), `themedStageLayout.integration.test.ts` (ink test removed), `every-token-has-a-reader.integration.test.tsx` (design 6), `buildStockContracts.fixtures.ts`, and the W18 call sites listed in design 7.

### Deleted tests

`src/textMetrics/__tests__/textLayoutFittingAndEnvelopes.integration.test.ts` (10 tests), `src/videoThemeEditor/__tests__/incrementalCatalogSnapshot.integration.test.ts` (1 test), the ink-centered baseline test, and the read-back test's resolved and document assertions.

## Verification

| Check | Command or method | Pass condition |
| --- | --- | --- |
| Focused tests per change | `node --import tsx --import ./scripts/yaml/registerYaml.ts --test <file>` from `apps/ava-video-producer` (the loaders `scripts/testing/runProducerTests.ts` runs under). A file that imports the generated gallery palette needs one `pnpm test` run first (M10-D7) | Red before each implementation step that has a red test, green after |
| Producer type check | `pnpm type-check:video-producer` from the repository root | Exit 0. The root `pnpm type-check` runs out of memory on this host (D20) and is not needed: M4 changes only producer files |
| Strict lint | `pnpm lint` from the repository root (oxlint with unused-disable directives as errors, stylelint), plus the formatter check on changed files | Exit 0 |
| Full producer suite | `pnpm --filter @avandar/ava-video-producer test`, alone in the worktree (about 15 to 18 minutes) | Every test passes. If a spawned script needs more than 10 seconds to start, time `node --import tsx -e "1"` and clear `/tmp/tsx-501` when slow |
| Design-token end-to-end specs | A showcase server built from this worktree on port 4183 (the motion config's base URL; never 4273), then one spec at a time, headless, 45 second timeout: `pnpm exec playwright test -c playwright.motion.config.ts tests/e2e/design-tokens/<file> -g "<test name>"` | `design-tokens.editing.spec.ts`: the accent test, the item-override test, the download acknowledgement test and the captions payload test. `design-tokens.fit.spec.ts`: the overflowing measured face test, the JetBrains Mono modal test, the Avandar graphic font test and the stored stage-only font capability test (the one the reason code serves). All pass except the JetBrains Mono modal test, which fails only on the stale `data-catalog-fit-report` lines (W16); report it as known |
| Motion content end-to-end spec | `tests/e2e/motion-content.spec.ts` the same way, because its helpers parse copied requests with `stockRequestSchema` | Passes |
| Conversion gate | The full gate over all 170 presets on the final head, against a scratch copy of the recorded baselines (the controller runs it) | `"failures":0` for every preset |
| Line change | `git diff --shortstat e229eb370..HEAD`, split into code, tests and docs | Code and tests together are a net deletion |

The font gates are not rerun: no font asset, metric record, manifest or generator changes. `videoFontRegistry.json` is not listed in `src/textMetrics/data/manifest.json`, and removing its `admitted` keys changes no theme hash (the role bindings read only `source`) and no plan fingerprint (it hashes font files). The showcase build lists the file as a watched input, so the first build after the change rebuilds once.

### Acceptance mapping

| Roadmap acceptance criterion | Proof |
| --- | --- |
| Storyboards and stock requests are accepted and rejected exactly as before | New test 1, written and green before the twins go, still green after; the full suite |
| Classic rows of the conversion gate unchanged | The full gate on the final head, zero failures. Nothing in M4 changes drawing: every deleted path is unreachable or returns the value already used (cap-centered baseline, undefined caption overrides) |
| The Motion Atlas catalog summary covers every built-in example after a theme edit | New test 4 and the end-to-end assertion in the two editing specs |
| Rewording a capability error message does not change guidance or fixes | New test 3, including the three resolver cases |
| Type checks, lint and the full suite pass; line change reported | The verification table |

## Staged order

No deletion needs a staged order across items: each item compiles and passes on its own. Within items, these orders hold:

1. Test 1 lands, green, before any schema change. The twin removal (design 4) is one commit that also updates the generated bundle's export list and pick type, `MotionRequests.ts`, `ShowcaseFilms.ts`, the bundle fixture stub and test 1's twin assertions. Test 2 goes red first and turns green in that commit.
2. Test 3 lands red, then the reason code and classifier turn it green.
3. Test 4 lands red, then the incremental path is deleted. The end-to-end assertion follows.
4. The pure deletions (designs 1, 5, 6 and 7) follow in any order, one commit each, the suite green after each.

Designs 4 and 5 both edit `src/storyboard/schema/schema.ts`. Sequential commits keep that trivial.

## Decisions

| ID | Decision | Alternatives | Chosen, and why |
| --- | --- | --- | --- |
| M4-D1 | Catalog single-item re-check | Delete / re-wire into the worker | Delete (settled at kickoff). |
| M4-D2 | Where `selectChangedStockContracts` lives | Keep it in `catalogIncrementalHelpers.ts` / its own module | Own module. The old file name would describe a path that no longer exists, and the rule is one module per name. |
| M4-D3 | `requestIdleCallback` branch and main-thread runner fallback | Delete with the re-check / keep | Keep. The fallback also serves fixtures with no worker descriptor, and neither is in the roadmap's scope. |
| M4-D4 | Shape of the reason code | Required field / optional field, one code per creating site / finer codes per curated failure | Optional, one code per site. Only two sites create capability issues, and one code per site reproduces today's mapping exactly. Finer codes would change which guidance some curated failures get. |
| M4-D5 | Broken weight values that match `/weight/i` by accident | Reason only, those fall to generic copy and lose their weight fixes / reason plus a rule on the issue path | Path rule (coordinator, Q1). One-click fixes are out of scope and the reason-only option removes working ones. The path is a machine-readable identifier. The one addition (weight fixes for a schema issue on a weight field) only offers fixes that pass verification. |
| M4-D6 | `TokenRows.describeRowIssue`, which matches "does not point at a token" and "Reference cycle:" to pick the token-row sentence | Leave / add `missing-reference` and `reference-cycle` reasons at the tier resolver and switch on them | Leave. It is `develop` code that predates PR 338, it classifies reference problems rather than capability issues, and changing it means editing the tier resolver that M11 also edits. New test 3 covers the capability guidance and fixes, which this rule does not affect. Rewording either reference message still changes the token-row sentence; recorded as a follow-up candidate. Open to the coordinator at signoff if "guidance" must include that sentence (about 8 more lines in two files). |
| M4-D7 | Error format of a standalone stock request | Keep the joined message / one issue per field (default) | One issue per field. Searched consumers: Remotion stock compositions and the showcase film loader parse but never read the message, the CLI and showcase scripts already use the per-field body, the editor calls `parseStockInput`, no test asserts the joined text. One doc sentence changes. |
| M4-D8 | Which body survives | Path-preserving body / the `parseStockInput` body | Path-preserving, under the name `stockRequestSchema`. It is what storyboards, the CLI and showcase films run today. |
| M4-D9 | `makeStockShotSchemaFromRequestSchema` once it has no parameter | Keep the function / a constant in `stockShotSchema.ts` | Constant, file renamed to match. A builder named "FromRequestSchema" with no request schema argument would mislead. |
| M4-D10 | Name of the one shot schema | `shotSchema` / `shotStructureSchema` | `shotSchema`. Its types are what the rest of the code infers from; `storyboardStructureSchema` keeps its `develop` name. |
| M4-D11 | `CaptionOverlay`'s `borderWidth` prop | Keep / remove with the overrides | Remove. PR 338 added it only so `_FilmCaptions` could pass the override; it is undocumented and has no caller once the override goes. |
| M4-D12 | Picker's `admittedFontIds` option | Remove / keep | Keep. Only a test sets it, but it is not the flag or the id list the roadmap names. Listed as a follow-up candidate. |
| M4-D13 | Baseline API after the modes go | Keep `getBaselineOffset({ run })` / inline `capHeight / 2` at the caller | Keep the function without `mode`. One caller changes by one argument and the cap-centered test stays meaningful. |
| M4-D14 | The read-back test's liveness asserts | Delete the whole test / keep the two atomic ones | Keep the two atomic asserts. The audit skips `atomic.` paths, so they are the only check that the Studio font family and weight tokens reach a renderer, and a role that stopped referencing them would turn them red. |
| M4-D15 | W18 and W19 | Include / leave | W18 included (coordinator, Q2: M7 does not run alongside M4): a pure deletion with no reader. W19 left and kept on the deferred list: removing its asset list saves two lines and needs a rename, so it is not a pure deletion. |
| M4-D16 | Catalog coverage proof and W16 | Assert coverage in the JetBrains Mono modal spec and fix W16 / assert in the editing specs and leave W16 | Editing specs. They perform the theme-scope and item-scope edits the criterion names, and M4 does not touch the stale assertion, so W16 stays known and out of M4. |
| M4-D17 | Classic parity run | Run / not run | Not run. It is not an M4 acceptance item and nothing drawn changes; the conversion gate covers Classic stock rows. If implementation finds a drawing change, it stops and asks. |

## Out of scope

The stage counter range search, the italic field on text roles, the font guard in lint and a test, the editor's one-click fixes (kept; M4 only changes how they are selected), `TokenRows.describeRowIssue` (M4-D6), the picker's `admittedFontIds` option (M4-D12), the catalog runner's idle-callback and fallback branches (M4-D3), W19, and the stale assertion of the JetBrains Mono modal spec (W16).

## Risks and known unknowns

- **Catalog pass time in the end-to-end tests.** A full pass of 647 examples runs in a worker; the review estimated about 12 seconds under a Studio theme. If it pushes an editing test past 45 seconds, the assertion stays in one test only (see the end-to-end section).
- **Resolver drafts for test 3.** The three resolver cases depend on drafts that produce exactly those messages at weight paths. The plan confirms each draft before writing assertions; the classifier itself does not depend on it.
- **Error shape for standalone stock requests.** Anyone who copied the joined message into private tooling would see per-field issues instead. Nothing in the repository does.
- **M11 overlap.** M4 adds a type field in `videoTheme.types.ts`, two lines in the resolver's rule check and one identifier in `makeValueSchemaFromDefinition.ts`. It does not touch `VideoThemeSchemas.ts`, the tier resolver or the theme writer.

## Size estimate

From reading, not from making the change.

| Area | Code | Tests | Notes |
| --- | --- | --- | --- |
| 1. Ladder and envelope | -216 | -287 | Two modules, type, limits; one test file |
| 2. Catalog re-check | -155 | about +70 | Hook and helpers shrink, test file deleted; new hook test and end-to-end helper |
| 3. Reason code | about +20 | about +150 | Type, two sites, classifier; rewording test |
| 4. Schema twins | -86 | about +190 | Twins, parameter, re-parse block; accept and reject test, per-field test |
| 5. Caption overrides | about -90 | about -25 | 19 files plus the `borderWidth` prop |
| 6. Residues | about -25 | about -48 | Id list, baseline modes, read-back test |
| 7. W18 | about -8 | about -20 | Field, option, parameter; call sites |
| **Total** | **about -560** | **about +30** | **Code and tests together about -530** |

Docs: this spec, the plan and the walkthrough are added; the two inventory edits are a few lines. The measured change is reported at the end of the milestone.

## Files expected to change

- **Deleted:** `src/textMetrics/getFittedTextLayoutFromText.ts`, `src/textMetrics/getTextEnvelopeFromStyles.ts`, `src/textMetrics/__tests__/textLayoutFittingAndEnvelopes.integration.test.ts`, `src/videoThemeEditor/catalogFitReport/catalogIncrementalHelpers.ts`, `src/videoThemeEditor/__tests__/incrementalCatalogSnapshot.integration.test.ts`.
- **Renamed:** `src/storyboard/schema/shotSchema/makeStockShotSchemaFromRequestSchema.ts` to `stockShotSchema.ts`.
- **Added:** `src/videoThemeEditor/catalogFitReport/selectChangedStockContracts.ts`, the three new test files (tests 1, 3, 4).
- **Edited, source:** `textMetrics.types.ts`, `textMetrics.constants.ts`, `useCatalogFitReport.ts`, `useCatalogProposedFitFixes.ts`, `videoTheme.types.ts`, `makeResolvedVideoThemeFromLibrary.ts`, `capabilityIssueGuidance.ts`, `stockRequestSchema.ts`, `continuitySchema.ts`, `shotSchema.ts`, `storyboardStructureSchema.ts`, `schema.ts`, `validateStageShotGeometry.ts`, the caption files of design 5, `CaptionOverlay.tsx`, `scenes.types.ts`, `VideoFonts.ts`, `videoFontRegistry.json`, `makeValueSchemaFromDefinition.ts`, `getFontPickerOptionsFromRegistry.ts`, `TextLayout.ts`, `GraphEdgeText.tsx`, `stockTextLayout.types.ts`, `textFit.types.ts`, `createTextFitCollector.ts`, `getRenderedTextFitReport.tsx`.
- **Edited, scripts:** `scripts/stock/buildStockContracts/buildStockContracts.ts`, `scripts/MotionRequests/MotionRequests.ts`, `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts`, `scripts/video/validate.ts`.
- **Edited, tests:** `stockRequestSchema.test.ts`, `themedCaptionGeometry.integration.test.ts`, `themedStageLayout.integration.test.ts`, `getTextStyleFromTypeStyle.themes.test.ts`, `every-token-has-a-reader.integration.test.tsx`, `buildStockContracts.fixtures.ts`, `tests/helpers/SvgPaintAssertions/SvgTextWidth/SvgTextStyleHelpers.ts`, `tests/e2e/design-tokens/design-tokens.helpers.ts`, `tests/e2e/design-tokens/design-tokens.editing.spec.ts`, and the W18 call sites.
- **Edited, docs:** `docs/stock-motion-library.md`, `docs/video-theme.md`.

No file outside `apps/ava-video-producer` changes except this spec and the milestone's plan and walkthrough under the repository's `docs/`.

## Checks run while writing this spec

- Searched every in-scope symbol across `src`, `scripts`, `tests` and docs at `e229eb370` for production callers and consumers (results in the live-state table).
- A read-only probe, run with Node 24 from the app directory, parsed every preset default, declared fixture and binding example with both stock request schemas (1,098 requests, all accepted by both, no disagreement) and every shipped storyboard with `storyboardSchema` (45 accepted, 3 stock shots, 23 continuity shots, continuity twins agree on all).
- A second probe counted the background catalog's examples: 647 for `classic`, `avandar`, `figtree-studio` and `inter-studio`, covering all 170 presets.
- Compared caption and baseline code with the `develop` merge base to separate what PR 338 added from what `develop` already had (`CaptionOverlay`'s `borderWidth` prop and `captionOptions` are PR additions; `describeRowIssue`'s wording match and `CaptionLayout`'s `borderWidth` option predate it).
- No build, test suite or end-to-end spec was run.
