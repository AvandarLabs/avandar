# Shared scene library

This inventory distinguishes motion helpers, visual components, reusable scenes,
film assembly, and fixed examples. The [motion vocabulary](motion-vocabulary.md)
describes behavior; the [scene API](scene-api.md) documents detailed props and
limits; the [architecture assessment](agent-architecture.md) maps implementation
to the original gaps. An implemented component is not evidence that a particular
product flow or finished film has passed review.

| Layer                  | Meaning                                    | Current examples                                                                                                          |
| ---------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Motion vocabulary      | How an element moves or changes            | `enterAt()`, `countTo()`, `mixToken()`                                                                                    |
| Visual component       | A reusable part of a scene                 | `AppFrame`, `Cursor`, `Orb`, `CaptionOverlay`, `StockGraphic`                                                             |
| Reusable scene         | A visual unit accepting content and timing | `TitleCard`, `GraphScene`, `FlowchartScene`, `MetricScene`, `TypographyScene`, `MediaScene`, `StockScene`, `AvandarScene` |
| Film renderer          | Assembles validated shots and captions     | `StoryFilm({plan})`                                                                                                       |
| Registered composition | An entry Remotion can render               | `demo`, `title-study`, `motion-lab`, `story-film`, and 170 `stock-<preset-id>` entries                                    |

There are **eight reusable scenes and five visual components**, plus the exported
storyboard renderer and private assembly helpers. Six scenes and the caption
overlay are additions under `src/scenes/`; the starter cursor uses native macOS
assets and smooth click feedback. `StockGraphic` renders 170 registered bounded
presets from `src/stock/`: 20 legacy entries and 150 additions, with 106 general
and 64 social-sector entries. `RemotionRoot` maps the catalog through
`StockCompositions` and adds four non-stock entries, giving 174 compositions.
Every stock preset accepts a strict complete content document and palette.
The preset owns its choreography and supported layout bounds.

## Upstream scenes and components

| Component   | Source                                           | Inputs                         | Provides                                                                                                  | Limits                                                                                                  |
| ----------- | ------------------------------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `TitleCard` | [title-card.tsx](../src/TitleCard/TitleCard.tsx) | `{name,kicker,frame}`          | Masked word entrances, following kicker, accent rule, whole-card fade; `TITLE_LEN = 66`                   | Fixed single-line 92 px headline; no general fitting. The storyboard's `title` shot must last 66 frames |
| `AppFrame`  | [chrome.tsx](../src/chrome/chrome.tsx)           | `{w,title,heading,sub}`        | Static app title bar and header, including `Orb`                                                          | No children slot, navigation, body layout, or animation; not a captured Avandar screen                  |
| `Cursor`    | [chrome.tsx](../src/chrome/chrome.tsx)           | `{frame,path,clicks?,cursor?}` | Native macOS arrow/hand/I-beam/grab assets, subpixel travel, smooth press feedback and capped motion blur | Requires measured targets and externally supplied timing; does not operate a browser                    |
| `Orb`       | [chrome.tsx](../src/chrome/chrome.tsx)           | Optional `size`, default 28    | Circular placeholder mark using brand tokens                                                              | Not Avandar's logo or an animated graph node                                                            |

## Added reusable scenes and overlay

