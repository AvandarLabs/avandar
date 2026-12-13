# Font System M5: One Stage Preflight, Built on Each Scene's Own Layout (Design)

- **Roadmap:** `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, milestone M5.
- **Sources:** review finding 3 of the 2026-12-07 review of PR 338, which is component 3 findings 2 (stage text fit walked twice), 3 (stage preflight restates each scene's fit call) and 4 (a tilted-window counter that cannot fit is drawn at its largest size and accepted).
- **Branch:** `feat/fs-m5-stage-preflight`, cut from `718834cc8` on `feat/video-producer-font-system` (the integrated head after M1, M10, M2, M3 and M4).
- **Kickoff decisions applied:** stage text with no width check today stays a known gap, filed in Linear by the run coordinator (settled; the fields are listed in "Known gap"). The revisable default "a counter that cannot fit is refused under curated themes only, Classic is unchanged" is kept (M5-D7).
- **Coordinator decisions applied:** shared layout modules live beside their scenes (M5-D3). Shared functions read their roles from the text token group (M5-D4). The wordmark and graph edge checks call the scene's own measurement and stay glyph-only, and the title card keeps a role-only glyph check (M5-D5). Metric field diagnostics call the metric stack's own per-field fit (M5-D6). The proof test overrides constant objects the scene itself reads, with a mocked shared function only for a constant that cannot be reached that way (M5-D8). The conversion gate is skipped only if a stated diff is empty (M5-D10).

Paths are relative to `apps/ava-video-producer` unless they start with `docs/roadmaps`, `docs/superpowers` or name the repository root.

## Intent

Stage scene text fit is evaluated once per entry point, by the themed text fit report, and every check in it calls the function the scene draws with. The storyboard schema refinement stops walking stage text and keeps only its theme-dependent rules that are not text fit. A tilted-window counter that cannot fit its window under a curated theme is refused at its own field, and the scene draws it at its smallest size instead of its largest. Under Classic, stage markup and verdicts are unchanged. The milestone is a net deletion of code.

## Live state at the start revision

Every item below was re-checked at `718834cc8`; the review's line numbers predate M3 and M4.

### Two walkers over the same checks

- **The schema refinement walk.** `validateStoryboardShot` (`src/storyboard/schema/storyboardSchema/validateStoryboard/validateStoryboardShot.ts:96`) calls `validateStageShotGeometry` (144 lines) for every shot whenever a theme is passed. It dispatches over nine scene kinds (`_dispatchThemedShot`, lines 48-89) into `StageSceneGeometryValidation` (363 lines) and `StageMediaGeometryValidation` (112 lines), and turns the first throw into one string issue `"<shot id>: <message>"`.
- **The report walk.** `getStoryboardTextFitReport` (`src/showcase/textFit/getStoryboardTextFitReport.ts`) calls `evaluateStageShotTextFit` per shot, which runs the per-field evaluators `evaluateGraphFamilyShot`, `evaluateMediaShot`, `evaluateTypographyOrMetricShot` (in `stageSceneCheckHelpers.ts`), `_evaluateTitleShot` and `evaluateBarOrWindowShot`. Each wraps one check from the same two validator modules in `runStageGeometryCheck`, which turns a throw into a `FilmTextFitIssue` with `field`, `fieldPath`, `slotId`, `tokenPath` and `reason: "stage-fit"`.
- **Call order.** The only production callers that pass a theme to the storyboard schema run the report first and throw on any issue, then parse: `scripts/video/validate.ts:35-49` (`assertTextFitReport(getStoryboardTextFitReport(...))`, then `makeStoryboardSchemaFromOptions({ themeSource }).parse(plan)`), and `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts:264-270` (the same order through `getFilmTextFitReport`). No other non-test caller of `makeStoryboardSchemaFromOptions`, `parseStoryboard` or `safeParseStoryboard` passes a theme (searched `src`, `scripts`, `showcase`, `tests`). So in production the refinement's stage walk can only repeat a verdict the report already gave. It also resolves the shot theme by its own route (`validateStoryboard.ts:37-92` against `getStoryboardTextFitReport.ts:47-109`).

### Thirteen restated fit calls

Each row is a check that restates the arguments of a scene's own layout call as literals or as its own copy of the formula. Nothing ties the copy to the scene. Values agree today.

| # | Fit | Check at `718834cc8` | Scene at `718834cc8` | Restated |
| --- | --- | --- | --- | --- |
| 1 | Scene heading | `StageSceneGeometryValidation.ts:40-62` | `src/scenes/SceneShell/SceneHeader/SceneHeader.tsx:46-56`, `TITLE_MIN_FONT_SIZE = 32` at `:71` | `width * 0.88`, `74`, literal `32`, role `sceneHeading`, fixed tracking |
| 2 | Bar panel columns | `StageSceneGeometryValidation.ts:117-123` | `src/scenes/BarComparisonScene/BarComparisonScene.tsx:22` (`PANEL_GAP = 0.06`), `:105-106` | literal `0.06` and the column formula |
| 3 | Bar hero text | `StageSceneGeometryValidation.ts:125-132` | `src/scenes/BarComparisonScene/BarPanel/BarPanel.tsx:71-74` | the hero string format |
| 4 | Bar hero fit | `StageSceneGeometryValidation.ts:134-153` | `BarPanel.tsx:75-82` | `0.3`, `150`, `40`, role `heroFigure` |
| 5 | Window headline | `StageSceneGeometryValidation.ts:155-174` | `src/scenes/TiltedWindowScene/WindowHeadlines/WindowHeadlines.tsx:92-100` | `0.3`, `0.066`, `32`, role `windowHeadline` (it already shares `HEADLINE_BOX`) |
| 6 | Typography lines | `StageSceneGeometryValidation.ts:283-305` | `src/scenes/TypographyScene/TypographyScene.tsx:15-19`, `:143-156` | `160`, `56`, `48`, `92`, `28`, `18`, the role choice |
| 7 | Metric stack | `StageSceneGeometryValidation.ts:307-328` | `src/scenes/MetricScene/useMetricScene.ts:57-72` | the four-role mapping and its bounds |
| 8 | Metric label diagnostic | `src/showcase/textFit/stageSceneCheckHelpers.ts:69-99` | `src/scenes/layout/fitMetricStack.ts:207-215`, `:255-256` | `width - 162`, `106`, `28`, `28`, `1.22`: the stack's last step |
| 9 | Metric detail diagnostic | `stageSceneCheckHelpers.ts:101-132` | `fitMetricStack.ts:216-226` | `110`, `20`, `20`, `1.3`: the stack's last step |
| 10 | Media title | `StageMediaGeometryValidation.ts:5-22` | `src/scenes/MediaScene/useMediaSceneState.ts:80-89` | `0.57`, `54`, `36`, `28`, role `cardTitle` |
| 11 | Media kicker | `StageMediaGeometryValidation.ts:24-41` | `useMediaSceneState.ts:90-99` | `0.38`, `54`, `24`, `18`, role `cardTitle` |
| 12 | Media callout pill | `StageMediaGeometryValidation.ts:43-74` | `src/scenes/MediaScene/MediaCallout/MediaCallout.tsx:32-66` | a 30-line copy of `_fitCalloutPill` |
| 13 | Media bounds width | `StageMediaGeometryValidation.ts:94` and `src/showcase/textFit/evaluateMediaShot.ts:79` (`width - 48`) | `useMediaSceneState.ts:73-79` | the media bounds inset |

The review counted twelve; rows 8, 9 and 13 were found while confirming it. Graph and flowchart nodes are not restated: the check and `useGraphSceneState.ts:79-82` both call `GraphLayout.graphNodeRect`.

### Four glyph-only checks

These measure and discard the result, so they verify only that the curated face can draw every character. The report names a slot and a field for each, and `stageAttribution.integration.test.ts` pins the graph edge one with an unsupported character.

| Check | Report slot and field | Scene |
| --- | --- | --- |
| `_checkTitleGeometry` (`validateStageShotGeometry.ts:28-46`), `_evaluateTitleShot` (`evaluateStageShotTextFit.ts:26-59`) | `title.name` at `shots.N.props.name`, `title.kicker` at `shots.N.props.kicker` | `src/TitleCard/` styles the roles and measures nothing |
| `_checkGraphEdge` (`StageSceneGeometryValidation.ts:81-94`) | `graph.edge.N` or `flowchart.edge.N` at `shots.N.props.edges.N.label` or `connectors.N.label` | `src/scenes/GraphScene/GraphEdgeView/GraphEdgeView.tsx:50-56` measures the label width the same way, plus 24 |
| `_checkBrandWordmark` (`StageSceneGeometryValidation.ts:197-216`) | `brand-lockup.wordmark` at `shots.N.props.wordmark` | `src/scenes/BrandLockupScene/BrandLockupScene.tsx:82-114` (`_getLockupGeometry`) measures the wordmark the same way |
| `_checkTiltedPair` (`StageSceneGeometryValidation.ts:176-195`) | `tilted-window.pair.M` at `shots.N.props.pair.M.counter` | `src/scenes/TiltedWindowScene/RaceStats/RaceCounter.tsx:20-55` fits the counter into its pair box |

### The counter

Under a curated theme, `RaceCounter._getCounterSizing` fits the counter's whole range into `PAIR_BOXES[side].width * width`, between `height * 0.1` and `max(24, floor(height * 0.1 * 0.5))`, and falls back to the unfitted target size when no size fits (`RaceCounter.tsx:36-46`). The check calls `TextLayout.getCounterRangeEnvelope` at the target size and never compares it with the box. `to` is any finite number (`src/storyboard/schema/shotSchema/tiltedWindowSchema.ts`), so a long enough range is drawn over the window at its largest size and accepted. Under Classic the counter is never fitted (`RaceCounter.tsx:33-35`).

### Facts the design depends on

- **Token usage.** Scenes read tokens through `useVideoTokens()`, which can be a usage-recording proxy (`TokenUsage.makeProxyFromTarget`). The token reader audit (`scripts/videoTheme/__tests__/every-token-has-a-reader/every-token-has-a-reader.fixtures.ts`, `_scriptReads`) finds script reads by the literal token path, such as `text.stage.sceneHeading`, in stage source under `src/scenes`, `src/TitleCard` and the other stage paths.
- **Renderer literal audit.** `scripts/videoTheme/__tests__/renderers-draw-no-literals.integration.test.ts` scans every file under `src/scenes/**` (`scripts/videoTheme/themeLiterals/rendererGlobs.json`), so a new module there is held to the same rule as the scene files it is extracted from.
- **Helper catalog.** `src/gallery/HelperGallery/helperCatalog.yaml` lists `windowTilt.ts`, `WindowMotion.ts`, `BrandLockupMotion.ts` and `BarComparisonMotion.ts` as modules whose every export must be catalogued or excluded (`helper-catalog-matches-preview-exports.integration.test.ts`). New exports there would need catalog entries.
- **CLI flag.** `scripts/video/parseArgs.ts` accepts `validate --theme <id>`, and `docs/video-pipeline.md` documents it, but the producer wrapper's schema (`scripts/runProducerCommand/CommandSchemas.mjs:241-243`) lists `--theme` only for `preview` and `render`. `pnpm video validate <plan> --theme <id>` may therefore stop with `Unknown option: --theme.`. Verification below has a fallback. Fixing the wrapper is out of scope.

## Design

### 1. The storyboard refinement keeps only theme-dependent rules that are not text fit

- Delete `validateStageShotGeometry.ts`, `StageSceneGeometryValidation.ts` and `StageMediaGeometryValidation.ts`, and the import and call in `validateStoryboardShot.ts`.
- Keep everything else the refinement does with a theme: the caption band and safe scene height (`getSafeSceneHeight`, `validateStoryboardDimensions`), the 1600 by 840 stage of `avandar` and `continuity` shots (`validateAvandarShot`, `validateContinuityShot`), and transition timing in the theme's motion, which includes the wipe stagger (`StoryboardValidation.checkShotTransition`). The plan and shot theme resolution in `validateStoryboard.ts` stays, because the shot theme still sets the motion used for transition checks.
- Update the docstring of `makeStoryboardSchemaFromOptions` (`storyboardSchema.ts`): the theme bound to the validator drives the caption band, the continuity stage and transition timing; stage and caption text fit are checked by `getStoryboardTextFitReport`.

### 2. The themed text fit report is the one stage preflight

The report keeps its shape: `evaluateStageShotTextFit` and the per-field evaluators keep every slot id, field path, token path, reason and offending text they produce today, and `runStageGeometryCheck` stays. What changes is what each check calls: the shared scene layout function instead of a validator copy.

- `SCENE_SHELL_SCENES` and `getShotHeadingProps` move from `StageSceneGeometryValidation.ts` into `evaluateStageShotTextFit.ts` unchanged. They are a dispatch list (which shot kinds draw the shared heading), not layout arithmetic.
- The report evaluators import scene layout modules directly. `src/showcase/textFit` already imports `src/scenes/layout`, so the import direction is not new.

### 3. Shared layout modules, one beside each scene

Each restated fit becomes one pure function in a `.ts` module beside the scene that draws it (no React, no hooks). The scene and the report both call it. Modules are plain object literals named after the file, following `BarComparisonMotion` and `WindowMotion`. Each is a flat file in the scene's existing folder, because none has a second co-named file yet.

| Fit (rows above) | Shared function | File | Scene caller | Report caller |
| --- | --- | --- | --- | --- |
| 1 | `SceneHeaderLayout.fitTitle({ title, width, text })` and the constant object `SCENE_TITLE_FIT` | `src/scenes/SceneShell/SceneHeader/SceneHeaderLayout.ts` | `SceneHeader.tsx` | `evaluateStageShotTextFit.ts` heading check |
| 2 | `BarComparisonLayout.getPanelColumns({ boundsWidth, panelCount })`, returning `{ gap, panelWidth }`; `PANEL_GAP` moves here | `src/scenes/BarComparisonScene/BarComparisonLayout.ts` | `BarComparisonScene.tsx` (`_getBarPanelLayoutFromScene`) | `evaluateBarOrWindowShot.ts` |
| 3 | `BarComparisonLayout.getHeroText(panel)` | same | `BarPanel.tsx` | same |
| 4 | `BarComparisonLayout.fitHero({ heroText, rect, text })` | same | `BarPanel.tsx` (`_getPanelLayoutFromPanel`) | same |
| 5 | `TiltedWindowLayout.fitHeadline({ lines, width, height, text })`, reading `HEADLINE_BOX` from `windowTilt.ts` | `src/scenes/TiltedWindowScene/TiltedWindowLayout.ts` | `WindowHeadlines.tsx` (`_getHeadlineLayoutFromStage`) | `evaluateBarOrWindowShot.ts` |
| Counter | `TiltedWindowLayout.fitCounter({ counter, side, width, height, text })` and the constant object `RACE_COUNTER_FIT` (section 6) | same | `RaceCounter.tsx` (`_getCounterSizing`) | same |
| 6 | `TypographyLayout.fitLines({ lines, size, fontSize, icon, bounds, text })`, returning `{ fitted, iconSize, isCaption }`; `CAPTION_FONT_SIZE`, `CAPTION_MIN_FONT_SIZE` and `ICON_SIZE` move here | `src/scenes/TypographyScene/TypographyLayout.ts` | `TypographyScene.tsx` (`_getTypographyLayoutFromScene`) | `stageSceneCheckHelpers.ts` |
| 7 | `MetricLayout.fitContent({ props, bounds, text })` | `src/scenes/MetricScene/MetricLayout.ts` | `useMetricScene.ts` (`_makeMetricStateFromScene`) | `stageSceneCheckHelpers.ts` |
| 8, 9 | `MetricLayout.fitCopyField({ field, props, bounds, text })` over the stack's own per-field fit (section 7) | `MetricLayout.ts`, `src/scenes/layout/fitMetricStack.ts`, `src/scenes/layout/TextLayout.ts` | the stack itself, through `_fitMetricCopy` | `stageSceneCheckHelpers.ts` |
| 10, 11, 13 | `MediaLayout.getBounds({ width, height, hasHeading })`, `MediaLayout.fitTitle({ title, width, text })`, `MediaLayout.fitKicker({ kicker, width, text })` | `src/scenes/MediaScene/MediaLayout.ts` | `useMediaSceneState.ts` (`_getMediaGeometryFromScene`) | `evaluateMediaShot.ts` |
| 12 | `MediaLayout.fitCalloutPill({ label, boundsWidth, text })`, returning `{ labelWidth, labelHeight, label }` | same | `MediaCallout.tsx` (`_getMediaCalloutLayoutFromCue`) | same |
| Wordmark | `BrandLockupLayout.getGeometry({ logo, wordmark, cta, width, height, text })`, moved from `_getLockupGeometry` | `src/scenes/BrandLockupScene/BrandLockupLayout.ts` | `BrandLockupScene.tsx` | `evaluateBarOrWindowShot.ts` (section 5) |
| Graph edge | `GraphLayout.getEdgeLabelWidth({ label, fontSizes, text })`, moved from `GraphEdgeView._getEdgeGeometry` | `src/scenes/layout/GraphLayout.ts` | `GraphEdgeView.tsx` | `evaluateGraphFamilyShot.ts` (section 5) |

Graph nodes need no change: both callers already use `GraphLayout.graphNodeRect`. The report's graph node check calls it directly once `StageSceneGeometryValidation.checkGraphNode` is gone.

Names follow the layout vocabulary already in `TextLayout` (`fitTextLines`, `fitCounterRange`, `fitMetricContent`); the code review may adjust a name to the repository's conversion rule, but not the split.

The heading shows the shape every module takes:

```ts
/** The scene title's box and its smallest fitted size. */
export const SCENE_TITLE_FIT = {
  /** Title width, as a fraction of the canvas width. */
  widthFraction: 0.88,
  /** Title box height, in pixels. */
  height: 74,
  /** The smallest fitted scene title, in pixels. */
  minFontSize: 32,
};

