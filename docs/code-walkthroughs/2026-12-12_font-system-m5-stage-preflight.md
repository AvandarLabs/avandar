# The text fit check that runs before a film renders now calls each scene's own layout functions

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>43</td><td>Insertions (+)</td><td>1,820</td></tr>
> <tr><td>Added</td><td>9</td><td>Deletions (-)</td><td>1,068</td></tr>
> <tr><td>Deleted</td><td>3</td><td>Net change</td><td>+752</td></tr>
> </table>

</small>

## 1. Purpose

A storyboard plan<sup>G16</sup> is a list of shots<sup>G24</sup>, and most shots draw a stage scene<sup>G27</sup>, a layout of text and graphics the producer draws itself: a heading over a metric card, a bar comparison, a tilted product window with a headline beside it, a race<sup>G18</sup> between two windows with a counter<sup>G19</sup> under each, or a screenshot with callouts. Before a film renders, `video validate`, `video preview`, `video render` and the Showcase<sup>G25</sup> gallery run a preflight<sup>G32</sup>, the text fit report, that names any stage text<sup>G28</sup> that cannot fit at a readable size under the film's theme<sup>G34</sup>. Until this change, that preflight, and a second pass inside the storyboard schema, checked stage text with copies of the numbers the scenes size their text with, so nothing kept a check in step with its scene: raising the scene heading's 32 px smallest size would have changed the drawing and left both checks alone. And under a Studio theme<sup>G30</sup>, one whose fonts the producer measures exactly, a race counter running to 100,000,000,000,000,000,000 with three decimals passed the preflight and was drawn at its full size, more than twice as wide as its window.

This change:

- Moves the code that sizes each scene's text into a layout module<sup>G11</sup> beside the scene, which both the scene and the preflight<sup>G32</sup> call (§4).
- Makes the preflight<sup>G32</sup> pick the metric card field to shorten with the card's own sizing code, instead of a copy of it (§5).
- Makes the preflight<sup>G32</sup> refuse a race counter<sup>G19</sup> too wide for its window under a Studio theme<sup>G30</sup>, and draws such a counter at its smallest size (§6).
- Stops the storyboard schema from checking stage text<sup>G28</sup>, so the preflight<sup>G32</sup> is the only check that stage text fits (§7).
- Adds tests that render each scene and run the preflight<sup>G32</sup> on the same shot<sup>G24</sup>, then change a size constant and expect both results to move (§8).

## 2. Background technical context

```text
apps/ava-video-producer/
├── scripts/video/validate.ts
├── scripts/showcase/ShowcaseFilms/
├── src/showcase/textFit/                         (changed)
├── src/storyboard/schema/storyboardSchema/       (changed)
├── src/scenes/SceneShell/SceneHeader/
│   ├── SceneHeader.tsx                           (changed)
│   └── SceneHeaderLayout.ts                      (new)
├── src/scenes/TiltedWindowScene/windowTilt.ts
└── src/scenes/layout/
    ├── TextLayout.ts                             (changed)
    └── GraphLayout.ts                            (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `validate` | The plan<sup>G16</sup> check behind `video validate`, which `video plan`, `video preview` and `video render` also run first. It runs the text fit report<sup>G32</sup> under the theme<sup>G34</sup> it is given, stops on any issue<sup>G9</sup>, then parses the plan with the storyboard schema bound to that theme. |
| `ShowcaseFilms` | Loads each film the Showcase<sup>G25</sup> gallery plays or exports. Before it returns a storyboard film, it runs the same two checks as `validate`. |
| `textFit` | The themed<sup>G34</sup> text fit report<sup>G32</sup>: it names the plan<sup>G16</sup> field of each piece of on-screen text that cannot fit under the theme it is drawn in. `getStoryboardTextFitReport` builds it, and the stage text<sup>G28</sup> checks are in `evaluateStageShotTextFit` and the `evaluate*Shot` functions it calls. |
| `storyboardSchema` | The Zod schema that parses a storyboard plan<sup>G16</sup>, with its cross-field rules in `validateStoryboard/`. `makeStoryboardSchemaFromOptions` binds it to a theme<sup>G34</sup> for the rules that depend on one. |
| `SceneHeader` | The heading band<sup>G7</sup>, a title over a kicker<sup>G10</sup>, at the top of a stage scene<sup>G27</sup>. `SceneShell`, the frame most stage scenes draw inside, renders it when the scene passes a title or kicker. |
| `SceneHeaderLayout` | Fits a scene title into the heading band<sup>G7</sup>, for both `SceneHeader` and the report<sup>G32</sup>'s heading check. It is one of seven new layout modules, each beside the scene whose text it fits (§4.2). |
| `windowTilt` | The tilted window scene's<sup>G35</sup> boxes as fractions of the canvas, among them `HEADLINE_BOX` for the headline column and `PAIR_BOXES` for a race's<sup>G18</sup> two windows. `TiltedWindowLayout` reads both. |
| `TextLayout` | Measures stage text<sup>G28</sup> and finds the largest size at which it fits a box. Every layout module<sup>G11</sup> measures its text through it. |
| `GraphLayout` | Positions the nodes, edges and edge labels of graph and flowchart scenes. Both scenes share it, so it lives in `src/scenes/layout/` rather than beside one scene. |

</small>

Paths in the prose are relative to `apps/ava-video-producer/`, the root of the tree above, and the label above each code excerpt gives the full path from the repository root.

## 3. Shape of the solution

This section is the mental model the strands below fill in. The stage preflight<sup>G32</sup> is the themed<sup>G34</sup> text fit report, `getStoryboardTextFitReport`. For each shot<sup>G24</sup> it works out the theme the shot is drawn in, the film's theme with the shot's own overrides, and the scene height<sup>G21</sup> left above the caption band<sup>G2</sup>, then runs one check per piece of stage text<sup>G28</sup> and records an issue<sup>G9</sup> with the field's path, such as `shots.0.props.title`, when a check throws. After this change every one of those checks except the title card's<sup>G36</sup> (§4.5) runs code the shot's scene also draws with: the same layout function<sup>G11</sup>, or, when the report names the metric card field to shorten, the card's own label and detail fits (§5). The functions live in one layout module beside each scene, such as `SceneHeaderLayout.ts` beside `SceneHeader.tsx`, and the report imports them. No scene imports the report.

![A 1600 by 1000 frame of a captioned film: a heading and two statement lines in the scene area, and below them a darker strip, ringed, holding the caption Avandar focuses on teams with limited resources.](2026-12-12_font-system-m5-stage-preflight-assets/caption-band.png)

> *A captioned film under Classic<sup>G3</sup>. The ringed strip is the caption band<sup>G2</sup>, and the scene draws in the 1600 by 840 area above it.*

```mermaid
%%{init: {'flowchart': {'rankSpacing': 30}}}%%
flowchart TD
  cli["video validate,<br/>video preview<br/>and the Showcase:<br/>run the text fit report,<br/>stop on any issue,<br/>then parse the plan<br/>with the schema<br/>built for the theme"]
  report["Themed text fit report:<br/>one check per<br/>stage text field,<br/>each check but<br/>the title card's<br/>a call to<br/>a scene layout function"]
  schema["Storyboard schema<br/>built for the theme:<br/>caption band height,<br/>the 1600 x 840 area<br/>product and continuity<br/>shots need,<br/>transition timing.<br/>No stage text check"]
  layouts["Layout modules<br/>beside each scene:<br/>pure functions that<br/>size the scene's text"]
  scenes["Stage scenes,<br/>drawn one per shot:<br/>size their text with<br/>the same functions"]
  text["TextLayout: measures text<br/>with the theme's face<br/>and picks the largest<br/>size that fits"]
  cli -->|"1. runs first"| report
  cli -->|"2. runs second"| schema
  report -->|"each check calls"| layouts
  scenes -->|"each drawing calls"| layouts
  layouts -->|"measure through"| text
