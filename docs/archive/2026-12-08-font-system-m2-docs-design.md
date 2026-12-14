# Font System M2: Docs Match the Shipped Text Fit Model (Design)

- **Roadmap:** `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, milestone M2.
- **Source:** review finding 5 of the 2026-12-07 architectural review of PR 338 (numbered 9 in the scenes, storyboard and tokens component report).
- **Branch:** `feat/fs-m2-docs`, cut from `1284906ff` on `feat/video-producer-font-system`.
- **Kickoff decisions applied:** M2 row of the first table (delete the font implementation plan, move the font spec to `docs/superpowers/archive` marked historical, decision C6). The M2 design questions and the options chosen are recorded in [Decisions](#decisions).
- **Scope:** documentation only. No source, script, test or configuration file changes.

Paths are relative to `apps/ava-video-producer` unless they start with `docs/superpowers`, `docs/roadmaps` or name the repository root.

## Intent

`AGENTS.md` tells an agent to read `docs/shared-scene-library.md`, `docs/stock-motion-library.md`, `docs/video-theme.md`, `docs/scene-api.md` and `docs/video-pipeline.md` before working. Parts of the first three were written for the declared-slot model that preceded the paint-measured model, and were not rewritten when the declared model was deleted. They tell a reader to write slot producers, to expect neighbour clearance errors and to trust coverage counts from the deleted model. The last two were not updated for themed text fit at all. `docs/font-system/implementation-plan.md` reads as an open task list and `docs/font-system/spec.md` as an open proposal.

After M2, each of those documents describes the model that shipped, as documented in `docs/font-system/paint-measured-conversion.md`, and states nothing a search of the code cannot confirm.

## Live state at the start revision

Verified by reading the code and docs at `1284906ff`. Nothing was built or run to write this spec. Identifier checks used `rg -l -F -w -- '<identifier>' src scripts tests` from `apps/ava-video-producer`.

| Fact | Where |
| --- | --- |
| Stock text fit is paint-measured: preflight renders the graphic to static markup and every text primitive reports the run it painted. There is no declared slot producer. | `docs/font-system/paint-measured-conversion.md`, `src/stock/textFit/` |
| The `fit` hint is `TextFitHint`: `item`, `slotId`, `fieldPath`, `width`, `bounds`, `container`, `envelopeTexts`, `classicReference`, `classicValidation`, `unsupportedGeometry`, `unsupportedGeometryField`, `skip`. | `src/stock/textFit/textFit.types.ts` |
| `measureSlotForPaint`, `MeasuredSvgText`, `getRenderedTextFitReport` (with `frameCoverage`) and `getLiteralDataTextSlot` exist and are used in production. | `src/stock/textFit/measureSlotForPaint.ts`, `src/stock/graphics-common/MeasuredSvgText.tsx`, `src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`, `src/stock/primitives/LiteralDataText/getLiteralDataTextSlot.ts` |
| No production code produces `legacy-neighbor`. It survives as a member of the `unsupportedGeometry` union, a label-map entry and two test fixtures. | `src/stock/contracts/stockTextLayout/stockTextLayout.types.ts:58`, `getFieldFromUnsupportedGeometry.ts:12`, `src/stock/__tests__/geospatialSlots.wrapped.integration.test.ts`, `singleLineGeometrySource.integration.test.ts` |
| Text inside a rough `sketch.box` or `sketch.shape` still reports `unsupported-geometry` under a curated theme (`rough-box`, `rough-pill`, `rough-shape`). Classic layouts return before that check. | About 30 drawing sites, for example `src/stock/graphics-code/ScanLines/ScanRow.tsx`. `src/stock/contracts/stockTextLayout/getStockTextLayoutFromSlot.ts` (`_getGenericPreflightIssues`, classic branch) |
| The kernel radius envelope covers finite positive ranges in `[1e-6, 1e21)` and reports `unsupported-numeric-domain` outside it. | `src/stock/presets/KernelDensitySpread/getKernelRadiusTextEnvelope/getKernelRadiusTextEnvelope.ts:40-47` |
| `envelopeTexts` accepts at most 64 strings. | `src/stock/contracts/stockTextLayout/getSingleLineTextEnvelope.ts:24` |
| The "Declared text slots" ids `header.directedTraversal`, `header.unifyTheInputs`, `footer.particleCount`, `header.packetStream` and the other `header.*`, `footer.*` and `caption.*` ids in `docs/shared-scene-library.md` have no match in `src`, `scripts` or `tests`. `registered producers` has no match either. | Identifier search |
| `StockLabel` (`src/stock/primitives/StockLabel.tsx`) is defined but imported nowhere, so M4 may delete it. The new reference therefore omits it from the primitive list, although `paint-measured-conversion.md` still names it. `getEyebrowTextSlot` and `getCaptionTextSlot` are referenced only inside their own module, so M4 may delete them too. `getPillTextSlot`, `getCircleNodeLabelPositions` and `getRadialNodes` are used by drawing code. | `src/stock/graphics-common/getSharedGraphicTextSlots.ts` |
| Scene text under Classic is fitted by `ClassicTextMetrics` (character-width estimate). Under a curated theme, `getGenericStageStyleFromRole` returns a measured style and layout uses `getTextLayoutFromText` with the committed font metrics. Both paths throw `Text cannot fit legibly; shorten the copy or split it across scenes`. | `src/scenes/layout/TextLayout.ts`, `getGenericStageStyleFromRole.ts`, `fitGenericTextLines.ts`, `src/textMetrics/compatibility/ClassicTextMetrics/classicStageTextHelpers.ts` |
| `video validate` first runs `getStoryboardTextFitReport` with `frameCoverage: "all"` under the `--theme` snapshot (default `classic`), then parses the schema in that theme, then checks assets and media. A failure throws `TextFitPreflightError`, whose message lists `item: field (slotId, tokenPath): message` per issue. Stage scene fit errors become `stage-fit` issues with their field path. `preview` and `render` run the same `validate` first. `plan` runs it under `classic` and refuses `--theme`. | `scripts/video/validate.ts`, `scripts/video/runVideoCommand.ts:96-117`, `scripts/video/parseArgs.ts`, `src/showcase/textFit/TextFitPreflightError.ts`, `src/showcase/textFit/stageSceneCheckHelpers.ts` |
| AVA-793 (Backlog) records that exactly two stock defaults, `pooled-donor-allocation` and `compute-capacity-consolidation`, fail both Studio themes, that 17 built-in examples fail Figtree Studio and that Inter Studio adds two more. `docs/video-theme.md:104-106` says 26 and 27. | Linear AVA-793. `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts` (`KNOWN_SVG_OVERLAP_PRESETS`) |
| The Motion Atlas background catalog report covers stock defaults and declared fixtures only. It does not cover storyboards, fixed films or helpers, which the current counts include. | `src/videoThemeEditor/catalogFitReport/catalogFitReport.types.ts`, `src/gallery/MotionGallery/MotionWorkspace/MotionWorkspace.tsx`, `CatalogErrorsToolbar.tsx` ("View all errors") |
| No Markdown file links to `docs/font-system/spec.md` or `docs/font-system/implementation-plan.md` except the plan's own link to the spec. `docs/pipeline-validation.md:11` and `README.md:105` link `docs/implementation-plan.md`, the app's separate video-agent foundation plan, which stays. | `rg -n "\]\([^)]*font-system/(spec\|implementation-plan)\.md"` over the repository, and reading both lines |
| Historical planning docs (`docs/superpowers/specs`, `docs/superpowers/plans`, the roadmap) name the two font files as backticked paths, not links. | Repository search |
| `docs/superpowers/archive/` holds five designs named `YYYY-MM-DD-<topic>-design.md`, none with a historical header. The font spec was recorded on 2026-11-22 (`b46666f57`) and contains no Markdown links. | Directory listing, `git log --diff-filter=A` |
| The repository has no Markdown formatter or linter. `.oxfmtignore` excludes `*.md` on purpose ("a whole-tree run would rewrite every table in `docs/`"), and `scripts/format-changed-files/ignore-patterns.txt` drops `\.md$` from `pnpm format`. No test reads any of the touched docs. | Repository root `.oxfmtignore`, `scripts/format-changed-files/ignore-patterns.txt` |

## Goals

1. Each listed library or reference document describes the paint-measured model and names only identifiers that resolve in the code.
2. No document an agent is told to read first instructs it to write slot producers, mentions `legacy-neighbor` as a behaviour, or states neighbour clearance as a check.
3. The Studio coverage counts are removed and nothing left contradicts AVA-793.
4. `docs/font-system/implementation-plan.md` is deleted. `docs/font-system/spec.md` is in `docs/superpowers/archive/` with a header that marks it historical. No remaining document links to either as current instructions.

## Non-goals

- Code, script, test or configuration changes.
- The passages M3 rewrites: the per-film font closure, the film font signature, the three identities, the preview acknowledgement of a font signature and `src/showcase/fontDependencies`. This includes the export acknowledgement clause of `docs/video-theme.md:98` (see section 3).
- `docs/font-system/font-assets.md` (changed by M1) and the `README.md` licence section (changed by M10). M2 touches neither file.
- Editing the history in `docs/roadmaps`, `docs/superpowers/specs`, `docs/superpowers/plans` or `docs/code-walkthroughs`. None of them links to the two files, so nothing there needs a link fix.
- Re-aligning untouched table rows. The library docs mix padded and unpadded rows, and the formatter deliberately skips Markdown.
- `docs/scene-api.md:313-318`, which names `tests/scenes.test.ts`, a file that does not exist on this branch or on `develop`. It is pre-existing, not a font fitting statement, and outside M2. It is reported as a follow-up.
- `docs/theme-coverage/README.md`, which the branch changed but which states nothing from the deleted model.

## Design

The approach for the two library documents is a pointer to `paint-measured-conversion.md` plus a short reference of the shared pieces it relies on, keeping only still-true facts that the guide does not already state (decision M2-1). Every kept statement names a file where it can be checked.

### 1. `docs/shared-scene-library.md`

**Stale statements.**

| Line | Statement | Problem |
| --- | --- | --- |
| 203 | "Optional `slotContext` carries producer identity into diagnostics." | "Producer" is the deleted model's word. The identity comes from `slotContext` or the `fit` hint. |
| 206 | The whole "Original interface slots" row: "DotMatrix, StaggerCards, WordReveal and StatusCycle declare every repeated, fixed and conditional text field through pure registered producers. ... A generic target depending on uncertified legacy neighbor ink reports `unsupported-geometry` with field `legacy-neighbor` and related slot identities. ... these nonpainted entries are exposed through `layout.slot` for paint and font-dependency audits." | No registered producers exist. Nothing produces `legacy-neighbor`. Neighbour ink is not checked. The font-dependency audit is M3's subject and goes with the row. |
| 207 | "Pure `getLiteralDataTextSlot({theme,...geometry})` declares `displayPolicy: "literal-data"` for stock preflight and optional drawing context. Producers supply actual width and local bounds; generic validates all paint." | Producer wording. The slot is reported by the primitive when it paints. |
| 249-270 | Shared header geometry: "`getPillTextSlot({theme,text,x,y,width,alignment?,identity?})` derives its generic baseline ...", "`getEyebrowTextSlot(...)` and `getCaptionTextSlot(...)` use shared authored positions ...", "Generic preflight validates dimensions and checks anchored advance/ink and text stroke against this rectangle." | Describes slot builders as the preflight input. Two of the four builders are reached by nothing. |
| 272-276 | "Rough box profiles lack a verified Pill interior/neighbor clearance envelope. Generic Pill slots and adjacent generic NetworkGraph heading slots therefore fail ... Supporting these combinations requires shape-derived clearance before theme admission can claim them." | Frames the refusal as neighbour clearance and theme admission. |
| 278-285 | "Raw `Text` rejects a slot whose source copy ... differs from its actual paint props", "`getCircleNodeLabelPositions` shares node-radius and label-offset geometry between drawing and preflight. The label clearance is 150px ..." | Detail of the slot-checking path; the helper itself stays named in the replacement. |
| 287-292, 302-308, 322-326, 333-337 | Four "Declared text slots" / "Declared slots and shared drawing geometry" / "Complete text inventory" tables for NodeTraversal, RadialNetwork, PlexusField, OrbitalSystem, SourceMerge, DataPipeline, SchemaMapping, PacketStream, EventBus, CodeFocus, TerminalType, ScanLines, BarRace, LineTrace, MetricCounter. | Slot ids such as `header.directedTraversal`, `header.unifyTheInputs`, `footer.particleCount` and `header.packetStream` resolve to nothing. |
| 294-300, 310-320, 328-331 | Classic badge estimate, `getRadialNodes`, "All present strings remain declared across their opacity reveals ... preflight does not infer whole-loop canvas or collision clearance from a sampled frame", "Curated integration fixtures explicitly use lineHeight1.5", "Code lines retain the joined 54 UTF16 limit", "Generic text adjacent to rough code-window or scan geometry fails explicitly until a verified clearance envelope exists". | Declared-model narration. The still-true parts (rough refusal, `getRadialNodes`) are restated in the replacement. |
| 339-379 | `getChartCounterRange`, `getCounterEnvelopeTexts`, `buildChartCounterText`, the witness dynamic programming paragraph, `envelopeTexts` and `classicValidation`. | Mostly true but written as certificate prose for declared slots. The replacement keeps the API facts. |
| 381-404 | Literal IDs, "Map stationary conditional badge slots ...", "The shared geospatial helpers reserve declared text neighbors using anchored measured runs ... Rough neighboring shapes and uncertifiable mixed legacy text fail explicitly ... Their assembled slot role is authoritative for font bindings". | Neighbour reservation is not checked. Font bindings belong to M3. |
| 406-436 | "ChoroplethClassBreaks, KernelDensitySpread and ProportionalSymbolArea also expose checked pure producers. ... In the minimum fixture Figtree fits, while Inter and JetBrains Mono fail ...", the kernel certificate paragraphs. | Producers do not exist. The fixture verdict is an outcome the Atlas reports, and AVA-793 lists it for Inter Studio only. The kernel domain stays in the replacement. |
| 438-453 | "Wrapped slots may declare `availableBounds`, `unsupportedGeometry`, and `unsupportedNeighbors` ... Registration intersects actual neighboring text ink with the canvas and grid boundary. ... Nearby rough grid/reference geometry fails explicitly." | `unsupportedNeighbors` is set by one test and one internal helper. Neighbouring ink is not checked. `coordinate-frame-registration` has no rough-geometry refusal. |

**Replacement.**

- Row 203: replace the last sentence with "A `fit` hint or `slotContext` gives a run the slot and field a failure names." Keep the rest of the row.
- Row 206: delete.
- Row 207: replace the two quoted sentences with "`getLiteralDataTextSlot` builds its `displayPolicy: "literal-data"` slot, which the primitive reports to preflight when it paints." Keep the rest of the row.
- Rows 204, 205 and the contracts table (lines 235-247) stay. Their identifiers resolve and they state nothing from the deleted model (`parseStockInput` already says text fit is checked by the rendered preflight).
- Lines 249-453: replace with the subsection below, placed directly after the contracts table and before the "The [usage reference](stock-motion-library.md) ..." paragraph, which stays. Its wording may be tightened in implementation, but it must not add an identifier the verification below does not cover.

```markdown
### Stock text fit