function _fitTitle({
  title,
  width,
  text,
}: Readonly<{
  title: string;
  width: number;
  text: ResolvedVideoSemantic["text"];
}>): FittedTextLines {
  const heading = text.stage.sceneHeading;
  return TextLayout.fitTextLines({
    lines: [title],
    width: width * SCENE_TITLE_FIT.widthFraction,
    height: SCENE_TITLE_FIT.height,
    requested: heading.fontSize,
    minimum: SCENE_TITLE_FIT.minFontSize,
    role: heading,
    fixedTrackingPx: (heading.letterSpacing ?? 0) * heading.fontSize,
  });
}

/** Fits the shared scene heading, for the header and its preflight. */
export const SceneHeaderLayout = {
  /** Fits a scene title into the header box. */
  fitTitle: _fitTitle,
};
```

`SceneHeader.tsx` then reads `SceneHeaderLayout.fitTitle({ title, width, text: tokens.text }).fontSize`, and the report's heading check calls `SceneHeaderLayout.fitTitle({ title: headingTitle, width: plan.width, text: theme.semantic.text })`.

### 4. Rules every shared function follows

1. **Same arithmetic, same order.** An extraction moves expressions verbatim. `width * 0.88` may become `width * SCENE_TITLE_FIT.widthFraction` (the same value, the same operation), but no expression is regrouped, simplified or reordered, and default values (`?? 0`, `?? 1`, `?? 160`, `?? 92`) stay where they are. Classic markup must stay byte identical.
2. **Roles come from the text token group.** A shared function takes `text: ResolvedVideoSemantic["text"]` and reads `text.stage.<role>` itself, so which role a field uses is part of the one description. The scene passes `tokens.text`; the report passes `theme.semantic.text`. Two reasons for this exact form: the token path stays spelled out in stage source, which is how the token reader audit finds script reads; and a scene still reads the same set of token paths through the usage proxy as before. A function reads only the roles its scene read for that fit (for example, `TypographyLayout.fitLines` reads `text.stage.sceneBody` or `text.stage.sceneHeading`, never both). The report's `tokenPath` strings stay as attribution labels.
3. **Existing constants move with their function.** `TITLE_MIN_FONT_SIZE`, `PANEL_GAP`, `CAPTION_FONT_SIZE`, `CAPTION_MIN_FONT_SIZE` and `ICON_SIZE` move into the module that now owns the fit. Only the constants the proof test overrides are grouped into exported objects (section 8): `SCENE_TITLE_FIT` (the heading's existing minimum plus its two box literals) and `RACE_COUNTER_FIT` (the counter's three sizing literals). `HEADLINE_BOX` already is one. Other literals stay literal inside the shared function. No constant object exists only so a test can reach it: each is what the shared function, and so the scene, reads on every call.
4. **No new exports in catalogued helper modules.** Nothing is added to `windowTilt.ts`, `WindowMotion.ts`, `BrandLockupMotion.ts` or `BarComparisonMotion.ts`, so the helper catalog needs no entry. The new modules are layout, not motion, and are not catalogued.
5. **The renderer literal audit still passes.** Moved code keeps the shapes that pass it today. A grouped constant must not use a key the audit treats as a style literal (`fontSize`, `fontWeight`, `lineHeight`, `letterSpacing` and the others in `reportScriptLiteralsFromNode.ts`); `SCENE_TITLE_FIT.minFontSize` and `RACE_COUNTER_FIT.heightFraction` are not such keys.
6. **Repository limits.** Functions of 45 lines or fewer, files under the max-lines limit, docstrings on every export, no em dashes.

### 5. Glyph-only checks stay glyph-only, called through the scene's own measurement

No width check is added. The settled decision keeps that a known gap.

- **Brand wordmark.** The report's wordmark check calls `BrandLockupLayout.getGeometry` with the shot's `logo`, `wordmark` and `cta`, `plan.width` and the scene height, and discards the result. It measures the wordmark exactly as the scene does (size `markHeight * 0.72`, `defaultLineHeight: 1`, `classicScale: 1.05`), so an unsupported character still fails at `shots.N.props.wordmark` (slot `brand-lockup.wordmark`). The geometry is never compared with the canvas: that would be a new width refusal.
- **Graph and flowchart edge labels.** The report's edge check calls `GraphLayout.getEdgeLabelWidth` and discards the width. `GraphEdgeView` uses the same function for `labelWidth`. Slots `graph.edge.N` and `flowchart.edge.N` and their fields are unchanged.
- **Title card name and kicker.** `TitleCard` computes no geometry, so there is no layout call to share. The report keeps `_evaluateTitleShot` as a role-only glyph check: it measures `name` in `text.stage.title` and `kicker` in `text.stage.kicker` at each role's own size. The only fact it shares with the drawing is which role draws which field, which the report's `tokenPath` states too. If `TitleCard` ever measures its text, the check moves to that function. Slots `title.name` and `title.kicker` are unchanged.
- **Tilted pair.** The slot `tilted-window.pair.M` becomes the real counter fit (section 6).

### 6. The counter: one shared fit, refused under curated themes, drawn at its minimum

```ts
/** How the race counter sizes itself against the scene height. */
export const RACE_COUNTER_FIT = {
  /** Target counter size, as a fraction of the scene height. */
  heightFraction: 0.1,
  /** The smallest counter size, in pixels. */
  minFontSize: 24,
  /** The smallest counter size, as a fraction of the target size. */
  minSizeFraction: 0.5,
};
```

`TiltedWindowLayout.fitCounter({ counter, side, width, height, text })` returns `{ fontSize: number; isCurated: boolean; fits: boolean }`:

1. `role` is `text.stage.windowHeadline`; `targetSize` is `height * RACE_COUNTER_FIT.heightFraction`.
2. `isCurated` is `Boolean(TextLayout.measureTextRun({ text: "0", fontSize: targetSize, role }))`, as today.
3. Classic: `{ fontSize: targetSize, isCurated: false, fits: true }`. No range is measured, as today.
4. Curated: `minFontSize` is `Math.max(RACE_COUNTER_FIT.minFontSize, Math.floor(targetSize * RACE_COUNTER_FIT.minSizeFraction))`, and `TextLayout.fitCounterRange` runs with the same arguments as today (`from ?? 0`, `to`, `precision ?? 1`, `unit`, `PAIR_BOXES[side].width * width`, `maxFontSize: targetSize`, `minFontSize`, `role`). A fit returns `{ fontSize: fitted.fontSize, isCurated: true, fits: true }`. No fit returns `{ fontSize: minFontSize, isCurated: true, fits: false }`.

`RaceCounter._getCounterSizing` draws at the returned `fontSize` and keeps building `stageStyle` from `tokens.text.stage.windowHeadline` as today. The only drawing change is curated and only for a counter no size fits: it is drawn at its minimum instead of its target. That case is now refused by preflight, so a validated plan never draws it.

The report's pair check calls `fitCounter` with `plan.width` and the scene height for each pair column and throws inside `runStageGeometryCheck` when `fits` is false, with the message `Counter cannot fit legibly in its window; shorten the range, reduce the precision or shorten the unit`. The issue keeps today's attribution: slot `tilted-window.pair.M`, field `shots.N.props.pair.M.counter`, token path `text.stage.windowHeadline`, reason `stage-fit`. Glyph coverage is kept: `fitCounterRange` measures the range through `getCounterRangeEnvelope`, which throws on an unsupported character as today's check did. The check keeps today's scope (every pair column, whatever the layout) and so adds no dispatch rule.

Classic is unchanged (kept default): the Classic branch neither fits nor refuses, matching what develop draws and accepts.

### 7. Metric copy diagnostics call the stack's own per-field fit

When the metric stack does not fit, the report names the field to shorten: the label or the detail if either cannot fit even at the stack's most lenient step, otherwise the value. Today it does that with copies of the stack's last-step fit calls (rows 8 and 9).

- In `fitMetricStack.ts`, `_fitMetricCopy` splits into `_fitMetricLabel` and `_fitMetricDetail`, called in the same order inside the same `try`. A new export, `fitMetricCopyField({ field, label, detail, width, roles, fitLines })`, fits one copy field at the last entry of `METRIC_STEPS` with the stack's own content width (`width - paddingX * 2 - 2`, with `paddingX` moved to a module constant), through the same helper, and throws as `fitTextLines` does.
- `TextLayout` exposes it with `fitLines: _fitTextLines`, as it already does for `fitMetricContent`.
- `MetricLayout.fitContent` and `MetricLayout.fitCopyField` pick the four roles from `text.stage` (`figure`, `caption`, `sceneBody`, `sceneBody`), so the role mapping is stated once.
- The report's `_diagnoseMetricLabel` and `_diagnoseMetricDetail` call `MetricLayout.fitCopyField` inside `runStageGeometryCheck`. Messages, slots (`metric.label`, `metric.detail`, `metric.value`), fields and token paths are unchanged.

### 8. Field identity for the two acceptance behaviours

- **Overlong heading under a Studio theme.** `_evaluateHeadingIssues` (`evaluateStageShotTextFit.ts:61-90`) builds `fieldPath` `["shots", shotIndex, "props", "title"]`; `runStageGeometryCheck` joins it into `field` `shots.N.props.title`, with slot `heading`, token path `text.stage.sceneHeading`, reason `stage-fit` and the message thrown by `fitGenericTextLines` (`Text cannot fit legibly; shorten the copy or split it across scenes`). `shotIndex` is the shot's index in the themed plan, which keeps the authored order. `TextFitPreflightError` prints each issue as `<item>: <field> (<slotId>, <tokenPath>): <message>`, so `video validate` prints `<plan id>: shots.N.props.title (heading, text.stage.sceneHeading): Text cannot fit legibly; ...`. M5 changes only which module the heading check calls, so this line is identical before and after.
- **Counter that cannot fit.** Reported at `shots.N.props.pair.M.counter` (confirmed against `evaluateBarOrWindowShot.ts:83-117`), slot `tilted-window.pair.M`, token path `text.stage.windowHeadline`. Before M5 the same plan is accepted.

## Callers that parse a storyboard with a theme and no report

No replacement is needed. The two production callers already run the report first (see "Call order"). The test callers:

- `src/scenes/layout/__tests__/themedCaptionGeometry.integration.test.ts` parses with a theme to check the caption band and the continuity stage. Those rules stay in the refinement, so these tests are unchanged.
- `src/scenes/layout/__tests__/themedStageValidation.integration.test.ts` has three tests that use `parseStoryboard` with a theme for stage fit: `preflight rejects tilted-window headlines wider than HEADLINE_BOX`, `preflight accepts fitting stock shot headings and rejects overflowing ones`, and `BarComparison preflight rejects tight heroFigure lineHeight on multiline hero copy`. They move to the report, beside the other report attribution tests in `src/showcase/textFit/__tests__/stageAttribution.integration.test.ts`, and assert the field instead of the shot id: `shots.0.props.headlines.0.lines`, `shots.0.props.title` (slot `heading`), and `shots.0.props.panels.0.value`. Their themes become `VideoThemeSnapshot`s built from the same patches (`filmTextFit.themeFixtures.ts` shows how a snapshot is built from a theme document). The file's Classic `storyboardSchema` test and its rendering tests stay, and its header comment stops claiming preflight checks.

`parseStoryboard({ input, theme })` keeps working for the rules the refinement still has; its docstring says stage text fit is the report's job.

## Classic parity

Scenes whose drawing code is touched: every `SceneShell` scene through `SceneHeader` (`graph`, `flowchart`, `metric`, `typography`, `bar-comparison` and `stock` shots), `BarComparisonScene` and `BarPanel`, `TypographyScene`, `MediaScene` (`useMediaSceneState`, `MediaCallout`), `TiltedWindowScene` (`WindowHeadlines`, `RaceCounter`), `BrandLockupScene`, `MetricScene` (`useMetricScene`) and `GraphScene` (`GraphEdgeView`). `TitleCard` and stock drawing are not touched. Stage scenes are drawn only through storyboards (`src/storyboard/StoryFilm/ShotView.tsx`); no stock preset draws them.

Proof, in two layers:

1. **Markup, primary.** Before any edit, a throwaway script kept outside the repository renders every stage shot of every shipped storyboard (`storyboards/**/*.json`, including the vocabulary studies) with `renderToStaticMarkup` through `ShotView`, inside the theme provider the themed stage tests use (`renderThemedElement` in `src/scenes/layout/__tests__/themedStageTestHelpers.ts`), at a fixed set of frames per shot (first, a middle frame and last), under `classic`, `figtree-studio` and `inter-studio`. It writes one file per shot, frame and theme. The same script runs on the final head. Classic output must be byte identical. Studio output must be byte identical too, since no shipped plan has a counter that cannot fit; any difference is investigated, never accepted silently.
2. **Pixels, backup.** `pnpm theme:parity capture --theme classic <ids>` before any edit, `pnpm theme:parity compare --theme classic <ids>` at the end, where `<ids>` is every composition and sample film target (every `CONTINUITY_CATALOG` id), excluding `product-to-qetl`, which cannot be captured at the start revision (W14). Stock presets are not drawn by any touched file and can be skipped. The default rasteriser (gl angle) varies after the whole font set loads: if compare shows a 1 to 4 RGB level antialiasing difference, render the same frames under gl swangle at both revisions and compare byte hashes, as M3 did. Never recapture the reference with this branch's output.

## Test strategy (red/green)

### 1. Proof that a scene layout constant drives its check

A new integration test, `src/__tests__/stage-preflight-follows-scene-layout.integration.test.tsx` (it spans `src/scenes` and `src/showcase`, so it lives in their lowest common `__tests__` directory, beside the other cross-module stage tests). Each case builds a one-shot plan under a curated test theme, runs `getStoryboardTextFitReport`, renders the same scene with the same props through `renderThemedElement`, and compares.

**Part A, a constant changes the verdict.** For three constants the scene itself reads, an input that fits at the shipped value is checked first, then the constant is overridden for the test with `context.mock.property` (available in the suite's Node 24.18 and 24.19, and restored when the test ends):

| Constant | Override | Expected |
| --- | --- | --- |
| `SCENE_TITLE_FIT.minFontSize` (`SceneHeaderLayout.ts`) | raised above the size a long heading fits at, and no higher than the role's requested size (a minimum above the requested size throws a different error) | report gains an issue at `shots.0.props.title` (slot `heading`); the scene render throws |
| `HEADLINE_BOX.width` (`windowTilt.ts`) | narrowed until a fitting headline no longer fits | report gains an issue at `shots.0.props.headlines.0.lines`; the scene render throws |
| `RACE_COUNTER_FIT.minFontSize` (`TiltedWindowLayout.ts`) | raised above the size a long counter range fits at, and below the target size | report gains an issue at `shots.0.props.pair.0.counter`; the scene draws the counter at the new minimum |

No report file is edited between the two halves of a case. If, while planning, one of these constants turns out not to be reachable as a property the scene reads, that one case mocks the shared function instead (`context.mock.method` on the module object, wrapping the original with the changed number), and the plan and walkthrough say so for that constant.

**Part B, agreement at the boundary.** A table with a fitting and a failing input for every shared fit: heading; bar hero; typography display and caption; media title, kicker and callout; window headline; counter; metric value, label and detail; and the two glyph-only checks (wordmark and graph edge, failing on an unsupported character). For each input: the report has an issue at the row's field if and only if the scene render throws, except the counter, where the report has an issue if and only if the scene draws at the minimum size. This would fail if a scene stopped calling its shared function or a check stopped calling the scene's.

### 2. Counter

- **Report:** a `tilted-window` pair shot with `counter: { to: 1e20, precision: 3 }` under a curated theme reports exactly one counter issue, at `shots.0.props.pair.0.counter`, slot `tilted-window.pair.0`. The same plan under Classic reports no counter issue. A fitting counter reports nothing under either.
- **Scene:** under a curated theme, the same counter renders at `font-size` equal to the minimum (`max(24, floor(target * 0.5))`), not at the target size. Under Classic, markup is unchanged (covered by the parity capture and by Part B).
- **CLI path:** `scripts/video/__tests__/themedTextPreflight.integration.test.ts` gains two cases that call `validate()` with the `inter-studio` snapshot (`loadVideoThemeSnapshot`): the counter plan rejects with a `TextFitPreflightError` whose issue field is `shots.0.props.pair.0.counter`; an overlong heading plan rejects with field `shots.0.props.title` and slot `heading`. The counter case is written first and fails before the change, because `validate()` accepts that plan at the start revision.

### 3. Refinement

- `storyboardSchema` and `parseStoryboard` with a curated theme accept a plan whose only fault is an overlong stage heading (stage fit is no longer the refinement's job), and still reject the non-text faults they rejected before: an over-tall caption band, the continuity stage, transition timing. The existing `themedCaptionGeometry` tests and `CLI validate still rejects non-text semantic storyboard violations under a fitting theme` cover the rejections; one new test covers the acceptance.

### 4. Tests that must stay green unchanged

`stageAttribution.integration.test.ts` (graph edge glyph, media callout and metric label attribution), `themedStageLayout.integration.test.ts`, `themedCaptionGeometry.integration.test.ts`, the rendering tests in `themedStageValidation.integration.test.ts`, `filmTextFit.integration.test.ts`, `themedTextPreflight.integration.test.ts`, `studioFontAdmission.integration.test.ts`, `curated-fonts-follow-a-sentinel-theme`, `scene-films-follow-a-sentinel-theme`, `every-token-has-a-reader`, `renderers-draw-no-literals` and `helper-catalog-matches-preview-exports`.

## Verification

| Check | How | Expected |
| --- | --- | --- |
| Themed stage tests | the files in "Test strategy", one at a time | pass |
| Full producer suite | the producer `test` command, alone on the machine | pass |
| Types | `pnpm type-check:video-producer` from the repository root | exit 0 |
| Lint | `pnpm lint` from the repository root (oxlint, stylelint) | no findings in changed files |
| Classic markup | the throwaway markup capture, start revision against final head | byte identical under `classic`; Studio themes identical too |
| Classic pixels | `pnpm theme:parity compare --theme classic <ids>` | zero failures, or a swangle hash proof for any antialiasing-only difference |
| Heading built to fail | a plan with one `typography` shot whose `title` is 70 `W`s, run with `pnpm video validate <plan> --theme inter-studio` at the start revision and at the head | both runs exit non-zero and print `shots.0.props.title (heading, text.stage.sceneHeading)` |
| Counter built to fail | a plan with one `tilted-window` pair shot whose first counter is `{ to: 1e20, precision: 3 }`, run the same way | head exits non-zero and prints `shots.0.props.pair.0.counter (tilted-window.pair.0, text.stage.windowHeadline)`; the start revision accepted it (shown by the red test) |
| Conversion gate needed? | `git diff --name-only 718834cc8 HEAD -- apps/ava-video-producer/src/stock apps/ava-video-producer/src/textMetrics apps/ava-video-producer/src/showcase/textFit/evaluateStockRequestTextFit.ts apps/ava-video-producer/src/showcase/textFit/getStockRequestTextFitReport.ts apps/ava-video-producer/src/showcase/textFit/continuityTextFitHelpers.ts apps/ava-video-producer/src/scenes/StockScene.tsx apps/ava-video-producer/scripts/textFit` | prints nothing, so the gate is not required. If it prints any file, run the gate on all 170 presets on the final head |

**CLI fallback.** If `pnpm video validate` rejects `--theme` (see "CLI flag"), run the two plans with `pnpm video preview <plan> --theme inter-studio`, which runs the same `validate()` before anything else and stops there when preflight fails. Run the counter plan this way only on the head, where it fails before rendering. Record the wrapper discrepancy as a finding for the coordinator; fixing it is not in M5.

**Conversion gate expectation.** Not required. M5 touches stage scenes, the stage layout modules, the storyboard refinement and the stage half of the report; nothing under stock drawing, stock text fit or the stock fit entry point. The report's stock branch in `getStoryboardTextFitReport._evaluateShot` keeps calling `evaluateStockRequestTextFit` unchanged.

### Acceptance mapping

| Roadmap criterion | Shown by |
| --- | --- |
| Classic stage markup is identical before and after | markup capture (primary), theme parity compare (pixels) |
| An overlong heading under a Studio theme is reported at the same field as before | heading plan at start and head; the `validate()` test; Part B heading row |
| A counter that cannot fit fails validation at its own field | counter plan; the counter report, scene and `validate()` tests |
| Changing a scene layout constant changes the verdict of its check without editing the check | Part A of the proof test |

## Docs to update in this milestone

- `apps/ava-video-producer/docs/scene-api.md`: the fitting paragraph under "Shared scene props" (about lines 52-57) says `video validate` reports text that cannot fit with its field. Add that each check calls the scene's own layout function, and name the text that has no width check (the known gap below). In the `TiltedWindowScene` `pair` row, add: under a curated theme the counter is fitted to its window over its whole range, a range that cannot fit at the smallest size is refused at `pair.N.counter`, and Classic is unchanged.
- `apps/ava-video-producer/docs/video-pipeline.md`, the `validate` row (line 22): the schema parsed in the theme checks the caption band, the 1600 by 840 continuity stage and transition timing; text fit comes from the themed text fit report.
- `apps/ava-video-producer/docs/shared-scene-library.md`, the "Shared pieces behind these scenes" paragraph: each stage scene's text fit lives in a layout module beside the scene (`SceneHeaderLayout`, `BarComparisonLayout`, `TypographyLayout`, `MediaLayout`, `TiltedWindowLayout`, `BrandLockupLayout`, `MetricLayout`, and `GraphLayout` for graphs), which the stage preflight calls; change a fit there, never in the preflight.
- Docstrings: `makeStoryboardSchemaFromOptions` and `parseStoryboard` (`storyboardSchema.ts`), `evaluateStageShotTextFit`, and the header of `themedStageValidation.integration.test.ts`.

No other inventory describes the deleted validators (searched every Markdown file in the app and `docs/`, excluding planning documents and walkthroughs).

## Decisions

| ID | Decision | Reason | Rejected |
| --- | --- | --- | --- |
| M5-D1 | Delete the themed stage walk from the refinement; keep its caption band, continuity stage and transition rules | Roadmap scope; in production the walk repeats the report's verdict by a second theme route | Keeping both walks |
| M5-D2 | No replacement for a caller that parses with a theme and no report | Both production callers run the report first; the three stage tests move to the report and gain field assertions | A `parseStoryboard` variant that also runs the report |
| M5-D3 | One layout module beside each scene (coordinator approved) | Keeps each constant next to the scene that draws with it, like `BarComparisonMotion` and `WindowMotion` | All functions in `src/scenes/layout/` beside `GraphLayout` and `CaptionLayout` |
| M5-D4 | Shared functions read roles as `text.stage.<role>` from the text token group (coordinator approved) | The role mapping becomes part of the one description; the token reader audit and the usage proxy see the same reads | Callers pass roles, leaving the mapping restated |
| M5-D5 | Wordmark and graph edge checks call the scene's own measurement and stay glyph-only; the title card keeps a role-only glyph check (coordinator approved, with the known gap listed) | No new width refusal, no second description where a scene measures, and the tested unsupported-character errors stay | Keeping today's restated glyph calls; deleting the glyph checks |
| M5-D6 | Metric field diagnostics call the stack's own per-field fit (coordinator approved) | Rows 8 and 9 are restated copies of the stack's last step | Leaving them, since the roadmap's named list says only "metric" |
| M5-D7 | Counter refused under curated themes only, drawn at its minimum, checked in every pair column (default kept) | Roadmap outcome; Classic stays frozen; today's check scope needs no new dispatch rule | Refusing under Classic; the scene throwing like the metric stack |
| M5-D8 | Proof test overrides constant objects the scene reads (`SCENE_TITLE_FIT`, `HEADLINE_BOX`, `RACE_COUNTER_FIT`) plus a boundary agreement table; a mocked shared function only for a constant that cannot be reached that way (coordinator approved with that condition) | The literal acceptance criterion, with no indirection added only for the test | Module mocks, which need an experimental Node flag the suite does not pass; a table alone |
| M5-D9 | `SCENE_SHELL_SCENES` and `getShotHeadingProps` move into the report unchanged; graph nodes unchanged | A dispatch list, not layout arithmetic; nodes already share `graphNodeRect` | Deriving the list from the schema |
| M5-D10 | Conversion gate skipped only if the stated diff prints nothing (coordinator condition) | No stock drawing, stock text fit or stock fit entry point file is in scope | Running the 40-minute gate regardless |
| M5-D11 | Classic parity by markup capture of every stage shot plus theme parity pixels on composition targets, excluding `product-to-qetl` | Markup compares the drawing directly; pixels back it up | Pixels only |
| M5-D12 | No edits to M11's files (the video theme schema and resolution, the two Studio theme files and their item overrides, the editor's theme writer) | M11 runs in parallel | None |

## Known gap (for the Linear triage issue)

Stage text that has no width check, before and after M5. The first group is the settled decision's list; the second is the rest of the review's list (W1), with field paths confirmed in the shot schemas.

- **Glyph checks only:** title card `shots.N.props.name` and `shots.N.props.kicker` (slots `title.name`, `title.kicker`); brand lockup `shots.N.props.wordmark` (`brand-lockup.wordmark`); graph and flowchart edge labels `shots.N.props.edges.M.label` and `shots.N.props.connectors.M.label` (`graph.edge.M`, `flowchart.edge.M`).
- **No check:** continuity editorial text (beat title and subtitle, thesis lines, floating labels, tokens, the evidence chip).
- **Also no check (W1):** the shared scene kicker `shots.N.props.kicker` under `SceneShell`; bar comparison `panels.M.caption`, row labels and values (`panels.M.rows.K`), and `footnote`; tilted window `pair.M.label`, `pair.M.stat`, `badge` and `footnote`; brand lockup `cta.subtitle`, `cta.url`, `cta.command` and `cta.badge`.

## Out of scope

- Width checks for any text in "Known gap".
- Rendering scenes in Node with a collector.
- The stage counter range search (`getCounterRangeCandidates.ts`, `getCounterRangeEnvelope.ts`), judged correct and kept by roadmap decision.
- Folding `profile` branches into the text primitives (M9).
- The producer CLI wrapper's `validate --theme` discrepancy (recorded as a finding).
- Anything in M11's files (M5-D12).

## Risks and known unknowns

- **A missed reordering.** An extraction that regroups arithmetic could move a Classic glyph by a fraction of a pixel. The markup capture catches it; the rule in design section 4 prevents it.
- **Token reads.** A shared function that reads a role the scene did not read before would change the usage proxy's record (which the theme editor shows) and could hide a dead token from the reader audit. Rule 2 prevents it; `every-token-has-a-reader` and the sentinel theme tests cover it.
- **Scene height in Part B.** The report checks at the plan's scene height, from the caption evaluation; Part B must render the scene at that same height for the comparison to mean anything.
- **CLI flag.** Covered by the fallback above.

## Size estimate

From reading, not from making the change. Code excludes tests and docs.

| File | Estimate |
| --- | --- |
| `validateStageShotGeometry.ts` | -144 (deleted) |
| `StageSceneGeometryValidation.ts` | -363 (deleted) |
| `StageMediaGeometryValidation.ts` | -112 (deleted) |
| `validateStoryboardShot.ts` | -8 |
| `storyboardSchema.ts` | about 0 (docstrings) |
| `SceneHeaderLayout.ts` (new) | +40 |
| `SceneHeader.tsx` | -12 |
| `BarComparisonLayout.ts` (new) | +55 |
| `BarComparisonScene.tsx` | -4 |
| `BarPanel.tsx` | -10 |
| `TypographyLayout.ts` (new) | +55 |
| `TypographyScene.tsx` | -20 |
| `MediaLayout.ts` (new) | +105 |
| `useMediaSceneState.ts` | -30 |
| `MediaCallout.tsx` | -35 |
| `TiltedWindowLayout.ts` (new) | +80 |
| `WindowHeadlines.tsx` | -8 |
| `RaceCounter.tsx` | -18 |
| `BrandLockupLayout.ts` (new) | +65 |
| `BrandLockupScene.tsx` | -45 |
| `MetricLayout.ts` (new) | +50 |
| `useMetricScene.ts` | -10 |
| `fitMetricStack.ts` | +20 |
| `TextLayout.ts` | +4 |
| `GraphLayout.ts` | +15 |
| `GraphEdgeView.tsx` | -6 |
| `evaluateStageShotTextFit.ts` | +20 |
| `stageSceneCheckHelpers.ts` | -45 |
| `evaluateBarOrWindowShot.ts` | +5 |
| `evaluateMediaShot.ts`, `evaluateGraphFamilyShot.ts` | about 0 |
| **Code net** | **about -350** |
| `themedStageValidation.integration.test.ts` | -60 (three tests move) |
| `stageAttribution.integration.test.ts` | +90 |
| `stage-preflight-follows-scene-layout.integration.test.tsx` (new) | +220 |
| `themedTextPreflight.integration.test.ts` | +50 |
| Counter scene test | +30 |
| **Tests net** | **about +330** |
| Docs (three inventories) | about +20 |

The milestone is a net deletion in code. With tests it is roughly neutral, because the proof and agreement tests are new coverage that did not exist.

## Checks run while writing this spec

Read only; nothing was built or run except `node -e` to confirm `mock.property` exists in the suite's Node versions.

- Confirmed the call order in `validate.ts` and `ShowcaseFilms.ts`, and that no other non-test caller parses a storyboard with a theme.
- Compared each restated check with its scene call at `718834cc8` (rows 1 to 13); all agree today.
- Confirmed the counter fallback to the target size, and the counter field path in `evaluateBarOrWindowShot.ts`.
- Confirmed `MetricScene` defaults `from` and `precision` to 0, as `fitMetricStack` does, so the shared metric call changes no value.
- Confirmed the token reader audit's literal-path matching, the renderer literal audit's scope, and the helper catalog's module list.
- Confirmed `validate --theme` is missing from the producer wrapper's schema.