```

> *After the change, the text fit report<sup>G32</sup> and the scenes call the same layout functions<sup>G11</sup>, and the storyboard schema no longer checks whether scene text fits<sup>G31</sup>.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Showcase<sup>G25</sup>** | The local web gallery that plays and exports the producer's films. |
> | **caption band<sup>G2</sup>** | The strip along the bottom of the frame that a plan<sup>G16</sup> with captions keeps for its narration captions. |

Before this change, the report<sup>G32</sup>'s checks and a second walk<sup>G39</sup> inside the schema both called restated copies of the scenes' arithmetic, kept in the schema's validator folder, while each scene sized its text with its own literals:

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 300}}}%%
flowchart TD
  cli["video validate,<br/>video preview<br/>and the Showcase"]
  report["Themed text fit report"]
  schema["Storyboard schema<br/>built for the theme"]
  walk["Stage walk inside the schema:<br/>checks every stage shot again,<br/>reports the first failure per shot"]
  copies["Validator copies of<br/>thirteen scene fits"]
  scenes["Stage scenes: their own literals"]
  text["TextLayout"]
  cli -->|"1. runs first"| report
  cli -->|"2. runs second"| schema
  schema -->|"runs when built<br/>for a theme"| walk
  report -->|"each check calls"| copies
  walk -->|"calls"| copies
  copies -->|"measure through"| text
  scenes -->|"measure through,<br/>with their own numbers"| text
```

> *Before the change, nothing tied a check's copied numbers to the scene they came from: the copies and the scenes reached `TextLayout` separately.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Showcase<sup>G25</sup>** | The local web gallery that plays and exports the producer's films. |
> | **calls** | The stage walk<sup>G39</sup> calls the same validator copies the report<sup>G32</sup>'s checks call. |
> | **TextLayout** | Measures text with the theme's<sup>G34</sup> face and picks the largest size that fits. |

The strands build on each other. §4 is the base: every scene's text fit<sup>G31</sup> moves into its scene's module. §5 and §6 are the two places where a moved fit gained a new function: §5 fits one metric card field alone, so the report<sup>G32</sup> can name the field to shorten with the same numbers as before, and §6 reports whether a race counter<sup>G19</sup> fits, the one change to what is drawn and refused. §7 deletes the schema's walk<sup>G39</sup>, which is safe because §4 left the report calling every fit the walk called. §8 is the tests that hold §4 to §6 in place.

## 4. Each check in the text fit report, except the title card's, runs the layout code its scene draws with

This strand is the structural change the rest of the branch depends on: each copy of a scene's sizing code in the old checks is replaced by a call into the layout code the scene itself runs.

### 4.1 Each layout function holds its text's box, font sizes and theme text style, so the scene and the text fit report pass only the shot's own values

Every module follows the shape of the scene heading's. The box and the smallest size are read from a constant object on every call, and the theme<sup>G34</sup> role<sup>G20</sup> is read from the text token group<sup>G33</sup> inside the function:

**File: `apps/ava-video-producer/src/scenes/SceneShell/SceneHeader/SceneHeaderLayout.ts`**

```typescript {1,11,14,15,17}
export const SCENE_TITLE_FIT = {
  ...
  minFontSize: 32,
};

function _fitTitle({
  title,
  width,
  text,
}: Readonly<{ ... }>): FittedTextLines {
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
```

`TextLayout.fitTextLines` tries sizes from `requested` down to `minimum` and returns the largest at which the lines fit the box, measured with a curated face's<sup>G5</sup> metrics or, under Classic<sup>G3</sup>, estimated. It throws "Text cannot fit legibly; shorten the copy or split it across scenes" when no size fits. The scene draws at the returned size, and the report<sup>G32</sup> runs the same call inside `runStageGeometryCheck`, which turns a throw into an issue<sup>G9</sup> at the plan<sup>G16</sup> field the check's `spec` names:

**File: `apps/ava-video-producer/src/scenes/SceneShell/SceneHeader/SceneHeader.tsx`**

```tsx {4}
export function SceneHeader({ ... }: Readonly<Props>): ReactNode {
  ...
  const titleSize = title
    ? SceneHeaderLayout.fitTitle({ title, width, text: tokens.text }).fontSize
    : heading.fontSize;
```

**File: `apps/ava-video-producer/src/showcase/textFit/evaluateStageShotTextFit.ts`**

```typescript {7-11,16,17}
function _evaluateHeadingIssues(
  options: Readonly<EvaluateStageShotOptions & { headingTitle?: string }>,
): FilmTextFitIssue[] {
  ...
  return runStageGeometryCheck({
    check: () => {
      SceneHeaderLayout.fitTitle({
        title: headingTitle,
        width: plan.width,
        text: theme.semantic.text,
      });
    },
    spec: {
      item,
      scopePath,
      slotId: "heading",
      fieldPath: ["shots", shotIndex, "props", "title"],
      ...
```

Neither caller knows the box or the smallest size, and neither passes the fit a role<sup>G20</sup>. A change to the box or the smallest size is a change to `SceneHeaderLayout.ts` alone, and it moves the drawing and the verdict together, which §8 tests by raising `SCENE_TITLE_FIT.minFontSize`. The title's role is still named outside the fit: `SceneHeader` reads `text.stage.sceneHeading` and `SceneTitle` draws the title in it, and the report<sup>G32</sup> records the same path as the issue's<sup>G9</sup> token<sup>G37</sup> path, so a change of role touches `SceneHeader`, `SceneHeaderLayout` and the report together. Four groups of these numbers are exported objects. `SCENE_TITLE_FIT` and `RACE_COUNTER_FIT` are new in this change, and nothing outside their layout modules reads them except the tests in §8, which override one field of each. `HEADLINE_BOX` and `PAIR_BOXES` in `windowTilt.ts` were exported already, and §8 also overrides `HEADLINE_BOX.width`. Every other number stays as the scene wrote it, a literal or a private constant such as `PANEL_GAP`, now inside the module both callers share.

### 4.2 Which layout function sizes and checks each piece of scene text

The table maps each piece of stage text<sup>G28</sup> to the function its scene and its check now share, and to the report<sup>G32</sup> slot and field an issue<sup>G9</sup> for it names. The letters point into the four figures after the table. Fields are relative to `shots.N`. Each module is a file in its scene's folder, such as `src/scenes/TiltedWindowScene/TiltedWindowLayout.ts`. `GraphLayout` and `MetricStackLayout` (§5) are in `src/scenes/layout/`.

| | Text on screen | Function the scene and its check both call | Report slot, at field |
| --- | --- | --- | --- |
| A | Scene heading | `SceneHeaderLayout.fitTitle` | `heading`, at `props.title` |
| B | Scene kicker<sup>G10</sup> | none: the kicker<sup>G10</sup> has no width check | none |
| C, D, E | Metric card label, value and detail | `MetricLayout.fitContent`; when that throws, the check alone calls `MetricLayout.fitCopyField`, which runs the same label and detail fits (§5) | `metric.label`, `metric.value`, `metric.detail`, at `props.label`, `props.value`, `props.detail` |
| F | Bar comparison hero figure<sup>G8</sup> | `BarComparisonLayout.getPanelColumns`, `getHeroTextFromPanel` and `fitHero` | `bar-comparison.panel.N`, at `props.panels.N.value` |
| G | Window headline | `TiltedWindowLayout.fitHeadline` | `tilted-window.headline.N`, at `props.headlines.N.lines` |
| H | Race counter<sup>G19</sup> | `TiltedWindowLayout.fitCounter` (§6) | `tilted-window.pair.N`, at `props.pair.N.counter` |
| I | Typography lines | `TypographyLayout.fitLines` | `typography.lines`, at `props.lines` |
| J | Brand lockup<sup>G1</sup> wordmark | `BrandLockupLayout.getGeometry`, glyph check<sup>G6</sup> only (§4.5) | `brand-lockup.wordmark`, at `props.wordmark` |
| K | Graph or flowchart edge label | `GraphLayout.getEdgeLabelWidth`, glyph check<sup>G6</sup> only (§4.5) | `graph.edge.N` or `flowchart.edge.N`, at `props.edges.N.label` or `props.connectors.N.label` |
| L | Media title | `MediaLayout.fitTitle` | `media.title`, at `props.title` |
| M | Media kicker<sup>G10</sup> | `MediaLayout.fitKicker` | `media.kicker`, at `props.kicker` |
| N | Media frame | `MediaLayout.getBounds` | none: the callout check (O) reads its width |
| O | Media callout label | `MediaLayout.fitCalloutPill` | `media.callout.<id>`, at `props.callouts.N.label` |