Stock presets check text where they paint it. [Stock text fit](font-system/paint-measured-conversion.md)
is the authoring guide. This section lists the shared pieces it relies on.

- **Text primitives.** `Text`, `FitText`, `Pill`, `Eyebrow`, `Caption`, `CircleNode`
  and `MeasuredSvgText` report the run they paint when preflight renders the graphic,
  and refuse the same run while drawing. `getRenderedTextFitReport` renders
  sampled frames while a film is edited and every frame when it is validated or exported
  (`frameCoverage`).
- **The `fit` hint.** `TextFitHint` (`src/stock/textFit/textFit.types.ts`) gives a run a
  `slotId` and `fieldPath`, so a failure names the input field. It can also state a
  `bounds` rectangle or a rounded `container` the run must stay inside, `envelopeTexts`
  for animated states, and the Classic admission rule (`classicReference`,
  `classicValidation`).
- **Measured runs for drawing.** `measureSlotForPaint` returns the measured run for a
  caret, an underline or a grid of cells. `MeasuredSvgText` paints through it.
- **Shared geometry.** Drawing and preflight read label positions from the same helpers,
  such as `getPillTextSlot`, `getCircleNodeLabelPositions` and `getRadialNodes`.
- **Animated text.** `envelopeTexts` lists at most 64 strings under one slot. Every string
  is checked and the current one is painted. `getChartCounterRange` bounds a chart
  counter's reveal and travel range, and `getCounterEnvelopeTexts` derives formatter
  witnesses for that range. `classicValidation` keeps Classic's rule:
  `{policy: "target", text}` measures one frozen string against `classicReference`, and
  `{policy: "unbounded"}` adds no Classic width check.