Import components from their source modules linked below and shared prop types
from `src/scenes/scenes.types.ts`. All scenes accept explicit local
`frame`, optional `width`/`height` (1600 × 1000 by default), and optional
`title`/`kicker`. The original parameterized scenes draw from the
[video theme](video-theme.md): the scene palette (`color.scene.*`), the stage
text roles (`text.stage.*`), the `WindowTilt`, `WindowMotion`, and
`BrandLockup` parts, and the [themed motion](motion-vocabulary.md#themed-motion),
so tempo and the Look and feel options reach them. Each paints an opaque ground
and holds its completed state until the caller ends the shot. `StockScene` instead repeats its six-second stock
cycle and uses a separate conceptual palette and system fonts. The
[full API](scene-api.md) records defaults and errors.

| Component            | Source                                                                            | Content/timing contract                                                                                                                                                                                                     | Implemented behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Limits                                                                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GraphScene`         | [GraphScene.tsx](../src/scenes/GraphScene/GraphScene.tsx)                         | 1–12 `{id,label,detail?,x,y,width?,items?,frame?}` nodes; explicit directed edges with optional `offset`, `arrow`, `packets`; optional `{nodeId,atFrame}` traversal                                                         | Normalized authored placement, fitted card height (including list items), boundary-clipped connectors, authored parallel-edge offsets, dots travelling edges on a schedule, corner-tick frames, staggered cards, drawn edges, current-node and traversed-edge highlighting                                                                                                                                                                                                                     | No force layout, collision avoidance, self-loops, automatic parallel-edge separation, or graph camera; preview dense arrangements                               |
| `FlowchartScene`     | [FlowchartScene.tsx](../src/scenes/FlowchartScene.tsx)                            | 1–6 ordered steps, explicit connectors, optional `activeStep` or `stepAtFrames`                                                                                                                                             | Three-column serpentine layout with graph rendering and deterministic traversal                                                                                                                                                                                                                                                                                                                                                                                                                | Branches are explicit straight links; no automatic branch routing or crossing avoidance                                                                         |
| `MetricScene`        | [MetricScene.tsx](../src/scenes/MetricScene/MetricScene.tsx)                      | `label`, numeric `value`, optional `from`, `unit`, `precision`, `detail`, count timing                                                                                                                                      | Counts between finite values, formats decimals/grouping, fits all content and spacing together at fixed sizes for the shot, reveals detail after completion                                                                                                                                                                                                                                                                                                                                    | One metric; no inferred comparisons, statistical meaning, or source provenance                                                                                  |
| `TypographyScene`    | [TypographyScene.tsx](../src/scenes/TypographyScene/TypographyScene.tsx)          | 1–6 `lines`, exact-word `emphasis`, alignment, size, reveal mode and stagger timing, optional `icon` (with its own reveal frame), staged `exit`, `size: "caption"`                                                          | Multiline word wrapping, stable fitted size, word masks or line fades / left-to-right wipes / cuts, an icon fading in above the lines, a staged fade-out (lines, then icon), token emphasis                                                                                                                                                                                                                                                                                                    | Conservative width estimates; no letter animation or speech-driven word highlighting; display font size ≥ 40 (a caption is 18–28) and word stagger ≥ 2          |
| `TiltedWindowScene`  | [TiltedWindowScene.tsx](../src/scenes/TiltedWindowScene/TiltedWindowScene.tsx)    | `tilted-window`: headlines; `single` windows (still or footage, carousel `atFrame`/`swap`, `windowBox` default or tall) or a `pair` of racing columns; `enter`, `exit` (timed), `camera`, `secondary`, `chrome`, `footnote` | Headline line fades, a 3D tilted window (tokens in `windowTilt.ts`) that whips in from the right (timed, optionally through a stepped column reveal) and out to the left with horizontal blur while the headline fades in place, carousel slides and cuts, a window-only push-in camera, a full-bleed pull-back into the box, a secondary window in the same plane, and a pair that flips in and splits (or slides in from both sides) and runs two linear counters that turn the brand colour | Stills and footage only: never put live product UI under its lasting 3D transform. Window media is not duration-probed by the CLI. No per-letter type           |
| `BrandLockupScene`   | [BrandLockupScene.tsx](../src/scenes/BrandLockupScene/BrandLockupScene.tsx)       | `brand-lockup`: raster `logo` (`src`, `aspectRatio`, `height`), `wordmark`, column `build`, `wordmarkAtFrame`, `cta`, `exit`                                                                                                | Mark built through N column masks rising left to right, wordmark wipe, CTA cascade (subtitle, URL, typed command with block cursor, badge), and a fly-through that sends the mark's columns through the frame in 3D until they cover it in a theme token colour                                                                                                                                                                                                                                | Works on a raster mark: it never redraws a logo as vectors or reproduces another brand's mark geometry (notches, bevels)                                        |
| `BarComparisonScene` | [BarComparisonScene.tsx](../src/scenes/BarComparisonScene/BarComparisonScene.tsx) | `bar-comparison`: 1–2 panels `{value,precision?,unit?,caption?,rows[1..8]}`, `panelStaggerFrames`, `barEdge`, `footnote`, `exit: {kind:"erase"}`                                                                            | Hero number with a brand-coloured unit, caption, labels cascading in, bars growing from the left, values after, optional rough bar edges, and a per-element left-to-right soft-edge erase, panel by panel                                                                                                                                                                                                                                                                                      | Figures are authored editorial data and need a fictional-data footnote unless sourced. No axes, scales, or negative bars                                        |
| `MediaScene`         | [MediaScene.tsx](../src/scenes/MediaScene/MediaScene.tsx)                         | Image/video public-relative `src`, trim, fit, position, static crop, timed normalized callouts                                                                                                                              | Real image/video loading, explicit-frame video playback, fixed media framing, callout boxes/labels                                                                                                                                                                                                                                                                                                                                                                                             | Video is muted; no remote URLs, automatic capture, moving camera, or intrinsic-pixel crop model. Crop selects the fitted plane; callouts use the final viewport |
| `CaptionOverlay`     | [CaptionOverlay.tsx](../src/scenes/CaptionOverlay.tsx)                            | Explicit frame and ordered `{id,startFrame,endFrame,text}` cues; optional size/bottom inset                                                                                                                                 | Whole-cue captions, stable wrapping, opaque backing, half-open interval selection                                                                                                                                                                                                                                                                                                                                                                                                              | No overlapping cues, transcription, forced alignment, or karaoke highlighting                                                                                   |
| `StockScene`         | [StockScene.tsx](../src/scenes/StockScene.tsx)                                    | `StockRequest`: preset, complete optional input, schemaVersion 1, optional six-digit hex accent/background, plus shared frame/size/heading props                                                                            | Validated authored content, repeating 180-frame cycle, preserved aspect ratio and optional heading space                                                                                                                                                                                                                                                                                                                                                                                       | Only omission invokes a full fictional default. Opaque output; no automatic fact extraction or binding                                                          |
| `StockGraphic`       | [StockGraphic.tsx](../src/stock/StockGraphic/StockGraphic.tsx)                    | Preset-discriminated `StockRequest`, explicit frame, optional width/height (960 x 600)                                                                                                                                      | Pure SVG shared by live gallery and Remotion; 170 deterministic bounded content graphics                                                                                                                                                                                                                                                                                                                                                                                                       | Direct frame is clamped to 0..179; opaque ground and authored secondary colors; inputs must satisfy preset schema                                               |

Shared pieces behind these scenes: [MediaPlane](../src/scenes/MediaPlane.tsx)
loads a still or footage at an explicit frame (used by `MediaScene` and the
tilted window); [textReveal](../src/scenes/TextReveal/TextReveal.ts) holds the line
fade, wipe, cut and staged-exit styles; [eraseMask](../src/motion-components/getEraseMaskStyle.ts)
and [HorizontalBlur](../src/motion-components/HorizontalBlurFilter.tsx) provide
the soft-edge erase and the X-only motion blur. The tilted window's plane,
boxes, chrome and shadow are design tokens in
[windowTilt.ts](../src/scenes/TiltedWindowScene/windowTilt.ts); define new
window geometry there, never inline per shot. Each of these shared pieces,
and the scenes' exported motion helpers, has a live preview in the Motion
Atlas **Helpers** section (`motion.html?section=helpers`); see
[Helpers in the Motion Atlas](motion-vocabulary.md#helpers-in-the-motion-atlas).

The [shot vocabulary study](../storyboards/shot-vocabulary.json) (1920 × 1080)
exercises every new scene and transition with curated fictional screenshots.
It plays in Productions and as a Motion Atlas sample film. The Atlas
Compositions section breaks it into twelve short studies under
[storyboards/vocabulary/](../storyboards/vocabulary/), grouped as Transitions
(stepped column wipe, field-colour cut, fly-through, whip exit), Composition
recipes (tilted window, racing pair, brand lockup, bar comparison) and Scene
motions (window entrances, typography line reveals, heading wipe, graph
packets), each with reuse guidance and the shot fields to change. See
[storyboard-scene studies](continuity-compositions.md#storyboard-scene-studies).

Graphs, flowcharts, and metrics are editorial explanations of supplied evidence,
not fabricated product UI. Synthetic inputs must keep their fictional label.
Media errors remain render failures rather than being replaced with a plausible
screen. Text fitting and layout checks do not replace rendered inspection.

## StoryFilm and registration contract

| Item                                                                              | Source                                                                                                                                           | Contract and behavior                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `StoryFilm`                                                                       | [StoryFilm.tsx](../src/storyboard/StoryFilm/StoryFilm.tsx)                                                                                       | Exported React component accepting `{plan: Storyboard}`. Chooses a shot by absolute film frame, passes local time and actual dimensions, patches the scene palette with the plan's `theme` and each shot's `theme` over it, draws the shot transition from [getShotTransitionLayers](../src/storyboard/StoryFilm/getShotTransitionLayers/getShotTransitionLayers.ts), and renders captions from the same narration cues |
| `storyboardSchema`                                                                | [schema.ts](../src/storyboard/schema/schema.ts)                                                                                                  | Version 1 strict discriminated schema. Scene IDs are `title`, `graph`, `flowchart`, `metric`, `typography`, `media`, `stock`, `avandar`, `continuity`, `tilted-window`, `brand-lockup`, `bar-comparison`; unknown fields/scenes fail                                                                                                                                                                                    |
| `StoryboardTimeline.timeline(plan)` / `StoryboardTimeline.durationInFrames(plan)` | [StoryboardTimeline.ts](../src/storyboard/schema/StoryboardTimeline.ts)                                                                          | Accumulate ordered shot durations. Transitions occur inside a shot's duration; they do not subtract overlapping time from the total                                                                                                                                                                                                                                                                                     |
| `StoryboardTimeline.absoluteCues(plan)`                                           | [StoryboardTimeline.ts](../src/storyboard/schema/StoryboardTimeline.ts)                                                                          | Resolves narration's shot-relative bounds into the absolute film coordinates used for captions and audio exports                                                                                                                                                                                                                                                                                                        |
| `ShotView`                                                                        | [ShotView.tsx](../src/storyboard/StoryFilm/ShotView.tsx)                                                                                         | Exhaustive scene switch; not a dynamic plugin registry                                                                                                                                                                                                                                                                                                                                                                  |
| `SceneShell` / layout helpers                                                     | [SceneShell.tsx](../src/scenes/SceneShell/SceneShell.tsx), [positioned.ts](../src/scenes/positioned.ts), [layout modules](../src/scenes/layout/) | Internal shared frame, heading (rising or wiped in through `headingReveal`), geometry, fitting, formatting, and validation code; not separately registered scenes                                                                                                                                                                                                                                                       |
| `Clip({body,name,kicker})`                                                        | [Clip.tsx](../src/Root/Clip.tsx)                                                                                                                 | Original wrapper for `demo` and `motion-lab`: TitleCard, then a body `Sequence` starting at frame 66                                                                                                                                                                                                                                                                                                                    |
| `RemotionRoot` / entry point                                                      | [Root.tsx](../src/Root/Root.tsx), [index.ts](../src/index.ts)                                                                                    | Registers 174 compositions and boots Remotion                                                                                                                                                                                                                                                                                                                                                                           |

`story-film` derives metadata from the validated plan: total duration, width,
height, and FPS. The current schema fixes FPS at 30, requires even dimensions
and matching canvas/delivery aspect ratios, and supports per-plan scene palette
overrides. A colour the whole film uses belongs in the theme's per-item
override for the plan id instead, as `classic` does for `bar-comparison`,
`avandar-home`, and `motion-reference`. The CLI additionally checks
asset existence and media duration; schema parsing alone does not do that work.

An incoming shot dissolves over a frozen final frame of the preceding shot,
with an opaque incoming root, unless its `transition` names another kind:
`stepped-column-wipe` reveals it through staggered columns, and
`outgoing: "playing"` keeps the outgoing shot advancing under any transition.
A shot `theme` overrides the plan's scene palette for that shot only, so a
film can cut between field colours. Field colours name theme swatches, such as
`$atomic.swatch.slate50`, so a theme can restyle them. The first shot appears without an incoming
dissolve. Loop plans fade to ground over the theme's film loop fade
(`motion.loopFade.film`, 18 frames in `classic`); that behavior
still needs a seam check and does not guarantee an arbitrary story loops well.
Captioned plans with narration reserve a stable band sized from the tallest
cue, with a 160 px minimum. The caption overlay and reserved band share the
same fitted geometry, including padding, border, bottom inset and 8 px clearance.
Validation rejects plans with less than 640 px of scene height left. Layout
must be reviewed at the reduced scene height. Standalone reading holds
come from authored shot durations, not an automatic ending extension.

`StoryFilm` renders picture and optional captions. Narration and sound effects
are mixed after the checked picture render by the [video pipeline](video-pipeline.md).
Text cues without audio references produce a silent film with captions.

## All registered compositions

| Render ID / component                                                   | Origin                     | Duration at 30 fps                                                       | Content and reuse boundary                                                                                                                                        |
| ----------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `demo` / [Demo](../src/compositions/Demo/Demo.tsx)                      | Upstream original          | 480 frames / 16 s: 66 title + 414 body                                   | Fixed Acme Studio query/results/filter/publish example. Inline input, chart, chips, counters and toast are not exported scenes                                    |
| `title-study` / [TitleStudy](../src/compositions/TitleStudy.tsx)        | Earlier workspace addition | 252 frames / 8.4 s                                                       | Three fixed uses of the unchanged TitleCard, each in an 84-frame slot                                                                                             |
| `motion-lab` / [MotionLab](../src/compositions/MotionLab/MotionLab.tsx) | Earlier workspace addition | 360 frames / 12 s: 66 title + 294 body                                   | Fixed list/typing/counting/button studies with a choreographed pointer; cards remain inline                                                                       |
| `story-film` / [StoryFilm](../src/storyboard/StoryFilm/StoryFilm.tsx)   | Pipeline addition          | Sum of supplied shot durations; default library plan 846 frames / 28.2 s | Reusable renderer with `{plan}` props; defaults to [storyboards/library.json](../storyboards/library.json), an editorial capability study using fictional data    |
| `stock-<preset-id>` / `StockGraphic`                                    | Motion Atlas addition      | Each 180 frames / 6 s, 1280 × 800 at 30 fps                              | One composition per ID in the [complete 170-preset catalog](stock-motion-library.md); live gallery, scene integration, and gated MP4 downloads share the renderer |

The first three MP4s and posters are tracked in
[showcase/assets](../showcase/assets/) and show the kit rather than Avandar.
The library plan's existence or successful unit tests do not establish a
reviewed final MP4. Actual Avandar examples require matching capture and render
evidence; update delivery records after those artifacts have been inspected.

## Patterns still inline or deliberately limited

| Pattern                                | Current implementation                                                                                        | Remaining reuse boundary                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Query input, typing, focus, run action | `Demo`; typing in `MotionLab`                                                                                 | No exported parameterized input/action scene                                     |
| Result rows and horizontal bars        | `Demo`                                                                                                        | No general chart scene with data/scale/update contracts                          |
| Filter chips and selection updates     | `Demo`                                                                                                        | No reusable filter-control scene                                                 |
| Confirmation toast                     | `Demo`                                                                                                        | No exported toast component                                                      |
| Progress bar and status button         | `MotionLab`                                                                                                   | No reusable progress/action scene                                                |
| Metric comparison                      | `MetricScene` exposes a single number; `BarComparisonScene` compares one or two hero numbers over ranked bars | No axes, scales, line or column charts                                           |
| Phase handover                         | `StoryFilm` dissolves, column-wipes, or hard-cuts whole shots                                                 | No separately exported `PhaseTransition` component or arbitrary nested phase API |

## Supporting modules and verification

| Module                                                    | Current role                                                                                                                                                                                                                                           |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [motion.ts](../src/motion.ts)                             | Original curves, durations and frame helpers, plus periodic phase/pulse/loop-envelope helpers; see [motion inventory](motion-vocabulary.md)                                                                                                            |
| [chrome.tsx](../src/chrome/chrome.tsx)                    | `BAR = 40`, `HEAD = 68`, `BODY_Y = 108`, pointer tracking and click windows                                                                                                                                                                            |
| [abs.ts](../src/chrome/abs.ts)                            | `Box`, `abs`                                                                                                                                                                                                                                           |
| [fonts.ts](../src/fonts.ts)                               | Loads the bundled Figtree variable font (Avandar's brand typeface, Latin subset, weights 300–900); exports `FACE`, `TYPE` and `MONO`                                                                                                                   |
| [theme.css](../src/theme.css)                             | Original generic surface, foreground, border, brand, ground and radius custom properties, for compositions drawn outside a video theme. `VideoThemeProvider` emits the same names from `color.scene.*`, and scenes take the radius from `corner.scene` |
| [adoptTheme.ts](../scripts/adoptTheme/adoptTheme.ts)      | Product token/easing adoption for faithful reconstructions; not a scene                                                                                                                                                                                |
| [capture runner](../scripts/captureAvandar/runCapture.ts) | Produces real footage and capture evidence; see [capture pipeline](capture-pipeline.md)                                                                                                                                                                |
| [video CLI](../scripts/video/video.ts)                    | Validates plans/media, exports shot lists/transcripts, renders composed previews, gates picture, and assembles audio                                                                                                                                   |

[Scene layout tests](../src/scenes/layout/__tests__/scene-layout-preserves-geometry-text-and-captions.integration.test.ts) check geometry, text and captions. [Storyboard pipeline tests](../tests/e2e/pipeline/storyboard-pipeline-preserves-frame-accurate-captions/storyboard-pipeline-preserves-frame-accurate-captions.test.ts) cover plan and cue consistency, and [media helper tests](../scripts/lib/MediaHelpers/MediaHelpers.test.ts) cover media operations. None is a substitute
for contact-sheet inspection, product result verification, or watching and
listening to the finished film.

## Actual Avandar component scenes

`AvandarScene` in [src/avandar/AvandarScene/AvandarScene.tsx](../src/avandar/AvandarScene/AvandarScene.tsx)
adds five authored product workflows: import, Explorer, dashboards, case records,
and map layers. It renders the real imported product components, styles, theme,
and local Figtree font, with committed fictional fixtures and frame-driven
controllers. It is a product-specific scene, not another stock illustration.

The video CLI selects [src/avandar-entry.tsx](../src/avandar-entry.tsx) for these
plans, keeping Avandar's global CSS out of the generic starter and Motion Atlas.
The stage is fixed at 1600 × 840 because cursor coordinates were measured from
that rendered layout. Arrival and hold keys reuse `trackPos`, `cursorOnTarget`, and
`Cursor`. See [component videos](component-videos.md) for the direct source
integration, adapter boundaries, build instructions, and review evidence.

## Bounded stock drawing primitives

These local SVG components use authored data and contain no product algorithms.
They live under `src/stock/primitives/<Name>/<Name>.tsx`, with co-located tests.

| API                                                                                 | Authored bounds and behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FitText` / `wrapTextToLines`                                                       | Fixed sizes 12, 14, 16, 18, 20, 24, 28, 32 and one to eight lines. Classic roles retain conservative whole-grapheme floors, exact errors and SVG markup. Curated roles use the actual resolved data role, tracking and line height, apply the shared role transform, then paint measured source spans at the authored first baseline and whole-line anchor. Opt-in `breakLongWords` splits only oversized tokens at grapheme boundaries. `normalizeWhitespace` treats plain-label hard breaks and tabs as spaces while aria retains the authored copy. Direct wrapping without a role stays classic. Optional `slotContext` carries producer identity into diagnostics.                                                                                                                                                                                                                      |
| [Raw stock Text](../src/stock/graphics-common/Text.tsx)                             | Classic preserves its exact SVG attributes and children. Generic roles resolve role size, scale step or fitted size, and mono substitutes only the code family while retaining the role weight. Scalar children and nested scalar arrays form one measured NFC display sequence with original aria copy. Rich children fail explicitly. Shared uppercase/lowercase/capitalize policies run before measurement and paint, retaining original UTF-16 ranges. Uppercase expansions stay indivisible during wrapping. `getEffectiveStockTextStyle` is the pure role/family/size boundary for Node consumers. Optional single-line `slotContext` validates current copy/style through the shared slot layout before drawing its measured run. Generic annotated slots emit their stable `data-text-slot` id; classic attributes stay unchanged.                                                   |
| [Stock text slots](../src/stock/contracts/stockTextLayout/stockTextLayout.types.ts) | Renderer-free `getTextFitReportFromContent({item,revision,slots})` measures explicitly declared slots using their effective resolved roles. Wrapping slots share FitText geometry. `policy: "single-line"` accepts any positive authored size, preserves literal copy, rejects paragraph breaks and never wraps or shrinks. Its explicit `displayPolicy: "literal-data"` instead maps source whitespace to visible markers before measuring one line, while retaining the raw source and role identity. Classic single lines use conservative widths for the actual role, unless an explicit `classicReference: {fontId, fontSize, width?}` retains a frozen legacy schema budget. Its optional positive width preserves label-only admission when the painted run has different geometry. Classic diagnostics use that frozen width. Generic geometry ignores that reference and measures the actual effective role. Malformed references fail with structured input issues. Generic slots retain measured runs, ink, original UTF-16 ranges and positioned source spans. Layout dimensions use the unscaled authored viewBox. Empty slots explicitly represent text-free content. Catalog producers must declare their own slots. |
| Original interface slots | DotMatrix, StaggerCards, WordReveal and StatusCycle declare every repeated, fixed and conditional text field through pure registered producers. Drawing uses those same positions and actual scoped roles. Adjacent generic text uses measured transformed ink and full counter witnesses, including half-stroke outsets, inside actual shape or canvas boundaries. A generic target depending on uncertified legacy neighbor ink reports `unsupported-geometry` with field `legacy-neighbor` and related slot identities. Classic targets keep their frozen admission. WordReveal keeps its three positional masks and fixed sizes. StatusCycle reserves every state label, detail and timeline label. Cohort count clearance starts beyond the divider’s actual scaled visible stroke. A visible rough divider reports unsupported-geometry at sketch.shape, while a fully transparent stroke reserves no outline. Cohort counts and progress percentages reserve the full themed easing hull, including negative and above-target formatted states, while the primary run paints the current frame. Disabled generic legends produce no slots. Disabled classic legends retain label-only admission as `purpose: "classic-validation"`; these nonpainted entries are exposed through `layout.slot` for paint and font-dependency audits. Historically unbudgeted raw text declares unbounded classic admission while generic still checks its geometry. |
| `LiteralDataText` | Exact single-line data at the data role size (12px in classic), with `value`, `x`, `y`, optional `color` and checked `slotContext`. Classic markup, whole graphemes and native decoration are unchanged. Generic explicitly preserves source case despite role casing, normalizes display graphemes to NFC, and paints measured source spans with role figures/tracking. Raw aria/data remain exact. ECMAScript whitespace paints `·`, `⇥`, `↵`, `␍`, or `␣`; CRLF maps two marker glyphs to one original UTF16 range. Unsupported extended sequences fail whole. Explicit post-table underline rectangles use each marker’s actual source. Pure `getLiteralDataTextSlot({theme,...geometry})` declares `displayPolicy: "literal-data"` for stock preflight and optional drawing context. Producers supply actual width and local bounds; generic validates all paint. Historically unbudgeted classic data gets no new fit gate. |
| `PersonGlyph`                                                                       | Local standing, seated or walking geometry. Participant, facilitator or worker presentation. Size 8..160. No demographic inputs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `ObjectGlyph`                                                                       | Local document, box, resource, tool, building, device or token silhouette. Size 8..160.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `normalizeFiniteRange` / `interpolateFiniteRange`                                   | Renderer-free numeric helpers under `stock/numeric/`. Normalization requires finite `min < max` and an in-range finite value. Interpolation requires finite endpoints and progress in 0..1. Both reject invalid domains instead of clamping, preserve exact endpoints, and keep a central zero finite for spans such as -1e308..1e308. UncertaintyUnfold uses fixed-range normalization. LinkedParameterRehearsal uses both helpers for reversible source and output rulers.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `QuantityBand` / `getQuantitySegmentsFromValues`                                    | Finite nonnegative authored values and a positive denominator. Preserves fractional shares and rejects over-allocation. No rounded token percentages.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `RoutePath` / `getRoutePointFromProgress`                                           | Two to thirty-two normalized 0..1 points. Progress 0..1 follows normalized polyline length independently of previous seeks. No automatic routing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `DocumentFragment`                                                                  | Stable authored anchor, width 100..800, height 64, 16px text and at most two lines. Shared by prose fragments and language-to-model studies.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `TableCell`                                                                         | Same bounded text box with table borders and optional highlighting. Missing-value labels are authored, never inferred.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `MembershipMarker`                                                                  | Explicit included, excluded or unknown presentation. Does not decide eligibility, permissions or set membership.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

`geography/projectGlobePoint/projectGlobePoint.ts` takes longitude, latitude,
center longitude/latitude in degrees and radius. Its depth test clips rear
markers. `geography/projectGlobeGeometry/projectGlobeGeometry.ts` exports
`projectGlobeGeometry({geometry, centerLongitude, centerLatitude, radius})` and
`getGlobeLandPath(view)`. They return an origin-centered SVG path or `undefined`
when fully clipped. D3 orthographic streaming clips crossing polygons and routes
at the hemisphere. Vendored Natural Earth physical land is public domain with
source hashes, winding and reproduction details in `geography/PROVENANCE.md`.

Document fragments are shared by `prose-measurement-ledger` and
`utterance-to-model-draft`. Table cells are shared by
`query-column-cache-growth`, `pdf-grid-reconstruction` and
`repeating-blocks-to-table`. Membership markers support
`query-column-cache-growth` and `effective-permission-grants`. These names
identify implemented registered consumers. Byte-offset rulers have
one current consumer and stay private. Identity-preserving before/after strips,
permissions, grouping and spatial-cost rules remain preset-owned bounded
algorithms.

## Shared stock contracts and geometry

| Entry                                                                                                                           | API and boundary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [StockContract](../src/stock/contracts/StockContract.types.ts)                                                                  | Renderer-free schemaVersion 1 contracts, metadata descriptors, bounds, semantic rules, defaults/fixtures/bindings, controls, defaultTextPaths, optional displayCopy and optional paired textLayout capability. `StockRequest` preserves the selected preset/input type relationship                                                                                                                                                                                                                                                                                                                          |
| [parseStockInput](../src/stock/contracts/parseStockInput/parseStockInput.ts)                                                    | `parseStockInput({preset, rawInput?, theme?, canvas?})` returns a validated complete document. With an effective resolved theme, migrated contracts use their paired structural schema and declared text layout. Omitted themes and unmigrated contracts retain standalone classic validation. Only undefined resolves the full default; supplied content remains exact                                                                                                                                                                                                                                      |
| [stockRequestSchema](../src/stock/contracts/stockRequestSchema/stockRequestSchema.ts)                                           | Strict shared version/preset/content/palette transport for React, storyboard and export boundaries                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| [LabelSlots](../src/stock/primitives/LabelSlots/LabelSlots.tsx)                                                                 | `LabelSlots({labels,slotContexts?})` accepts readonly `[text,x,y,width,fontSize,maxLines]` tuples and optional corresponding stable identities. FitText normalization and whole-grapheme token wrapping retain fixed sizes and reject overflow. Its local tuple type is not an exported API.                                                                                                                                                                                                                                                                                                                 |
| [StockTextSlotsContext](../src/stock/primitives/StockTextSlotsContext.ts) | `StockTextSlotsContext.Provider` shares pure intrinsic slots without a painted wrapper. [useStockWrappedTextSlot](../src/stock/primitives/useStockWrappedTextSlot.ts)`(id)` uses the existing checked lookup and rejects a raw slot where a wrapped label is required. Frame placement can move a complete checked context and its local bounds together; it does not reflow text. |
| [planarPolygon](../src/stock/geography/planarPolygon/planarPolygon.ts)                                                          | `PlanarPolygon.isSimple({polygon})`; `PlanarPolygon.getPointClassification({point,polygon})` -> inside/outside/boundary; `PlanarPolygon.doInteriorsOverlap({firstPolygon,secondPolygon})`; `PlanarPolygon.getDiskClassification({center,radius,polygon})` -> inside/intersecting/outside. Open readonly coordinate pairs with no closing duplicate. Exact binary64/BigInt predicates use no epsilon. Callers validate finite simple rings and choose boundary policy. Boundary-only polygon contact is allowed; disk inside means strict full containment, and every touch or enclosing disk is intersecting |
| [orthogonalGrid](../src/stock/geometry/orthogonalGrid/orthogonalGrid.ts)                                                        | `OrthogonalGridCell`, `OrthogonalGrid.areCellsConnected(cells)` (shared-side; empty false), `OrthogonalGrid.getOutlineFromCells({cells,origin,cellWidth,cellHeight})` (exposed SVG edges, holes retained). Caller validates unique safe-integer coordinates, finite origin and positive finite dimensions                                                                                                                                                                                                                                                                                                    |
| [makeStockControlsFromSchema](../src/stock/contracts/makeStockControlsFromSchema/makeStockControlsFromSchema.ts)                | `makeStockControlsFromSchema({schema,messageNamespace,referenceSelects?})`: strict required objects, bounded text/object collections, string enums and booleans. Full-path reference overrides preserve relative paths and descriptor identities. Unsupported shapes, bounds and overrides fail. Five Packet 23 consumers; numbers, tuples and nullable/unions require explicit controls or a reviewed extension                                                                                                                                                                                             |
| [makeStockJsonSchemaFromZodSchema](../src/stock/contracts/makeStockJsonSchemaFromZodSchema/makeStockJsonSchemaFromZodSchema.ts) | `makeStockJsonSchemaFromZodSchema(schema)` retains Zod draft-2020-12 conversion and explicit unrepresentable failure, preserving positional tuple types and fixed/optional/rest cardinality in contract and editor item schemas. Runtime cross-field validation remains separate                                                                                                                                                                                                                                                                                                                             |
| [default text assertions](../tests/helpers/registerStockDefaultTextAssertions.ts)                                               | Test-only `registerStockDefaultTextAssertions({contract,expectedTextPaths,suppliedInputs})`, with independently authored expected paths and exact default-clone/supplied-input checks                                                                                                                                                                                                                                                                                                                                                                                                                        |
| [SVG attribute reader](../tests/helpers/getSvgAttributeMatchesFromMarkup/getSvgAttributeMatchesFromMarkup.ts)                   | Test-only `getSvgAttributeMatchesFromMarkup({markup,attribute})` -> ordered `{tags,values}`. Exact quoted opening-tag attributes and one entity decode; not a browser/XML validator                                                                                                                                                                                                                                                                                                                                                                                                                          |
| [text-bounds oracle](../tests/helpers/SvgPaintAssertions/SvgPaintAssertions.ts)                                                 | Text-only bounded SVG subset and paint-envelope approximation. Text-relevance traversal excludes geometry-only unsupported transforms/clips/masks while retaining strict relevant-subtree guards and markup balance. Uses production font metrics, so it is not independent font, clipping, browser or complete occlusion evidence                                                                                                                                                                                                                                                                           |

Shared header geometry is renderer-free in
[`getSharedGraphicTextSlots`](../src/stock/graphics-common/getSharedGraphicTextSlots.ts).
`getPillTextSlot({theme,text,x,y,width,alignment?,identity?})` derives its generic
baseline from cap height, or actual transformed ink with explicit `alignment:
"ink"`. Empty and space-only ink runs use cap alignment. Classic always retains
`components.Pill.textBaseline`. Its available rectangle uses the pill's actual
height and the inner edge of its default one-pixel outline, with no extra padding.
`getEyebrowTextSlot({theme,text,x?,y?,availableBounds?,identity?})` and
`getCaptionTextSlot({theme,text,x?,anchor?,availableBounds?,identity?})` use
shared authored positions and caller rectangles, defaulting to the 960 × 600
canvas. `getEyebrowTextPosition({origin,x?,y?})` and
`getCaptionTextPosition({baseline,x?})` also serve drawing without scalarizing
classic rich children.

Single-line `availableBounds: {x,y,width,height}` uses authored viewBox units.
Generic preflight validates dimensions and checks anchored advance/ink and text
stroke against this rectangle. Classic deliberately ignores the new rectangle.
Generic text presentation fixes round stroke joins, so the measured half-stroke
ink expansion also bounds sharp glyph corners. Callers have no unmeasured join
override. Supplied Pill contexts retain their identity and source/style checks,
while width, height, available rectangle and geometry capability are always
recomputed from the current Pill and resolved component dimensions.

Rough box profiles lack a verified Pill interior/neighbor clearance envelope.
Generic Pill slots and adjacent generic NetworkGraph heading slots therefore
fail with structured `unsupported-geometry`, field `sketch.box`, and their stable
identities. Classic sketch paint remains unchanged. Supporting these combinations
requires shape-derived clearance before theme admission can claim them.

Raw `Text` rejects a slot whose source copy, effective geometry style, size,
anchor or baseline differs from its actual paint props before using its run.

NetworkGraph declares every painted string through
[`getNetworkGraphTextSlots`](../src/stock/presets/NetworkGraph/getNetworkGraphTextSlots.ts).
Its `header.relationshipNetwork` uses the fixed display-copy path
`["displayCopy","relationshipNetwork"]`; `header.nodeCount` uses source path
`["nodes"]` and the descriptor's two-digit padded count. Their role paths are
`text.graphic.eyebrow` and `text.graphic.pill`.
[`getNetworkGraphHeaderLayout`](../src/stock/presets/NetworkGraph/getNetworkGraphHeaderLayout.ts)
shares copy, origins, pill rectangle and text slots with NetworkHeading. Heading
clearance stops at the pill's left painted outline, including its half-pixel
stroke extent, without an invented gap.
Each node slot keeps a stable `nodes.<index>.<field>` id, original field path, actual
resolved role/size and first alphabetic baseline in the fixed 960 × 600 viewBox.
[`getCircleNodeLabelPositions`](../src/stock/graphics-common/CircleNode/getCircleNodeLabelPositions.ts)
shares node-radius and label-offset geometry between drawing and preflight.
The label clearance is 150px; optional detail clearance is 170px. Its frozen
classic references remain Arial18/12, including details painted in Courier12.
That historical width estimate is not an actual Courier ink guarantee.

The other legacy network presets also declare complete paint-order inventories:
[`getNodeTraversalTextSlots`](../src/stock/presets/NodeTraversal/getNodeTraversalTextSlots.ts),
[`getRadialNetworkTextSlots`](../src/stock/presets/RadialNetwork/getRadialNetworkTextSlots.ts),
[`getPlexusFieldTextSlots`](../src/stock/presets/PlexusField/getPlexusFieldTextSlots.ts), and
[`getOrbitalSystemTextSlots`](../src/stock/presets/OrbitalSystem/getOrbitalSystemTextSlots.ts).
Each uses the paired structural schema capability. Standalone classic schemas
keep their original checks. Generic reports measure actual resolved role values.

| Preset        | Declared text slots                                                                                                                                           | Geometry and classic reference                                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NodeTraversal | `header.directedTraversal`, conditional `header.route`, `nodes.<index>.label`, present `nodes.<index>.detail`, `caption.aSelectedPathThroughAConnectedSystem` | Node radiusLg and shared CircleNode baselines, widths150/170, historical Arial18/12. Caption remains declared before its opacity reveal.                                              |
| RadialNetwork | `header.hubSpoke`, `spokes.<index>`, `hub.label`, `hub.detail`, `caption.manyEndpointsOneSharedCenter`                                                        | Shared radial endpoints and CircleNode radiusXs baseline. Widths140/116/116, historical Arial18/25/12. Hub paint uses title/detail roles.                                             |
| PlexusField   | `header.ambientConnections`, `heading`, `footer.particleCount`, `footer.deterministicField`                                                                   | Heading baseline101 and width832, historical Arial22. Footer baseline560, themed margins, separate left/right half-canvas clearances. Particle count keeps its descriptor formatting. |
| OrbitalSystem | `header.orbitalSystem`, `bodies.<index>.label`, `caption.independentMotionSharedGravity`                                                                      | Intrinsic body label at x0/y minus themed bodyLabelOffset, width100, historical Arial12. Paint uses the data role.                                                                    |

[`getTraversalRouteSummaryLayout`](../src/stock/presets/NodeTraversal/getTraversalRouteSummaryLayout.ts)
shares route copy, selected badge/card geometry and its slot with both preflight
and drawing. Classic retains the historical mono badge estimate and frozen
Arial wrapping policy. Generic badge measurement uses its Pill face; Card text
uses the actual data role at the authored12px size and four-line limit. Both
paths preserve complete arrow-separated route copy. Generic fitted text exposes
its stable slot id on the outer SVG text element. Disabled route labels have no
slot. Eyebrow clearance stops before the selected summary's painted outline;
rough Pill text and generic headings adjacent to either rough summary shape
retain the existing unsupported-geometry guard.

[`getRadialNodes`](../src/stock/presets/RadialNetwork/getRadialNodes.ts)
shares endpoint coordinates with drawing.
[`getOrbitalBodyLabelSlot`](../src/stock/presets/OrbitalSystem/getOrbitalBodyLabelSlot.ts)
keeps intrinsic orbital text independent of frames.
[`getPosedOrbitalBodyLabelSlot`](../src/stock/presets/OrbitalSystem/getPosedOrbitalBodyLabelSlot.ts)
translates its baseline and optional available rectangle together at drawing
time. Orbital rotation and translation, plus existing Arrive transforms, remain
frame-driven after text layout. Preflight does not claim whole-loop canvas or
collision clearance from one sampled world position.

The legacy data flow presets also expose complete pure producers:
[`getSourceMergeTextSlots`](../src/stock/presets/SourceMerge/getSourceMergeTextSlots.ts),
[`getDataPipelineTextSlots`](../src/stock/presets/DataPipeline/getDataPipelineTextSlots.ts),
[`getSchemaMappingTextSlots`](../src/stock/presets/SchemaMapping/getSchemaMappingTextSlots.ts),
[`getPacketStreamTextSlots`](../src/stock/presets/PacketStream/getPacketStreamTextSlots.ts), and
[`getEventBusTextSlots`](../src/stock/presets/EventBus/getEventBusTextSlots.ts).
Their exported structural schemas keep character limits, strict objects,
collection bounds and booleans. The public standalone schemas retain all seventeen
historical Arial/Courier estimates. Theme-aware parsing enters the structural
schema directly and measures actual roles, named size steps, source faces,
transforms, tracking and numeric features.

| Preset        | Declared text slots                                                                                                                                                              | Shared geometry and roles                                                                                                                                                                                                                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SourceMerge   | `header.unifyTheInputs`, `sources.<index>.kind`, `sources.<index>.name`, `displayCopy.merge`, `destination.label`, `destination.detail`, `displayCopy.conceptualDataFlow`        | Pure source/destination layouts share card positions with drawing. Kinds use pill, names itemLabel, destination title/secondary, junction note, footer pill. Chip/panel outline clearance and junction neighbor bounds use current shape tokens. Historical widths40/127/194/194 remain independent of paint roles. |
| DataPipeline  | `header.dataPipeline`, `heading`, `stages.<index>.ordinal`, `stages.<index>.label`, `stages.<index>.detail`, `footer.input`, `footer.output`                                     | Stage x positions and pill/cardTitle/note baselines are shared with rendering. Panel and maximum visible active outline constrain each local stage region. Historical label/detail/heading widths152/152/832 remain at Arial22/15/32.                                                                               |
| SchemaMapping | `header.schemaMapping`, `sourceLabel`, `targetLabel`, `mappings.<index>.source`, `mappings.<index>.target`, `mappings.<index>.type`, `caption.differentNamesExplicitConnections` | Panel origins, row spacing and panelTitle/field/detail/note baselines are shared. Source, target and type keep distinct240/152/60 regions. Titles keep246px and respect the actual panel outline and divider.                                                                                                       |
| PacketStream  | `header.packetStream`, `heading`, `lanes.<index>.label`, `footer.produce`, `footer.transport`, `footer.receive`                                                                  | Heading uses title at named29 and lanes use field at namedmd, independent of historical Arial29/Courier16 references. Lane positions are shared. Footer regions stop at the midpoint to their neighbors.                                                                                                            |
| EventBus      | `heading`, `producers.<index>`, `producers.<index>.ordinal`, `subscribers.<index>`, `subscribers.<index>.ordinal`                                                                | Pure endpoint positioning supplies panel centers and itemLabel baselines. Detail ordinals use their authored named size outside the arriving card group. Heading keeps the650px Arial14 reference, names the100px Arial21 reference.                                                                                |

Packet, receipt, progress and check switches add paths/shapes rather than text.
All present strings remain declared across their opacity reveals and Arrive
transforms. Slots and available rectangles stay local to those unchanged groups;
preflight does not infer whole-loop canvas or collision clearance from a sampled
frame. SourceMerge, DataPipeline, SchemaMapping and EventBus reject generic text
whose relevant box geometry is rough until a verified shape envelope exists.
Classic rough paint is unchanged. Curated integration fixtures explicitly use
lineHeight1.5. JetBrains at the unchanged classic1.3 line height fails with
`line-overlap` rather than silently changing the authored theme.

The legacy code presets declare every painted string through
[`getCodeFocusTextSlots`](../src/stock/presets/CodeFocus/getCodeFocusTextSlots.ts),
[`getTerminalTypeTextSlots`](../src/stock/presets/TerminalType/getTerminalTypeTextSlots.ts), and
[`getScanLinesTextSlots`](../src/stock/presets/ScanLines/getScanLinesTextSlots.ts).
They retain all nine standalone classic budgets and use paired structural
schemas for themed validation. Code lines retain the joined 54 UTF16 limit.

| Preset       | Declared slots and shared drawing geometry                                                                                                                                                                                                                                         |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CodeFocus    | Static eyebrow/badge, window title, `lines.<index>.gutter`, joined `lines.<index>`, footer. Pure line layout shares token source ranges and highlight rectangles. Generic colored spans use one complete run, including NFC groups crossing token boundaries.                      |
| TerminalType | Static eyebrow, window title, prompt symbol, full command, `steps.<index>.text`, `steps.<index>.detail`, response. The prompt layout reveals complete original-source groups and measures the visible prefix for its caret. Classic keeps its original reveal and caret positions. |
| ScanLines    | Static eyebrow/badge, `fields.<index>`, inspect/verify labels. Row origins are shared. Field clearance uses the current panel outline, actual preceding/following separators and the first placeholder's round stroke cap. Shape switches remove no text.                          |

Generic text adjacent to rough code-window or scan geometry fails explicitly
until a verified clearance envelope exists. Generic type roles, tracking,
case expansion, figures and fallback sources stay identical in report and SVG.
Curated fixtures explicitly set lineHeight1.5. JetBrains with1.3 is rejected.

The legacy chart presets expose pure checked inventories through
`getBarRaceTextSlots`, `getLineTraceTextSlots`, and `getMetricCounterTextSlots`.
Paired structural schemas retain strict objects, character and collection limits,
rank uniqueness, aligned samples and the existing nonnegative numeric domains.
Standalone classic schemas retain all seven historical budgets. Generic slots
use actual scoped roles, sizes, tracking, numeric variants and source faces.

| Preset        | Complete text inventory and shared geometry                                                                                                                                                                                                              |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BarRace       | Static eyebrow/badge/heading, five ticks, each intrinsic row label and animated integer, optional legends, scale note and both period captions. Rank and bar-width poses translate the local slots and their available rectangles together after layout. |
| LineTrace     | Static eyebrow/badge/heading, five ticks, first/last sample numbers, primary legend, conditional reference legend and sample note. Trace reveal and paths keep their original frame geometry.                                                            |
| MetricCounter | Static eyebrow/badge, label, complete animated metric plus unit, sample-total badge and caption. The figure retains its authored 103px size and 624px classic budget. Generic measurement uses its actual resolved figure role.                          |

`getChartCounterRange({theme,from?,to,isBar?})` bounds the effective reveal and
travel curves by their Bezier control-point hulls (power easing stays in0..1).
Affine interpolation maps the progress interval. BarRace then uses all four
products with the entrance interval. This conservatively covers overlapping
ramps without sampling or retiming, including negative and above-target values.

`getCounterEnvelopeTexts({minimum?,maximum,hasNegativeZero?,unit?,grouped?,slot})`
derives at most six formatter witnesses for start-anchored signed integer
intervals containing zero, capped at seven digits. Nonfinite or unsafe ranges
fail explicitly under the canonical slot instead of being truncated.
`buildChartCounterText` supplies the same formatting to preflight and painting.
MetricCounter enables US grouping and appends the complete unit. BarRace keeps
its rounded integer format. Grouped locale formatting preserves negative zero;
plain String(-0) remains0. Negative authored inputs and numeric decimal precision
remain outside these schemas, while themed overshoot can produce signed states.

The witness builder uses bounded digit dynamic programming, not numeric-range
enumeration. For each sign, digit length and upper-bound tightness, it retains
minimum and maximum advance and each signed ink-edge extreme. Context-free
measured advances, explicit tracking and fixed separator positions make those
objectives closed under appending a digit or the constant complete unit.
Retaining minimum advance covers strongly negative tracking. Each witness uses
the actual formatter on an integer in the conservative interval. Unreachable
combinations of correlated motion phases may reserve extra space. Unsupported
source/style requests still fail measurement.

Single-line and fixed-size wrapped slots may declare `envelopeTexts`, a maximum of 64 legal strings under
one canonical slot identity. Generic layout validates the primary string and all
witnesses, returns the primary run for drawing, and exposes `envelope` containing
the union's line-box-coordinate bounds, ink bounds, width and height. The union
width is a static reservation across states, and may exceed any individual run's
width. Witness failures keep the primary field/role/slot identity. Classic ignores
this optional envelope. Wrapped witnesses retain the same size, wrapping, normalization, splitting and complete anchored rectangle checks as the primary run. Animated single-line counters declare `classicValidation`:
`{policy: "target", text}` measures the frozen target string with the existing
`classicReference`, while `{policy: "unbounded"}` keeps an unbudgeted classic
number free of a new width gate. MetricCounter uses its historical Arial103/624
target policy; BarRace numbers have no historical width budget. Neither policy
changes current `slot.text`, paint, finite local geometry or generic checks.
Callers
using middle/end anchors must derive anchored witnesses separately; this chart
witness builder explicitly rejects those anchors.

CoordinateQualityTriage and MapClusterUnfold also expose checked pure
`getCoordinateQualityTriageTextSlots` and `getMapClusterUnfoldTextSlots` producers.
Their drawing consumers use the same fixed-size normalized label slots and
actual local bounds. Triage declares every grid tick, source key, optional JSON
coordinate literal, plotted reference, moving key, outcome caption and complete
finite count range. Moving keys retain intrinsic layout and translate their
available bounds with their pose. Map clusters declare both heading states,
roster labels, optional exact LiteralDataText IDs, cluster captions/subtotals,
total and endpoint count badges. Literal IDs preserve raw source, casing,
whitespace markers and generated underline bounds.

Map stationary conditional badge slots use stable source indices. Exact endpoint
groups use the existing pure location aggregation. A stationary anchor reserves
counts from max(2, stationary members) through stationary members plus moving
candidates whose endpoint axis intervals contain that anchor. The bounded
interpolator cannot leave those intervals. Independent axis intervals can retain
unreachable correlated coincidences. These are conservative potential states,
not a claim that every reserved count paints. Impossible singleton anchors are
omitted. No frame sampling is used for this certificate.

The shared geospatial helpers reserve declared text neighbors using anchored
measured runs, complete finite envelopes and actual text/shape stroke outsets.
Smooth circle interiors use sufficient inscribed squares. Rough neighboring
shapes and uncertifiable mixed legacy text fail explicitly in generic profiles.
Native raw SVG counts keep their actual attribute policy: triage outcomes and
total inherit the body family/size/weight, while map badges inherit the body
family and use data size/weight. Neither paints role tracking, casing, numeric
features or text stroke. Their assembled slot role is authoritative for font
bindings; one tokenPath alone does not describe composite provenance. Fixed
source keys/references use the explicit data family/size/weight. Text primitive
keys/ticks retain their complete data role. Classic raw slots remain unbounded
and native markup is preserved.

ChoroplethClassBreaks, KernelDensitySpread and ProportionalSymbolArea also
expose checked pure producers. Choropleth declares comparison copy, every tile
label/value and both complete legends. Its intrinsic tile slots and available
rectangles translate together with the existing arrival pose. Area symbols
declare every ledger label/value, native site number, unit reference and optional
ratio. Native center numbers use the inherited body family with data size and
weight. A measured ink/advance rectangle must fit inside the circle's stroked
interior. The sufficient corner certificate can reject a style even if the
individual glyph outlines would fit. In the minimum fixture Figtree fits, while
Inter and JetBrains Mono fail that unchanged circle geometry.

Kernel declares all six fixed-size label slots, both native legend endpoints and
the body count. The radius primary string keeps `String(Number(value.toPrecision(3)))`.
Its certificate covers every precision-three rounded coefficient in every decimal
magnitude intersecting the actual conservative travel-easing hull. Each magnitude
has at most 901 coefficients, including its carry. Number performs the same
trailing-zero removal and decimal/exponent formatting as drawing. The bounded
candidate set is reduced with actual styled runs to minimum/maximum advance and signed bounds
extrema, plus any coverage failure, under the single `radii` identity. Full
magnitude bins can reserve unreachable formatted states. No frame sampling,
font resizing, new assets or private cache is involved.

The kernel consumer certificate admits only finite positive radius hulls in
`[1e-6, 1e21)`. A hull outside it, including a zero crossing, yields structured
`unsupported-numeric-domain` / `numeric-domain` diagnostics. This is a consumer
certificate limit, not missing glyph coverage. Positive overshoot inside that
domain remains supported. The Bezier control-point hull can conservatively
reject an actual curve whose radius would stay positive. Existing signed integer
counter envelopes are unchanged. Classic ignores both optional envelopes and
this domain limit and retains its original fixed-size wrapping and raw SVG
admission policy.

CoordinateFrameRegistration declares all painted text through the pure
[`getCoordinateFrameRegistrationTextSlots`](../src/stock/presets/CoordinateFrameRegistration/getCoordinateFrameRegistrationTextSlots.ts).
Its inventory includes context/before/after copy, both frame names and units,
source/target minimum/maximum/symbol axes, each landmark number/label/ID, and
conditional full-precision source/target coordinate pairs. Label tuples and raw
text consumers use the same declared origins, widths, fixed sizes and line
limits. Animation moves only the landmarks, so text layout is frame independent.

Wrapped slots may declare `availableBounds`, `unsupportedGeometry`, and
`unsupportedNeighbors`, like single-line slots. Generic checking positions every
line by its anchor and its baseline relative to the first line, unions actual
ink and advance bounds, and includes round-stroke clearance. Full wrapped
`slotContext` values explicitly opt in with `checked: true` and are checked against source, geometry, wrap flags, and
measurement-relevant role fields before drawing. Existing identity-only contexts
retain their behavior. These checks never shrink the authored size, and classic
wrapping ignores the additional generic rectangle and rough-geometry policy.
Registration intersects actual neighboring text ink with the canvas and grid
boundary. Shared ring/leader endpoints and circle radii also bound the ledger.
The effective travel easing control-point hull reserves the complete moving-dot
path, including stroke. This conservative swept rectangle does not assume that
x and y extremes occur together. `getChartMotionProgressBounds(theme, kind)`
exposes the existing reveal/travel hull policy without sampling or retiming.
Nearby rough grid/reference geometry fails explicitly. Raw axis and
landmark numbers retain their historically unbounded classic admission.

[`createStockTextLayoutContract`](../src/stock/contracts/stockTextLayout/createStockTextLayoutContract.ts)
keeps the typed producer paired with its structural schema. The public
`getSlots({input,theme,canvas})` accepts unknown input and structurally validates
it before invoking the producer, preserving type safety in heterogeneous
registries. The parser validates before calling this checked capability to
retain its field-specific error formatting. Supported stock structural schemas
are idempotent and have no transforms. A producer with a non-idempotent transform
must instead return parsed input and slots from one checked parse.

The [usage reference](stock-motion-library.md) documents transport
and configured examples. [Implementation evidence](motion-atlas/implementation-validation.md)
keeps source/test, sampled-pixel, playback and export evidence separate.

**2026-10-18 evidence update:** All 170 contracts/renderers are implemented. Completed historical 167-file MP4 and 166-poster evidence retains actual 498c/source 2ad identities. R67's isolated spatial-sampling correction is reported at e5aeb3e7c/source 38c12b84; changed-scene verification and R68 continuity are complete as recorded below; whole-branch review remains pending. See [implementation evidence](motion-atlas/implementation-validation.md).

## Historical delivered media and pending current-source verification: 2026-10-18

The [completed media record](motion-atlas/implementation-media-validation-498c717d.md) preserves 167 original decoded deliveries, 166 standalone posters, the separate HTTP preview, all retained findings and corrected custody/N6 prose at actual 498c/source 2ad identities. R67's isolated spatial-sampling correction is reported at e5aeb3e7c/source 38c12b84. R67 source/media verification and R68 complete unaffected-fixture continuity are now verified. Final whole-branch review remains pending; the dated final scoped record below supersedes earlier pending wording. No historical output is relabeled as latest. These documentation updates preserve prior approved contract wording, defaults, IDs, bindings and bounds.

## Final scoped source verification and evidence custody: 2026-10-18

R67 is closed at `e5aeb3e7cb83e23f12a9255df018e25a76cc8c0e`, stock source `38c12b84bbbe3ab14171946e12b702ceb0fe2e5805504015352b0f6bedf5fdb9`. Independent source review is spec compliant and quality approved with one deferred test-helper RO-RO Minor. The controller inspected 13 actual current images. Gallery playback covered 180 states, one wrap and zero errors. The fresh default MP4 passed the unchanged gate and independent silent H.264 1280x800/30fps/180-frame/six-second probe, completed 179 decoded callbacks and ended at six seconds with zero reported dropped frames. Dense current stills show 8/12/4; default holds show 2/5/3. No globally empty selection or schema widening was introduced.

R68 is satisfied: the strict three-file local diff and the complete 169-preset comparison retain 754 fixtures and 6,786 exact pre/post frame hashes. The full current 170-preset SVG harness passed. Unaffected outputs retain their actual historical source 2ad / HEAD 498c identities under this explicit versioned carry-forward. Only the changed preset's default MP4 is freshly rendered at source 38c. Finite screenshots and SVG equality do not establish uninterrupted pixels or fresh media for the other presets. All historical readability/transient concerns and the test-helper Minor remain for final whole-branch review, which is pending.

R69 keeps exact raw reports, callback/clock traces, session/capture material and full original-report envelopes ignored and in Downloads mirrors. Durable records retain compact per-preset/candidate outcomes, all findings/dispositions/narrative limits and source/configuration/media/report hashes with local evidence pointers. A fresh clone cannot inspect local pixels/session files directly. No original local evidence was deleted.

See [current scoped verification](motion-atlas/implementation-sampling-correction-controller-verification.json) and its linked compact continuity/delivery records.

## Continuity compositions

The `continuity` storyboard scene composes stock, native product, thesis and composite beats. `ContinuityComposite` keeps one full native product mounted beneath anchored floating SVG and seeded notation. `ContinuityCameraGraphic` samples diagram-only camera paths and isolated object flights. `StockGraphic` accepts `transparent` for ground-free compositing; its default remains opaque. These are reusable scene components; the ten films and thirteen atlas studies are examples. See [continuity compositions](continuity-compositions.md) for the API, film matrix, editorial guidance and evidence limits.

StockRect and StockBoxRoughnessContext supply seeded SVG box outlines to common panels and the explainer preset boxes. StockGraphic accepts optional boxRoughness, default 0. ContinuityBoxOutline applies the same independent treatment to editorial labels/tokens. See continuity-compositions.md for scope and defaults.

## Configurable cameras and continuity primitives

[Reusable motion components](reusable-motion.md) are exported from
`src/motion-components/index.ts`: vector camera, isolated SVG departure,
anchored product overlay, persistent shared element and Remotion scene
transition factory. These are the implementations used by the current films,
with five presets plus numeric speed, blur and easing controls. Temporal
sampling remains restricted to vector artwork. Native product boundaries use
single-instance CSS blur.