Graph and flowchart node boxes are not in the table because they needed no new layout function<sup>G11</sup>: the scene and its check already both called `GraphLayout.graphNodeRect`, which the check now calls directly instead of through the deleted copy module.

![A metric scene frame: the scene heading Rows ready to explore and its kicker above a card whose label reads Rows imported this week, whose value reads 18,240 and whose detail reads Fictional demonstration data](2026-12-12_font-system-m5-stage-preflight-assets/heading-and-metric-card.png)

> *A metric shot<sup>G24</sup> under Classic<sup>G3</sup>. The heading band<sup>G7</sup> above the card is drawn by `SceneHeader`, which the shared scene shell renders when a scene passes it a title or kicker<sup>G10</sup>.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The scene heading, from the shot's<sup>G24</sup> `title`. |
> | **B** | The scene kicker<sup>G10</sup>, from the shot's<sup>G24</sup> `kicker`. |
> | **C** | The metric card's label. |
> | **D** | The metric card's value, which counts up to its final number. |
> | **E** | The metric card's detail line. |

![Three frames: a bar comparison panel whose large figure reads 86 percent, a tilted window shot whose headline reads See where it lands, and a race between two windows whose counters read 9.4s and 11.7s](2026-12-12_font-system-m5-stage-preflight-assets/hero-headline-counter.png)

> *A bar comparison panel, a tilted window<sup>G35</sup> shot<sup>G24</sup>, and a race<sup>G18</sup> between two windows, each under Classic<sup>G3</sup>.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **F** | A bar comparison panel's hero figure<sup>G8</sup>: the panel's value, its precision and its unit. |
> | **G** | The window headline, in the column beside the tilted window<sup>G35</sup>. |
> | **H** | A race counter<sup>G19</sup>. It counts up under its window and, under a Studio theme<sup>G30</sup>, must fit the window's column, 41.2% of the canvas width. |

![Three frames: typography lines reading Model cases, visits and facilities together; a brand lockup whose wordmark reads Avandar beside the logo; and a graph edge whose label reads publishes](2026-12-12_font-system-m5-stage-preflight-assets/lines-wordmark-edge-label.png)

> *A typography shot<sup>G38</sup>, a brand lockup<sup>G1</sup> and a graph edge, each under Classic<sup>G3</sup>.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **I** | A typography shot's<sup>G38</sup> lines. |
> | **J** | The brand lockup's<sup>G1</sup> wordmark, sized from the logo's height. |
> | **K** | A graph edge's label, drawn in a pill whose width is the label's measured width plus 24 px. |

![A media shot: the title Explore the query results at the top left, the kicker Fictional demonstration data at the top right, a framed product screenshot below them, and a callout label reading Filter applied above a highlighted region of the screenshot](2026-12-12_font-system-m5-stage-preflight-assets/media-title-kicker-callout.png)

> *A media shot<sup>G13</sup> under Classic<sup>G3</sup>, rendered for this document from a one-shot<sup>G24</sup> plan<sup>G16</sup>, because no shipped storyboard has a media shot.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **L** | The media title. |
> | **M** | The media kicker<sup>G10</sup>. |
> | **N** | The media frame: the canvas inset by 24 px, starting 92 px down when a title or kicker<sup>G10</sup> is drawn. |
> | **O** | A callout's label, drawn in a pill above the region the callout highlights. |

### 4.3 Why moving each scene's text sizing into a layout function changes no drawn markup, apart from the race counter in §6

Each move of a scene's text sizing into its layout function<sup>G11</sup> is a behavior-preserving rewrite. Each shared function holds the expressions its scene held, with the same operators and operands in the same order and every `??` default in place, so every number it returns is computed exactly as before. A literal became a named field, with the same value, only inside `SCENE_TITLE_FIT` and `RACE_COUNTER_FIT`, the two new objects whose fields §8's tests override (§4.1): `width * 0.88` became `width * SCENE_TITLE_FIT.widthFraction` with `widthFraction: 0.88`. The checks gained the scenes' expressions, and, except for the race counter's<sup>G19</sup> check, which §6 changes, those agreed with the copies they replace: each copy restated its scene's call with the same numbers. Eight places are not textually identical, and each agrees for every plan<sup>G16</sup> the schema accepts:

- **The typography scene's default font size, 92 px, is now a default parameter instead of a `??` fallback.** `TypographyLayout.fitLines` declares `fontSize = 92`, where the scene wrote `input.fontSize ?? 92`. A default parameter applies to `undefined` and `??` also applies to `null`, but the schema's `fontSize` is an optional number, so a parsed shot<sup>G24</sup> never holds `null`.
- **The window headline's and the typography shot's<sup>G38</sup> layout functions<sup>G11</sup> fit a copy of the lines, where the scenes fitted the original arrays.** `fitHeadline` and `TypographyLayout.fitLines` pass `[...lines]`, a new array of the same strings, where `WindowHeadlines` passed `headline.lines` and `TypographyScene` passed `input.lines`. The fit only reads the array.
- **The media callout's layout function<sup>G11</sup> now computes the label's line height itself, instead of receiving it as a prop.** `useMediaSceneState` used to compute `caption.lineHeight ?? 1` and pass it down through `MediaFigure` to `MediaCallout` as `captionLineHeight`. `MediaLayout.fitCalloutPill` now computes the same expression from the same role<sup>G20</sup>, so the prop is gone from all three files.
- **The media frame's top now tests a `hasHeading` flag, where the scene tested the title and kicker<sup>G10</sup> directly.** `useMediaSceneState` passes `MediaLayout.getBounds` `hasHeading: Boolean(input.title || input.kicker)`, and `Boolean` of a value is true exactly when the value is truthy, so `getBounds` picks the same 92 px or 24 px top.
- **The report<sup>G32</sup>'s check of a bar comparison hero figure<sup>G8</sup> builds the panel's box from the panel width and the content area's height, where the scene passes its whole panel rectangle.** `BarPanel` passes its panel `rect`, which `BarPanelList` builds as `{ ...bounds, x: ..., width: panelWidth }`. The report passes `{ width: panelWidth, height: bounds.height }`. `fitHero` reads only `width` and `height`, and those are equal.
- **The report<sup>G32</sup>'s callout check reads the media frame's width.** It passes `MediaLayout.getBounds(...).width`, which is `plan.width - 48`, the literal its copy used.
- **`RaceCounter` now picks its font style with one test: whether `fitCounter` reports a font the producer measures exactly.** `RaceCounter` builds the curated font style only when `fitCounter` reports a curated face<sup>G5</sup>, and an empty style under Classic<sup>G3</sup>, as its early return for Classic and its final return did. Only the size changes, and only in the case §6 describes.
- **The report<sup>G32</sup>'s list of scene kinds<sup>G22</sup> that draw the heading band<sup>G7</sup> now names all twelve kinds.** A set of seven scene kinds, kept with the deleted copies, became a `matchLiteral` call in the report, an exhaustive match over all twelve kinds, that returns `true` for the same seven (`graph`, `flowchart`, `metric`, `typography`, `bar-comparison`, `brand-lockup`, `stock`), so a new scene kind fails the type check until someone classifies it.

The evidence that the argument holds: static markup rendered from every stage shot<sup>G27</sup> of every shipped storyboard (product shots<sup>G17</sup> and continuity shots<sup>G4</sup> aside), plus a synthetic plan<sup>G16</sup> of media shots<sup>G13</sup>, at several frames per shot<sup>G24</sup> under `classic`, `figtree-studio` and `inter-studio` (510 files), was byte identical before and after the change. The capture script is not in the repository. The tests in §8 are what guard the agreement from now on.

### 4.4 Layout functions look up their theme text styles by name, as the scenes did, so the tools that track theme reads see no change