- **Kernel radius domain.** `getKernelRadiusTextEnvelope` covers finite positive radius
  ranges in `[1e-6, 1e21)`. A range outside it, including one that crosses zero, reports
  `unsupported-numeric-domain`.
- **Rough outlines.** Under a curated theme, text drawn inside a rough `sketch.box` or
  `sketch.shape` reports `unsupported-geometry` (for example `rough-box`), because a rough
  outline has no measured interior. Classic does not apply this check.
- **Not checked.** Neighbouring text and shapes. A label that fits its own box can still
  overlap another one, so read the drawing.
```

### 2. `docs/stock-motion-library.md`

**Stale statements.** The three subsections at lines 514-577, added by this branch:

| Line | Statement | Problem |
| --- | --- | --- |
| 514-524 ("Coordinate registration text validation") | "`coordinate-frame-registration` exposes a checked renderer-free text inventory. The themed parser measures all captions, frame names/units, axes, indexed ledger rows ... Nearby rough grid/reference geometry returns structured unsupported-geometry issues instead of a guessed margin." | The parser checks structure only. The preset has no rough-geometry refusal. |
| 526-544 ("Coordinate triage and cluster text validation") | "`coordinate-quality-triage` and `map-cluster-unfold` declare complete Node-only text contracts ... Themed parsing checks every fixed label ... Local generic clearance includes measured neighboring text, shape outlines, circle interiors ... Map stationary badge reservations use bounded endpoint intervals ... These local certificates do not claim global collision freedom." | No Node-only contracts, no themed parsing, no neighbour clearance. |
| 546-577 ("Classification, kernel and area-symbol text validation") | "`choropleth-class-breaks`, `kernel-density-spread` and `proportional-symbol-area` expose checked Node-only text inventories. ... The area minimum fixture is rejected for Inter and JetBrains Mono ... The local text certificates do not validate whole-scene intro travel or claim global collision freedom." | No Node-only inventories. The fixture verdict is an Atlas outcome, not documentation. |

Line 319 ("`LiteralDataText` remains single-line text at the data role size (12px in classic). Its generic profile measures visible markers and explicit source-font underlines through the shared literal slot policy.") is true and stays.

**Replacement.** Replace lines 514-577 with:

```markdown
### Text fit in the coordinate and map presets