A shared function<sup>G11</sup> takes the whole text token group<sup>G33</sup>, `text`, and spells out `text.stage.<role>` itself, rather than receiving a role<sup>G20</sup> object from its caller. Two tools depend on that spelling:

- **The test that every theme<sup>G34</sup> token<sup>G37</sup> is read by some drawing code still finds every text style a scene reads through a layout function<sup>G11</sup>.** The test (`scripts/videoTheme/__tests__/every-token-has-a-reader/`) decides that a token has a reader by finding its literal path, such as `text.stage.sceneHeading`, in stage source under `src/scenes`, and each shared function spells its paths in a module under `src/scenes`.
- **The record of which tokens<sup>G37</sup> a preview reads does not change, because each layout function<sup>G11</sup> reads the same text styles under the same conditions as its scene did.** The theme<sup>G34</sup> editor uses that record to show only the settings a preview used. It comes from a proxy around the tokens `useVideoTokens()` returns, and the proxy records a role's<sup>G20</sup> path when code reads the role. For example, `GraphLayout.getEdgeLabelWidth` reads `text.stage.sceneBody` only for a labelled edge, as `GraphEdgeView` did. `BarPanel` and `WindowHeadlines` read the theme through `useVideoTheme()`, which is not wrapped in the proxy, and pass `theme.semantic.text`, so their reads were not recorded before this change and are not recorded now.

### 4.5 The brand lockup wordmark and graph edge label checks still confirm only that the theme's font has every character

The brand lockup's<sup>G1</sup> wordmark and the graph edge labels had checks that measured the text and discarded the result, so they confirmed only that the curated face<sup>G5</sup> has every character. They now call the scene's own measurement, `BrandLockupLayout.getGeometry` and `GraphLayout.getEdgeLabelWidth`, and still discard the result: a missing character makes the measurement throw, the report<sup>G32</sup> names the field, and the scene would throw on the same character. Neither compares a width with the canvas, because that would refuse plans<sup>G16</sup> that render today. The title card<sup>G36</sup> has no layout to share: it styles its `name` and `kicker` in their roles<sup>G20</sup> and measures nothing, so its check keeps measuring each in its role, for characters only.

![A title card frame: the name Find a useful comparison in large type, a short rule, and the kicker Avandar Data Explorer · fictional data under it](2026-12-12_font-system-m5-stage-preflight-assets/title-card.png)

> *A title card<sup>G36</sup> under Classic<sup>G3</sup>, rendered for this document from a one-shot<sup>G24</sup> plan<sup>G16</sup>. Its text gets only a glyph check<sup>G6</sup>.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **P** | The title card's<sup>G36</sup> `name`, drawn in the `text.stage.title` role<sup>G20</sup>. |
> | **Q** | The title card's<sup>G36</sup> `kicker`, drawn in the `text.stage.kicker` role<sup>G20</sup>. |

## 5. To name the metric card field to shorten, the text fit report now calls the card's own fit at its smallest sizes instead of a copy

This strand builds on the metric card's move in §4. The card sizes its label, value and detail together as one stack<sup>G14</sup>, so when the stack cannot fit, the report<sup>G32</sup> has to decide which field to blame.

`MetricLayout`, the metric card's module from §4.2, picks the card's roles<sup>G20</sup> from the text token group<sup>G33</sup> and reaches the stack<sup>G14</sup> through `TextLayout.fitMetricContent` and `TextLayout.fitMetricCopyField`. The stack stays in `src/scenes/layout/`, where it was before this change, in a file that was `fitMetricStack.ts` and exported one function. With a second export it became `MetricStackLayout.ts`, exporting the object `MetricStackLayout`, like `TextLayout`, `GraphLayout` and `CaptionLayout` in that folder. `TextLayout.fitMetricCopyField` calls `MetricStackLayout.fitCopyField` with `TextLayout`'s own `fitTextLines` as its `fitLines` callback, as `TextLayout.fitMetricContent` already did for the whole stack.

**File: `apps/ava-video-producer/src/scenes/layout/MetricStackLayout.ts`**

```typescript {6,7,11,14}
function _fitCopyField(
  options: Readonly<FitMetricCopyFieldOptions & { fitLines: FitLinesCallback }>,
): FittedTextLines | undefined {
  const copyOptions = {
    ...options,
    step: METRIC_STEPS[METRIC_STEPS.length - 1],
    contentWidth: _buildMetricContentWidth(options.width),
  };
  return matchLiteral(options.field, {
    label: () => {
      return _fitMetricLabel(copyOptions);
    },
    detail: () => {
      return _fitMetricDetail(copyOptions);
    },
  });
}
```

`MetricStackLayout.fitContent` tries 25 steps, from step 0 with the largest sizes to step 24 with the smallest, and throws when no step fits. At step `s` the label asks for `round(42 + (28 - 42) * s / 24)` px with a 28 px floor, and the detail for `round(28 + (20 - 28) * s / 24)` px with a 20 px floor, inside a content width of the card width minus 80 px of padding on each side and 2 px more. When the stack<sup>G14</sup> throws, the report<sup>G32</sup> fits the label alone and the detail alone at step 24, the most lenient step, and names each that cannot fit even there. When both fit alone, the value is to blame, and the report names `props.value`.

The report<sup>G32</sup> used to do this with copies of step 24: a label at 28 px with a 28 px floor and a detail at 20 px with a 20 px floor, in `bounds.width - 162`. `fitCopyField` computes the same numbers from the stack<sup>G14</sup>'s own definitions: step 24 gives `round(42 - 14) = 28` and `round(28 - 8) = 20`, and `width - 80 * 2 - 2` is `width - 162`. It reaches the same box heights (106 and 110 px), line heights (1.22 and 1.3) and roles<sup>G20</sup> (`text.stage.caption` for the label, `text.stage.sceneBody` for the detail) through the same two helpers the stack runs, `_fitMetricLabel` and `_fitMetricDetail`. Inside the stack those two still run in the same order, in the same `try`, so the stack's own result is unchanged. Unlike the stack, `fitCopyField` lets the throw through, because the report needs it.

## 6. Under a Studio theme, the text fit report now refuses a race counter too wide for its window

This strand is the one change to what is drawn. It builds on `TiltedWindowLayout`, the tilted window<sup>G35</sup>'s module from §4.

### 6.1 The scene sizes a race counter so the widest value it counts through fits its window's column, and falls back to its smallest size when none fits

A race counter<sup>G19</sup> (H in §4.2) counts from `from` to `to` over its frames, so its fit has to hold the widest value it will show, not just the final one.

#### The Problem

Under a curated face<sup>G5</sup>, the scene already fitted the counter<sup>G19</sup>'s whole range into its column, trying sizes from its target down to its smallest. When no size fit, it fell back to the target size, its largest. The old check measured the range at the target size and never compared it with the column. So a counter too wide for its column at every size was drawn at its largest size, past its window, and the plan<sup>G16</sup> was accepted.

#### The Solution

**File: `apps/ava-video-producer/src/scenes/TiltedWindowScene/TiltedWindowLayout.ts`**

```typescript {3,7,8,10-12,17}
function _fitCounter({ ... }: Readonly<CounterFitOptions>): { ... } {
  const role = text.stage.windowHeadline;
  const targetSize = height * RACE_COUNTER_FIT.heightFraction;
  const isCurated = Boolean(
    TextLayout.measureTextRun({ text: "0", fontSize: targetSize, role }),
  );
  if (!isCurated) {
    return { fontSize: targetSize, isCurated: false, fits: true };
  }
  const minFontSize = Math.max(
    RACE_COUNTER_FIT.minFontSize,
    Math.floor(targetSize * RACE_COUNTER_FIT.minSizeFraction),
  );
  const fitted = TextLayout.fitCounterRange({ ... });
  return fitted
    ? { fontSize: fitted.fontSize, isCurated: true, fits: true }
    : { fontSize: minFontSize, isCurated: true, fits: false };
}
```

The target is a tenth of the scene height<sup>G21</sup>. `measureTextRun` returns a measurement only for a curated face<sup>G5</sup>, so a Classic<sup>G3</sup> counter<sup>G19</sup> is never fitted. Under a curated face, `fitCounterRange` tries each whole size from the target down to the smallest, `max(24, floor(target / 2))`, and keeps the first at which the widest value in the range fits the counter's column, `PAIR_BOXES[side].width` of the canvas width (41.2%). When no size fits, the function now falls back to the smallest size and reports `fits: false`, which the report<sup>G32</sup>'s check in §6.2 turns into a refusal.

On a 1600 by 1000 plan<sup>G16</sup> with captions off, the target is 100 px, the smallest size 50 px and the column 659.2 px:

| Left counter, under Inter | Widest value in the range | Drawn at | Report |
| --- | --- | --- | --- |
| `to: 10` | `10.0` | 100 px, the target | no issue<sup>G9</sup> |
| `to: 1234567890`, `precision: 1` | `1,044,444,444.4`, 403.6 px wide at 50 px | 81 px | no issue<sup>G9</sup> |
| `to: 1e20`, `precision: 3` | `444,444,444,444,444,444,444.444`, 880.8 px wide at 50 px | 50 px, the smallest; 100 px before this change | refused at `shots.0.props.pair.0.counter` |

The widest value is not always one the counter<sup>G19</sup> shows. `getCounterRangeCandidates` builds candidate strings for each number of digits the range reaches, using the face's widest digit wherever the range allows, and `getCounterRangeEnvelope` measures them and keeps the widest. In the third row the range, scaled by its decimals, passes the largest integer a JavaScript number holds exactly, so the candidates are `from` and `to` and the same two strings with every digit replaced by the widest digit: `444,444,444,444,444,444,444.444` is wider than any value that counter reaches. Under Classic<sup>G3</sup> the third counter is drawn at 100 px and accepted, as before.

### 6.2 The text fit report names the counter's own plan field when the counter does not fit

The report<sup>G32</sup>'s check turns the `fits: false` result from §6.1 into an issue<sup>G9</sup>:

**File: `apps/ava-video-producer/src/showcase/textFit/evaluateBarOrWindowShot.ts`**

```typescript {5,8,9,15,16}
function _evaluateTiltedPairs(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  ...
  return (shot.props.pair ?? []).flatMap((column, columnIndex) => {
    return runStageGeometryCheck({
      check: () => {
        assert(
          TiltedWindowLayout.fitCounter({
            counter: column.counter,
            side: columnIndex,
            width: plan.width,
            height: sceneHeight,
            text: theme.semantic.text,
          }).fits,
          "Counter cannot fit legibly in its window; shorten the range, reduce the precision or shorten the unit",
        );
      },
```

The report<sup>G32</sup> issue<sup>G9</sup> keeps the slot<sup>G26</sup>, field and token<sup>G37</sup> path the old check used (`tilted-window.pair.N`, `shots.N.props.pair.N.counter`, `text.stage.windowHeadline`). The old check only measured the range at the target size and never compared it with the column, so it could fail only on a character the face lacks. That failure is kept: `fitCounterRange` measures through `getCounterRangeEnvelope`, which throws on a missing character, and the issue then carries that error instead of the message above. The scene and the report call `fitCounter` with the same column index, canvas width and scene height<sup>G21</sup>, so under a Studio theme<sup>G30</sup>, a counter<sup>G19</sup> the report accepts is drawn inside its column, at or above its smallest size. Under Classic<sup>G3</sup> the report accepts every counter, as before.

### 6.3 The text fit report checks both race counters even when the shot's layout draws a single window

The check runs over `shot.props.pair` whatever the shot's<sup>G24</sup> `layout`, as the old glyph check<sup>G6</sup> did. The schema rejects a `pair` layout without pair columns<sup>G15</sup>, but not pair columns on a single-window shot, and `TiltedWindowScene` draws the pair only when `layout` is `"pair"`. So a pair left on a single-window shot is checked, and can now be refused, though it is never drawn. Skipping the pair columns a shot does not draw would mean reading `layout` in the check, which the old check never did. §12 asks whether it should.

## 7. The storyboard schema no longer checks whether scene text fits

This strand deletes the walk<sup>G39</sup>, the schema's second pass over the stage text<sup>G28</sup> of every shot<sup>G24</sup>. It depends on §4: the schema's walk called the same validator copies as the report<sup>G32</sup>, so it could be deleted once the report called every scene's own fit.

`validateStoryboardShot` called `validateStageShotGeometry` for every shot<sup>G24</sup> whenever the schema was bound to a theme<sup>G34</sup>, and that function walked<sup>G39</sup> nine scene kinds<sup>G22</sup> through `StageSceneGeometryValidation` and `StageMediaGeometryValidation` and turned the first throw into one schema error, `"<shot id>: <message>"`, with no field. All three files are deleted. The schema bound to a theme<sup>G23</sup> keeps every rule that depends on the theme and is not text fit<sup>G31</sup>: the rule that the caption band<sup>G2</sup> leaves at least 640 px of scene height<sup>G21</sup> above it, the rule that `avandar` and `continuity` shots need a 1600 by 840 scene area, and the rule that the last column of a stepped column wipe starts before its transition ends, with the theme's column stagger.

No production caller loses a check. The only two non-test callers that bind a theme<sup>G34</sup> run the report<sup>G32</sup> first and stop on any issue<sup>G9</sup>:

**File: `apps/ava-video-producer/scripts/video/validate.ts`**

```typescript {4,5,12,17}
export async function validate({
  ...
}: Readonly<ValidatePlanOptions>): Promise<FilmTextFitReport> {
  const report = assertTextFitReport(
    getStoryboardTextFitReport({
      frameCoverage: "all",
      plan,
      theme,
      showCaptions,
    }),
  );
  makeStoryboardSchemaFromOptions({
    themeSource: VideoThemeSnapshots.toSource({
      snapshot: theme,
      overrideIds: [plan.id],
    }),
  }).parse(plan);
```

`ShowcaseFilms` does the same for Showcase<sup>G25</sup> films. So in production the walk<sup>G39</sup> could only repeat a verdict the report<sup>G32</sup> had already given, after resolving the shot's<sup>G24</sup> theme<sup>G34</sup> by a route of its own. A future caller that parses with a theme and skips the report gets no stage text<sup>G28</sup> check, and the docstrings of `makeStoryboardSchemaFromOptions` and `parseStoryboard` now say so. Three tests relied on the walk: the refusals of a window headline wider than its column, an overlong heading on a stock shot<sup>G29</sup>, and a bar comparison hero figure<sup>G8</sup> under too tight a line height. They moved to `stageAttribution.integration.test.ts`, where they run the report and assert the field (`shots.0.props.headlines.0.lines`, `shots.0.props.title`, `shots.0.props.panels.0.value`) rather than the shot id. A new test asserts that a themed parse<sup>G23</sup> accepts a plan<sup>G16</sup> whose only fault is an overlong heading.

## 8. New tests fail when a scene and the text fit report's check of its text stop calling the same layout function

This strand is what keeps §4 to §6 true after this branch. The new suite, `stage-preflight-follows-scene-layout`, sits in `src/__tests__/` because it imports both the scenes and the report<sup>G32</sup>. Each case builds a one-shot<sup>G24</sup> plan<sup>G16</sup>, runs the report under a theme<sup>G34</sup>, renders the same shot through `ShotView`, the component that draws a shot with its scene, under the same theme, and compares.

**File: `apps/ava-video-producer/src/__tests__/stage-preflight-follows-scene-layout/stage-preflight-follows-scene-layout.integration.test.tsx`**

```tsx {4,5,9,10}
AGREEMENT_ROWS.forEach((row) => {
  test(`a fitting ${row.fit} passes the report and draws`, () => {
    const check = { shot: row.fitting, theme: row.theme };
    assert.equal(_getReportFields(check).includes(row.field), false);
    assert.equal(_getRenderError(check), undefined);
  });
  test(`a failing ${row.fit} is refused at ${row.field} and does not draw`, () => {
    const check = { shot: row.failing, theme: row.theme };
    assert.equal(_getReportFields(check).includes(row.field), true);
    assert.match(_getRenderError(check) ?? "", CANNOT_DRAW);
  });
});
```