`coordinate-frame-registration`, `coordinate-quality-triage`, `map-cluster-unfold`,
`choropleth-class-breaks`, `kernel-density-spread` and `proportional-symbol-area` check
their text where they paint it, like every stock preset (see
[stock text fit](font-system/paint-measured-conversion.md)). Their schemas check structure
only. What is particular to them:

- Raw numbers that Classic never bounded, such as axis ends, keys and counts, stay
  unbounded under Classic.
- Triage coordinate strings keep `LabelSlots` normalization. Map member IDs keep the
  `LiteralDataText` marker and underline policy.
- Animated counts and the kernel radius list the states they can take in `envelopeTexts`.
  The kernel radius covers finite positive ranges in `[1e-6, 1e21)` and reports
  `unsupported-numeric-domain` outside them.
- Under a curated theme, text inside a rough box or shape reports `unsupported-geometry`.
- Neighbouring text and shapes are not checked.
```

Each bullet was checked at the start revision: axis text without `classicReference` in `src/stock/presets/CoordinateFrameRegistration/RegistrationAxes.tsx`; `LabelSlots` in `CoordinateQualityTriage/CoordinateRowSource/CoordinateRowLabels.tsx`; `getLiteralDataTextSlot` and `LiteralDataText` in `MapClusterUnfold/PointId.tsx`; `envelopeTexts` in `CoordinateQualityTriage/TriageOutcomeCount.tsx`, `MapClusterUnfold/LocationCounts/LocationBadgeValue.tsx` and `getKernelRadiusTextEnvelope.ts`; rough refusals in `ChoroplethClassBreaks/MissingClassKey.tsx` and `MapClusterUnfold/PointRoster.tsx`. The implementer re-checks them against the merge head and drops any bullet that no longer holds.

### 3. `docs/video-theme.md`

**Stale statements.**

| Line | Statement | Action |
| --- | --- | --- |
| 92 | "**Mixed-profile neighbors:** A generic text target whose clearance depends on an adjacent legacy-profile text role returns `unsupported-geometry` (`legacy-neighbor`) unless an authored clip boundary (such as a `WordReveal` mask) certifies the paint boundary." | Delete the bullet. Nothing produces `legacy-neighbor`. |
| 100-106 | "Reconciled against the current Atlas (`170` stock presets with `758` declared fixtures, ...)", "`figtree-studio`: `144/170` stock defaults fit and draw cleanly (`26` presets fail due to pre-existing authored shape/text obstacle collisions in strict generic clearance) ...", "`inter-studio`: `143/170` ...", "Because `26` (`figtree-studio`) and `27` (`inter-studio`) stock defaults carry pre-existing authored geometry collisions under strict generic clearance ..." | Remove the counts (decision M2-2). Replace the section body as below. |
| 98 | "... until the player acknowledges matching `requestKey`, `themeHash`, `filmFontSignature`, `fitOk: true`, and `fontsReady: true`." | Left to M3 (decision M2-3). M2 does not edit line 98. |

Lines 89, 91, 93 and 94 stay: Classic isolation, the rough sketch refusal, the kernel numeric domain and the capability failures are all current (`missing-glyph`, `unsupported-sequence` and `line-overlap` are in `src/textMetrics/textMetrics.constants.ts`).

**Replacement for lines 102-106** (the heading at line 100 stays):

```markdown
The Studio themes are not advertised as fitting every preset and fixture. To see the
current outcome for a theme, open the Motion Atlas with `?theme=<id>`. Its background
catalog report checks every stock default and declared fixture under that theme, and
**View all errors** lists each failure.
`src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`
fails when a stock default stops fitting either Studio theme, and when a preset it lists
as a known exception starts fitting. Further curated families are admitted one at a time after
asset, metric and oracle verification. Runtime uploads, arbitrary variable axes and
non-Latin shaping remain future work.
```

This contradicts neither AVA-793 nor M8: it states no count, and M8 removing the known exceptions keeps every sentence true.

**M3 handoff.** At the start revision the only live passage about the font signature, the closure or the three identities is the export acknowledgement clause at line 98. The "three identities" text exists only in `docs/font-system/spec.md:135`, which M2 archives, and in the plan M2 deletes. Once M2 integrates, M3 updates line 98 and must not edit the archived spec. The coordinator relays this to M3.

### 4. `docs/scene-api.md`

**Stale statement.** Lines 52-56: "Keep heading copy short. Font fitting is a conservative character-width estimate, not a browser font-measurement service. Text that cannot fit at a readable size throws with an instruction to shorten it or split it across scenes. Rendering and contact-sheet inspection remain required, particularly for long labels, non-Latin scripts, and dense graphs." The first claim is false under a curated theme.

**Replacement.**

```markdown
Keep heading copy short. Under Classic, font fitting is a conservative character-width
estimate. Under a curated theme, scene text is measured with the curated face's committed
font metrics (`getTextLayoutFromText`), not by a browser. Either way, text that cannot fit
at a readable size throws with an instruction to shorten it or split it across scenes,
and `video validate` reports it with the field it came from before anything renders.
Rendering and contact-sheet inspection remain required, particularly for long labels,
non-Latin scripts, and dense graphs.
```

The other fitting statements in the file (lines 39, 48, 104, 146-148, 161, 168, 295-302) hold for both paths and stay.

### 5. `docs/video-pipeline.md`

**Stale statements.** Line 22, the `validate` row: "Parses the strict schema, resolves every asset under `public/`, probes visual/audio streams and checks media timing". Lines 39-44, "Validation checks:", list media and timing checks only. Neither mentions the themed text fit preflight that runs first.

**Replacement.**

- Line 22 row, Behavior cell: "Checks that every shot's and caption's text fits on every frame under `--theme <id>` (default `classic`), parses the strict schema in that theme, resolves every asset under `public/`, probes visual/audio streams and checks media timing".
- Add as the first item of "Validation checks:": "Every shot's and caption's text fits under the chosen theme on every frame. A failure stops the command before any media is probed and lists the item, field, slot and theme token of each issue. `preview` and `render` run the same checks first and also take `--theme`. `plan` runs them under `classic`."

### 6. Delete the font plan, archive the font spec

- `git rm apps/ava-video-producer/docs/font-system/implementation-plan.md`.
- `git mv apps/ava-video-producer/docs/font-system/spec.md docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md` (decision M2-4). The date is the spec's last revision, matching the archive's `YYYY-MM-DD-<topic>-design.md` names.
- Insert this header between the title and the existing "Status:" line, and leave the body unchanged:

```markdown
> **Historical record, not current instructions.** This is the video producer font system
> design as proposed and last revised on 2026-11-22. It was moved here from
> `apps/ava-video-producer/docs/font-system/spec.md` on 2026-12-08. The shipped system
> differs: stock presets do not declare text slots, and several names below do not exist.
> For current behaviour read
> [stock text fit](../../../apps/ava-video-producer/docs/font-system/paint-measured-conversion.md),
> [font assets](../../../apps/ava-video-producer/docs/font-system/font-assets.md) and
> [video themes](../../../apps/ava-video-producer/docs/video-theme.md).
```

- The move and the header land in one commit. A three-line header on a 224-line file keeps Git's rename detection.
- Links: no live document links to either file, so no link changes are needed. `docs/pipeline-validation.md:11` and `README.md:105` link the app's other plan, `docs/implementation-plan.md`, and are not edited.

## Decisions

Answered by the run coordinator on 2026-12-08: option A for each. For M2-1 the coordinator added two conditions: every fact in the shared reference (section 1's "Stock text fit" block and section 2's preset block) must resolve in code at the start revision `1284906ff`, and the reference must not restate anything M3 removes (the film font signature, the per-film font closure). Each row records the alternatives considered.

| ID | Question | Chosen | Alternatives |
| --- | --- | --- | --- |
| M2-1 | How much still-true stock text material stays in the two library documents | A pointer to `paint-measured-conversion.md` plus a short reference of the shared API and the verified preset-specific facts (sections 1 and 2) | Pointer only, dropping still-true reference such as the envelope limit and kernel domain. Surgical deletion of false sentences only, which leaves about 200 lines of certificate prose to verify claim by claim. |
| M2-2 | Studio coverage counts in `docs/video-theme.md` | Remove the counts and point to the Atlas report and the admission test (section 3) | Regenerate counts from the Atlas catalog report on a port other than 4273. That report covers stock defaults and fixtures only, so the storyboard, fixed film and helper counts would go anyway, and M8 would have to rewrite the rest. |
| M2-3 | The export acknowledgement clause at `docs/video-theme.md:98` | Left to M3, which removes the film font signature it names | Rewrite it now to the current code ("a non-empty film font signature"), which M3 then rewrites again on the same line. |
| M2-4 | Archive file name and header | `docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md` with the blockquote header above | Keep the base name (`spec.md`), which breaks the archive's naming pattern. A front-matter status field, which no archived design uses. |

## Verification

Run from `apps/ava-video-producer` unless stated. `BASE` is the revision the implementation branch started from.

| Check | Command or method | Pass condition |
| --- | --- | --- |
| Identifier search | Collect every backticked token on added lines: `git diff -U0 "$BASE" -- docs/shared-scene-library.md docs/stock-motion-library.md docs/video-theme.md docs/scene-api.md docs/video-pipeline.md \| grep '^+[^+]' \| grep -o '`[^`]*`' \| tr -d '`' \| sort -u`. Classify each: a code identifier (strip any call signature at `(` or `{`) must have a hit from `rg -n -F -w -- '<name>' src scripts tests`; a file path must exist (`test -e`); a preset id must match `rg -F '"<id>"' src/stock`; a theme id must have `themes/<id>.theme.json`; a reason code must appear in `src/textMetrics/textMetrics.constants.ts` or the `unsupportedGeometry` union in `src/stock/contracts/stockTextLayout/stockTextLayout.types.ts`; a CLI flag must appear in `scripts/video/parseArgs.ts`; a literal such as `[1e-6, 1e21)` must match the bound in the named file. Record the table of tokens and hits in the implementation report. | Every token resolves |
| Stale phrases gone | `rg -n -i "registered producer\|slot producer\|pure producer\|legacy-neighbor\|declared text slots\|neighboring text ink\|generic clearance\|themed parser\|text contracts\|text inventor\|144/170\|143/170\|758" docs/shared-scene-library.md docs/stock-motion-library.md docs/video-theme.md docs/scene-api.md docs/video-pipeline.md` | No match |
| M3 boundary | `git diff "$BASE" -- docs/video-theme.md`, then `git diff -U0 "$BASE" -- docs/shared-scene-library.md docs/stock-motion-library.md docs/video-theme.md docs/scene-api.md docs/video-pipeline.md \| grep '^+[^+]' \| grep -i -E "signature\|fontDependencies\|font closure\|font-dependenc\|font binding"` | Line 98 unchanged, and `filmFontSignature` still appears only there. The second command prints nothing: no added line restates what M3 removes. |
| Plan gone, spec archived | `test ! -e docs/font-system/implementation-plan.md && test ! -e docs/font-system/spec.md`. From the repository root: `test -f docs/superpowers/archive/2026-11-22-video-producer-font-system-design.md` and `git diff -M --stat "$BASE"` shows the move as a rename. | All pass, header present |
| No current links to either file | From the repository root: `rg -n "font-system/(spec\|implementation-plan)\.md" --hidden -g '!.git' -g '!node_modules' -g '!docs/superpowers/**' -g '!docs/roadmaps/**' -g '!docs/code-walkthroughs/**' .` | No match |
| Links resolve | For each touched Markdown file, every relative link target exists: `for f in <files>; do grep -o '](\([^)]*\))' "$f" \| sed -E 's/^\]\(//; s/\)$//; s/#.*//' \| grep -v -E '^(https?:\|mailto:\|$)' \| sort -u \| while read -r t; do [ -e "$(dirname "$f")/$t" ] \|\| echo "BROKEN $f -> $t"; done; done` | No output |
| Markdown format | The repository has no Markdown formatter or linter (`*.md` is excluded from `oxfmt` and from `pnpm format`), so do not run Prettier on these files: it would rewrite unrelated tables. Instead: `git diff --check "$BASE"` for whitespace errors, `git diff -M -U0 "$BASE" \| grep '^+' \| grep "$(printf '\342\200\224')"` for em dashes (with `-M` the archived spec contributes only its header), and read each changed table row to confirm its column count matches the header. | No whitespace error, no em dash, consistent tables |
| No code touched | `git diff --name-only "$BASE"` | Only the five docs, the deleted plan, the archived spec and this milestone's planning documents |
| Size | `git diff --shortstat -M "$BASE"` | Reported |

No test suite run is required: no test reads any touched document, and no code changes.

## Expected size

About 270 stale lines removed from the two library documents and about 35 added. About 7 lines removed and 8 added in `docs/video-theme.md`. About 10 lines changed in `docs/scene-api.md` and `docs/video-pipeline.md`. 175 lines deleted with the plan. 224 lines moved with the spec, plus a 9-line header. These are estimates from reading.

## Risks

- **A kept claim stops being true before integration.** M4 and M7 change code that sections 1 and 2 name. Mitigation: the implementer runs the identifier search against the head it merges into, and the roadmap rule that docs travel with code makes M4 and M7 update these sections when they change the named code.
- **Merge overlap with M3 in `docs/video-theme.md`.** M2 edits lines 92 and 100-106 only; M3 edits line 98 and nearby font signature text. The hunks are separated by unchanged lines 93-99, so Git merges them without a conflict unless M3 also edits lines 92-106.
- **Readers lose detail.** The deleted prose recorded certificate reasoning for counters, map badges and geospatial labels. It described the deleted model and remains in Git history and in the archived spec.

## Follow-ups outside M2

- `docs/scene-api.md:313-318` names `tests/scenes.test.ts`, which exists neither here nor on `develop`. Filing this for the coordinator to triage.