The thirteen rows cover every fit in the table in §4.2 that refuses by throwing: the heading, the bar hero<sup>G8</sup>, typography lines at `size: "display"` and at `size: "caption"`, the media title, kicker<sup>G10</sup> and callout, the window headline, the metric value, label and detail, and the two glyph-only<sup>G6</sup> checks, which fail on U+2603 (a snowman), a character the Figtree Studio face lacks. Each row asserts its expected verdict as well as the agreement, so a "failing" input that happens to fit fails the test instead of passing it.

Agreement at fixed inputs does not prove that a check calls the scene's function: a copy with the same numbers agrees too. Three more tests do, by changing a constant the scene reads and requiring both verdicts to move. Raising `SCENE_TITLE_FIT.minFontSize` above the size a long heading fits at makes the report<sup>G32</sup> refuse it and the render throw. Narrowing `HEADLINE_BOX.width` does the same for a window headline. Raising `RACE_COUNTER_FIT.minFontSize` above a counter<sup>G19</sup>'s fitted size makes the report refuse it and the scene draw it at the new minimum. A check or a scene that kept its own copy of the constant would leave one verdict where it was.

The tests assign the new value and restore the old one in `context.after`. Node 24's `context.mock.property` does this too, but the installed `@types/node` 22 does not declare it, so it fails the type check. Module mocks would need an experimental Node flag the suite does not pass.

Elsewhere, `stageAttribution.integration.test.ts` pins the counter<sup>G19</sup>'s issue<sup>G9</sup> under Inter and its absence under Classic<sup>G3</sup>, `themedStageValidation.integration.test.ts` renders a counter no size fits at 50 px, and `themedTextPreflight.integration.test.ts` drives `validate()` with the `inter-studio` theme<sup>G34</sup>, which rejects the overlong heading at `shots.0.props.title` and the counter at `shots.0.props.pair.0.counter`. The counter's `validate()` test fails at the base revision, whose preflight<sup>G32</sup> accepts the counter.

## 9. Interface changes

The visible change is a new preflight<sup>G32</sup> refusal. Previewing a plan<sup>G16</sup> whose left counter<sup>G19</sup> runs to `1e20` with three decimals under the Inter Studio theme<sup>G30</sup> now stops before any frame renders:

```text
$ pnpm video preview <plan>.json --theme inter-studio
...
m5-counter-built-to-fail: shots.0.props.pair.0.counter (tilted-window.pair.0, text.stage.windowHeadline): Counter cannot fit legibly in its window; shorten the range, reduce the precision or shorten the unit
```

The scene now draws such a counter<sup>G19</sup> at its smallest size instead of its target size. No capture shows that drawing: no producer command and no Showcase<sup>G25</sup> preview draws a plan<sup>G16</sup> the preflight<sup>G32</sup> refuses, and the scene test in §8 renders that counter only to HTML markup, not to a frame. This wireframe of the final value's width against its column stands in for it:

```text
Left race counter, 1600 x 1000 plan, Inter Studio theme, to 1e20 with 3 decimals.
Each # is about 44 px of width. The column is PAIR_BOXES[0], 41.2% of the canvas.

column  |###############|                          659 px
before  |#######################################|  1,723 px, drawn at 100 px: accepted
now     |####################|                     861 px, drawn at 50 px: refused
```

No other drawing changes. Every Classic<sup>G3</sup> and Studio frame of the shipped storyboards renders the same markup as before (§4.3).

## 10. Decisions

- **The text fit report<sup>G32</sup> becomes the only check that scene text fits<sup>G31</sup>, and the storyboard schema stops checking it even when built for a theme<sup>G34</sup>.** The alternative was keeping both walks<sup>G39</sup>. Both production callers run the report before parsing, so the schema's walk could only repeat the report's verdict, without a field. A caller that parses with a theme and never runs the report would reverse this.
- **Nothing replaces the schema's text check for code that parses a plan<sup>G16</sup> with a theme<sup>G34</sup> without running the text fit report<sup>G32</sup> first.** The alternative was a `parseStoryboard` variant that also runs the report. No production caller does that, and the three tests that did now run the report and assert fields. A new production caller of that shape would reverse it.
- **Each scene's text sizing lives in a layout module<sup>G11</sup> in the scene's own folder, not in the shared `src/scenes/layout/` folder.** This keeps each constant next to the drawing that uses it, as `BarComparisonMotion` and `WindowMotion` already do for motion. A fit that several scenes share would belong in `src/scenes/layout/`, as `GraphLayout` does for graphs and flowcharts. The metric stack<sup>G14</sup> stays in `src/scenes/layout/`, where it was before this change, reached through `TextLayout`.
- **Each layout function<sup>G11</sup> looks up its theme<sup>G34</sup> text styles by name itself, instead of receiving them from the scene or the report<sup>G32</sup>.** Passing roles<sup>G20</sup> would have left the field-to-role mapping restated at every caller, so a scene and its check could measure one field in two roles. The token<sup>G37</sup> reader audit and the usage proxy (§4.4) do not decide it: a scene that passed a role would still spell and read the role's path. A scene that needed the same fit in a role of its own choosing would reverse it.
- **`BarPanel` and `WindowHeadlines` pass their layout functions<sup>G11</sup> the text styles from `useVideoTheme()`, which is not wrapped in the proxy that records the tokens<sup>G37</sup> a preview reads, instead of the proxied `tokens.text` the other scenes pass.** Passing `tokens.text` would add `text.stage.heroFigure` to the record of tokens a bar comparison shot<sup>G24</sup> reads, and `text.stage.windowHeadline` to that of a single-window tilted window<sup>G35</sup> shot, entries the theme<sup>G34</sup> editor did not list before, because those scenes read both roles<sup>G20</sup> through `useVideoTheme()`. A decision that the editor should list those roles for those shots would reverse it.
- **The wordmark and edge label checks now call the scene's own measurement but, like the title card's<sup>G36</sup> check, still confirm only that the font has every character.** The alternatives were keeping the restated measurements, deleting the glyph checks<sup>G6</sup>, and adding width refusals. A width refusal would reject plans<sup>G16</sup> that render today, and deleting the glyph checks would lose the missing-character errors the attribution and agreement tests (§8) pin. A decision to enforce widths for these fields would reverse it.
- **To name the metric card field to shorten, the report<sup>G32</sup> calls the card's own fit at its smallest sizes.** The alternative was leaving the two copies, which restate the stack<sup>G14</sup>'s step 24. A diagnosis that needs a different step than the stack's last would reverse it.
- **The report<sup>G32</sup> refuses a race counter<sup>G19</sup> too wide for its window only under a Studio theme<sup>G30</sup>, the scene draws such a counter at its smallest size rather than throwing, and the report checks both race counters whatever the shot's<sup>G24</sup> layout.** The alternatives were refusing under Classic<sup>G3</sup>, which would change verdicts Classic films rely on, and having the scene throw like the metric stack<sup>G14</sup>, which would stop renders of plans<sup>G16</sup> that skip the preflight. Checking every pair column<sup>G15</sup> keeps the old check's scope and needs no rule about layouts; §6.3 describes its cost. Evidence that Classic films need their counters fitted, or that authors keep a `pair` on single-window shots, would reopen the Classic or the scope part.
- **The tests show that the report<sup>G32</sup> and the scene share a layout function<sup>G11</sup> by changing a size constant the function reads and checking that both results move.** Mocking each shared function was rejected because it needs an experimental Node flag the suite does not pass. An agreement table alone was rejected because a copy with the same numbers would pass it. Overriding through `context.mock.property` was rejected because the installed `@types/node` 22 does not declare it, so the tests assign the value and restore it in `context.after`. Only constants the scene reads on every call are objects, so no indirection exists for the test alone. A constant the scene stopped reading on every call, which an override could no longer reach, would call for mocking that one shared function instead.
- **The report<sup>G32</sup>'s list of scene kinds<sup>G22</sup> that draw the heading band<sup>G7</sup> moved out of the schema's deleted validator copies into the report, as a match that must name every scene kind.** The alternative was deriving it from the schema, which cannot supply it: a `media` shot<sup>G24</sup> has a `title` and a `kicker` too, but draws them in its own header (L and M in §4.2), not in the shared heading band. The match is exhaustive so that a new scene kind fails the type check until someone classifies it. A schema field that recorded which scene kinds draw the heading band would let the list come from the schema instead.

## 11. Deliberately not handled

- **Some scene text has no width check, before and after this change.** Glyph checks<sup>G6</sup> only: the title card's<sup>G36</sup> `name` and `kicker`, the brand lockup's<sup>G1</sup> `wordmark`, and graph and flowchart edge labels. No check, by plan<sup>G16</sup> field: the heading band's<sup>G7</sup> `kicker` (B in §4.2); bar comparison `panels.N.caption`, the labels and values in `panels.N.rows`, and `footnote`; tilted window<sup>G35</sup> `pair.N.label`, `pair.N.stat`, `badge` and `footnote`; brand lockup `cta`; and the editorial text of continuity shots<sup>G4</sup>. `docs/scene-api.md` lists them.
- **`pnpm video validate` rejects `--theme`, though `docs/video-pipeline.md` documents it.** The producer wrapper (`scripts/runProducerCommand/CommandSchemas.mjs`) accepts `--theme` only for `preview` and `render`, so `pnpm video validate <plan> --theme <id>` stops with `Unknown option: --theme.`. `video preview` runs the same validation first.
- **The report<sup>G32</sup> checks no stage text<sup>G28</sup> on a canvas narrower than 960 px or a scene shorter than 640 px, as before.** The schema refuses both sizes, so every plan<sup>G16</sup> that validates has its stage text checked.
- **How a race counter<sup>G19</sup> finds the widest value in its range is unchanged.** `getCounterRangeCandidates` and `getCounterRangeEnvelope` are not part of this change.

## 12. Open questions

1. Should the counter<sup>G19</sup> check follow the scene and skip pair columns<sup>G15</sup> on a shot<sup>G24</sup> whose `layout` is not `"pair"` (§6.3), or keep checking every pair column, so that a leftover `pair` can refuse a plan<sup>G16</sup> that never draws it?
2. Should the markup capture that backs the parity claim in §4.3 be committed, so a reviewer can rerun it?

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. From a fresh checkout, run `pnpm install` at the repository root, then work from `apps/ava-video-producer`. `node --version` must print `v24.x`, as `.nvmrc` pins; otherwise run `nvm use` at the repository root. No database is involved.
2. Run the agreement suite. All 31 tests pass: 26 for the 13 rows, two constant overrides and three race counter<sup>G19</sup> cases.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/__tests__/stage-preflight-follows-scene-layout/stage-preflight-follows-scene-layout.integration.test.tsx
   ```

3. Run the report<sup>G32</sup> attribution tests: the counter<sup>G19</sup> refused under Inter and not under Classic<sup>G3</sup>, and the window headline, stock heading and bar hero<sup>G8</sup> tests moved from the schema tests.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/showcase/textFit/__tests__/stageAttribution.integration.test.ts
   ```

4. Run the themed<sup>G34</sup> schema and rendering tests: a themed parse<sup>G23</sup> accepts an overlong heading, and a counter<sup>G19</sup> no size fits is drawn at 50 px in a 1000 px scene.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/scenes/layout/__tests__/themedStageValidation.integration.test.ts
   ```

5. Run the `validate()` tests: under `inter-studio`, an overlong heading is rejected at `shots.0.props.title` and the counter<sup>G19</sup> at `shots.0.props.pair.0.counter`.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/video/__tests__/themedTextPreflight.integration.test.ts
   ```

6. Save this plan<sup>G16</sup> as `/tmp/m5-counter.json`, outside the repository. Its two window images are the ones `storyboards/vocabulary/racing-pair.json` uses, so the plan also passes the check that every asset exists under `public/`:

   ```json
   {"version":1,"title":"M5 counter","description":"A counter no size fits.","sourceNotes":["Synthetic review plan"],"purpose":"standalone","fps":30,"width":1600,"height":1000,"delivery":{"width":1600,"height":1000},"captions":false,"narration":[],"id":"m5-counter-built-to-fail","shots":[{"durationInFrames":90,"transitionInFrames":0,"id":"shot-pair","scene":"tilted-window","props":{"layout":"pair","pair":[{"label":"Left","window":{"kind":"image","src":"avandar/screens/import-import-preview.png"},"counter":{"from":0,"startFrame":0,"endFrame":30,"to":100000000000000000000,"precision":3}},{"label":"Right","window":{"kind":"image","src":"avandar/screens/import-import-saved.png"},"counter":{"from":0,"startFrame":0,"endFrame":30,"to":20}}]}}]}
   ```

7. Preview it under the Inter Studio theme<sup>G30</sup>. The preview runs the same validation as `video validate` before rendering anything. It needs the Remotion licence key pair in `.env.video-producer.local` at the repository root, whose keys `.env.video-producer.example` lists. The producer's licence guard<sup>G12</sup> copies that file into the app before the command runs.

   ```sh
   pnpm video preview /tmp/m5-counter.json --theme inter-studio
   ```

   - **Before this change:** the plan<sup>G16</sup> passed validation and the counter<sup>G19</sup> was drawn at 100 px, past its window.
   - **Now:** the command exits 1 before rendering and prints:

     ```text
     m5-counter-built-to-fail: shots.0.props.pair.0.counter (tilted-window.pair.0, text.stage.windowHeadline): Counter cannot fit legibly in its window; shorten the range, reduce the precision or shorten the unit
     ```

8. In the same plan<sup>G16</sup>, change `id` to `m5-heading-built-to-fail` and replace the shot's<sup>G24</sup> `scene` and `props` with a typography shot<sup>G38</sup> whose title is 70 `W` characters:

   ```text
   "scene":"typography","props":{"title":"WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW","lines":["Hello world"]}
   ```

   Run the step 7 command again. It exits 1 with the same line before and after this change:

   ```text
   m5-heading-built-to-fail: shots.0.props.title (heading, text.stage.sceneHeading): Text cannot fit legibly; shorten the copy or split it across scenes
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Brand lockup | A scene kind<sup>G22</sup> (`brand-lockup`) that shows the logo with the brand's name set in type beside it, the wordmark, and optional call-to-action lines (J in §4.2). The wordmark's size comes from the logo's height. |
| **G2** Caption band | The strip along the bottom of the frame that a plan<sup>G16</sup> with captions keeps for its narration captions. Its height comes from the captions and the theme's<sup>G34</sup> caption style, and scenes draw only in the height left above it. |
| **G3** Classic | The default theme<sup>G34</sup>, `classic`. Its stage text<sup>G28</sup> uses the older Figtree font, which has no curated measurements, so the producer estimates text widths from per-character widths instead of measuring them. |
| **G4** Continuity shot | A shot<sup>G24</sup> (`continuity`) made of up to twelve timed beats of editorial graphics and product screens. The text fit report<sup>G32</sup> checks the motion graphics in its beats with checks this change does not touch, and does not check its editorial text. |
| **G5** Curated face | A font the producer ships with measurements of every character it can draw: Figtree Studio, Inter or JetBrains Mono. Text in a curated face is measured exactly, and text holding a character the face lacks cannot be measured, so its check fails. |
| **G6** Glyph check (glyph-only) | A check that measures a piece of text only to confirm that the theme's<sup>G34</sup> font has every character in it, and never compares the text's width with the space it is drawn in. The title card's<sup>G36</sup> text, the brand lockup's<sup>G1</sup> wordmark and graph edge labels get only this check. |
| **G7** Heading band (shared heading) | The band at the top of most stage scenes<sup>G27</sup> that shows the shot's<sup>G24</sup> `title` with its kicker<sup>G10</sup> under it (A and B in §4.2), drawn by `SceneHeader`. Media shots<sup>G13</sup>, tilted window<sup>G35</sup> shots and title cards<sup>G36</sup> do not draw it. |
| **G8** Hero figure (bar hero) | The large number at the top of a bar comparison panel: the panel's value at its number of decimals, then its unit (F in §4.2). |
| **G9** Issue | One entry in the text fit report<sup>G32</sup> for a piece of text that cannot fit or cannot be measured. It names the plan<sup>G16</sup> field, the slot<sup>G26</sup>, the token<sup>G37</sup> path of the text's role<sup>G20</sup> and the error message, and `video validate` prints each issue as one line and stops. |
| **G10** Kicker | A short line of supporting text that goes with a title: under the title in the heading band<sup>G7</sup>, at the top right of a media shot<sup>G13</sup>, and with the name on a title card<sup>G36</sup>. |
| **G11** Layout function (layout module, shared function) | A function in the `*Layout` module beside a scene, or in `GraphLayout` for graphs and flowcharts, that works out the box, font size or lines for one piece of the scene's text. The scene draws with it, and the text fit report<sup>G32</sup> calls the same function as its check. |
| **G12** Licence guard | The check every producer command runs before doing any work, which stops unless the licence key pair for Remotion, the React video framework the producer renders with, is present. |
| **G13** Media shot | A scene kind<sup>G22</sup> (`media`) that shows a framed product screenshot or clip with a title at the top left, a kicker<sup>G10</sup> at the top right and timed callouts (L to O in §4.2). It draws its own header instead of the heading band<sup>G7</sup>. |
| **G14** Metric stack (stack) | The metric card's label, counting value and detail, sized together as one block. `MetricStackLayout` tries 25 steps of sizes, from step 0 with the largest to step 24 with the smallest, and the card draws the first step at which the whole block fits. |
| **G15** Pair column | One side of a race<sup>G18</sup>: one entry in the tilted window<sup>G35</sup> shot's<sup>G24</sup> `pair` list, holding a window, the label above it, the race counter<sup>G19</sup> under it and an optional stat. `pair.0` is the left column. |
| **G16** Plan (storyboard plan) | The JSON file that describes one film: its canvas size, its captions and narration, and its list of shots<sup>G24</sup>. Every producer command takes one, and an issue's<sup>G9</sup> field path points into it. |
| **G17** Product shot | A shot<sup>G24</sup> whose scene kind<sup>G22</sup> is `avandar`: the product's real screens for one feature, such as the Data Explorer, driven frame by frame from fixed demo data and drawn in a 1600 by 840 area. |
| **G18** Race | A tilted window<sup>G35</sup> shot<sup>G24</sup> with `layout: "pair"`: two tilted windows side by side, each with a race counter<sup>G19</sup> under it, to compare two timings (H in §4.2). |
| **G19** Race counter (counter) | The number under each race<sup>G18</sup> window that counts from `from` to `to` between two frames, with a set number of decimals (`precision`) and an optional unit. Its target size is a tenth of the scene height<sup>G21</sup>, and under a Studio theme<sup>G30</sup> it shrinks, down to a smallest size, until the widest value it counts through fits its pair column<sup>G15</sup>. |
| **G20** Role (text role) | A named text style in the theme<sup>G34</sup>, such as `text.stage.sceneHeading` for scene headings: its font, size, weight, letter spacing and line height. Each piece of stage text<sup>G28</sup> is drawn in one role. |
| **G21** Scene height (safe scene height) | The height a scene can draw in: the frame's height minus the caption band<sup>G2</sup>, or the whole frame for a plan<sup>G16</sup> without captions. |
| **G22** Scene kind | The kind of scene a shot<sup>G24</sup> draws, picked by the shot's `scene` field, such as `metric`, `tilted-window` or `typography`. A plan<sup>G16</sup> can use twelve scene kinds. |
| **G23** Schema bound to a theme (themed parse) | The storyboard schema as `makeStoryboardSchemaFromOptions` builds it for one theme<sup>G34</sup>, so that it can run the rules that depend on the theme, such as the caption band's<sup>G2</sup> height. Parsing a plan<sup>G16</sup> with it is a themed parse. |
| **G24** Shot | One entry in a plan's<sup>G16</sup> `shots` list: a scene kind<sup>G22</sup>, that scene's props and a length in frames. The film plays its shots in order, and `shots.0` is the first. |
| **G25** Showcase | The local web gallery that `pnpm showcase` serves, which plays the producer's tracked films in a browser and exports them as MP4 files. Before it plays or exports a storyboard film, it runs the same checks as `video validate`. |
| **G26** Slot (report slot) | The text fit report's<sup>G32</sup> name for one place a scene draws text, such as `heading`, `metric.label` or `tilted-window.pair.0`. An issue<sup>G9</sup> carries its slot beside its field path, and the theme<sup>G34</sup> editor shows both when an edit stops text from fitting. |
| **G27** Stage scene (stage shot) | Any scene except product shots<sup>G17</sup> and continuity shots<sup>G4</sup>: a layout the producer draws itself, such as a metric card, a race<sup>G18</sup> or a typography shot<sup>G38</sup>, with its text in the theme's<sup>G34</sup> stage roles<sup>G20</sup>. A stage shot is a shot<sup>G24</sup> that draws one. |
| **G28** Stage text | The text a stage scene<sup>G27</sup> draws in a `text.stage.*` role<sup>G20</sup>, such as a heading, a metric value, a window headline or a race counter<sup>G19</sup>. The text fit report<sup>G32</sup> checks captions and the text inside stock motion graphics separately. |
| **G29** Stock shot | A scene kind<sup>G22</sup> (`stock`) that plays one of the producer's ready-made motion graphics, such as `word-reveal`, under an optional heading band<sup>G7</sup>. |
| **G30** Studio theme (Inter Studio theme) | One of the two built-in themes<sup>G34</sup>, `figtree-studio` and `inter-studio`, that draw all text in curated faces<sup>G5</sup>: Figtree Studio or Inter for most text and JetBrains Mono for code, so text is measured instead of estimated. |
| **G31** Text fit | The search for the largest font size, between a requested size and a smallest size, at which a piece of text fits its box. It throws, telling the author to shorten the copy, when no size fits. |
| **G32** Text fit report (report, preflight) | The check `getStoryboardTextFitReport` builds, which `video validate`, `video plan`, `video preview` and `video render` run first and the Showcase<sup>G25</sup> runs before it plays or exports a storyboard film. Under the film's theme<sup>G34</sup> it checks the captions, the stage text<sup>G28</sup> and the text in stock and continuity shots<sup>G4</sup>, and lists an issue<sup>G9</sup> for each piece that cannot fit or cannot be measured. |
| **G33** Text token group | The part of a theme<sup>G34</sup> that holds every text role<sup>G20</sup>: `theme.semantic.text`, which scenes reach as `tokens.text`. Each layout function<sup>G11</sup> takes the whole group and picks its roles from it by name. |
| **G34** Theme | A named set of tokens<sup>G37</sup>, such as `classic` or `inter-studio`, that sets a film's fonts, colours, sizes and timing. A shot<sup>G24</sup> can override parts of its film's theme, so the report<sup>G32</sup> works out each shot's theme before checking it. |
| **G35** Tilted window scene (tilted window) | A scene kind<sup>G22</sup> (`tilted-window`) that shows a product screenshot in a window tilted in 3D, with a headline column beside it (G in §4.2), or, in its pair layout, two tilted windows side by side as a race<sup>G18</sup>. |
| **G36** Title card | A scene kind<sup>G22</sup> (`title`) that shows a product name and a kicker<sup>G10</sup>, as a film's opening card. It measures no text, so the report<sup>G32</sup> gives its `name` and `kicker` only a glyph check<sup>G6</sup>. |
| **G37** Token (design token) | One named value in a theme<sup>G34</sup>, such as a colour, a size or a whole text role<sup>G20</sup>, addressed by its dotted token path, such as `text.stage.sceneHeading`. |
| **G38** Typography shot | A scene kind<sup>G22</sup> (`typography`) that shows up to six lines of large statement text (`size: "display"`, the default), or smaller lines with `size: "caption"`, optionally under an icon (I in §4.2). |
| **G39** Walk | The pass inside the schema bound to a theme<sup>G23</sup> that, before this change, checked the stage text<sup>G28</sup> of every shot<sup>G24</sup> again with copies of the scenes' numbers and reported only the first failure per shot, with no field. This change deletes it. |

</small>
