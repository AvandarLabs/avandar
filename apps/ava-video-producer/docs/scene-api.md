# Reusable scene API

Import scenes from their individual source modules and shared prop types from
`src/scenes/scenes.types.ts`.
These are reusable editorial scenes. Graphs, flowcharts, and metrics describe
authored concepts and data; they do not recreate or make claims about Avandar's
interface. Existing `TitleCard`, `Demo`, `TitleStudy`, and `MotionLab` remain
separate and unchanged.

`StockScene` wraps any of the 170 registered bounded content presets. Its props
combine the shared scene props with `StockRequest`:
`{preset, schemaVersion?:1, input?, accent?, background?, frame, width?, height?, title?, kicker?}`.
The typed `input` belongs to the selected preset. Only omitted input resolves a
cloned complete fictional default; supplied input must be complete.
Both palette fields require six-digit hex colors. Unknown fields/presets,
other versions, bad references and invalid content fail validation.

The strict storyboard scene ID is `stock`, backed by the same request schema.
Its 180-frame cycle repeats for longer shots. The opaque palette and SVG aspect
ratio are preserved; title/kicker reserve 200px above the artwork. Supplied
quantities and prose remain authored data. See the [complete configured React
and storyboard examples](stock-motion-library.md#reuse-in-a-film),
[request JSON](motion-atlas/examples/paired-contrast-request.json) and
[full storyboard](motion-atlas/examples/paired-contrast-storyboard.json).

Every scene takes `frame`, a scene-local frame number, and optional `width`
and `height` (defaults: 1600 × 1000). Pass actual composition dimensions for
1920 × 1080 films. All timing values are frame counts, with defaults designed
for the kit's 30 fps timeline. Every scene root paints `--ground` opaquely;
the stock SVG paints its own background inside that shell. Media uses a compact
inline heading and 24 px margins to keep captured UI readable.
The storyboard renderer owns shot duration and transitions; these components
keep their completed state visible for the caller's reading hold.

The parameterized editorial scenes draw colour, type, strokes, corners, and
timing from the [video theme](video-theme.md) through the themed motion
helpers. Durations named below (`DUR.panel` and so on) are the theme's, so
they follow its tempo; cue frames stay as authored. Stock graphics use their explicit conceptual palette. Typography moves through masks or short translations, with no text
scaling. A font size is selected once from the complete content and dimensions,
then remains fixed throughout the animation.

## Shared scene props

| Prop              | Type                                                      | Behavior                                                                                                                                                                                                                                                |
| ----------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frame`           | `number`                                                  | Required, finite, scene-local time. All motion is derived from this value                                                                                                                                                                               |
| `width`, `height` | `number`                                                  | Canvas pixels. Layouts target 1600 × 1000 and 1920 × 1080; dimensions below 960 × 640 are rejected                                                                                                                                                      |
| `title`           | `string?`                                                 | Heading above the content, fitted at a fixed 32–48 px size; MediaScene uses a compact 28–36 px title and 18–24 px kicker                                                                                                                                |
| `kicker`          | `string?`                                                 | Supporting heading copy, revealed after the title                                                                                                                                                                                                       |
| `headingReveal`   | `{mode: "rise"\|"wipe", atFrame?: 0, staggerFrames?: 9}?` | `graph`, `metric`, `typography` and `bar-comparison` only. `rise` (the default) lifts the title in at `atFrame` and the kicker `staggerFrames` later; `wipe` reveals each left to right behind a clip over `DUR.panel`, clipped to the text's own width |

Keep heading copy short. Under Classic, font fitting is a conservative character-width
estimate. Under a curated theme, scene text is measured with the curated face's committed
font metrics (`getTextLayoutFromText`), not by a browser. Either way, text that cannot fit
at a readable size throws with an instruction to shorten it or split it across scenes,
and `video validate` reports it with the field it came from before anything renders.
Each of those checks calls the layout function the scene draws with, so a check and its
scene cannot disagree. Some stage text has no width check. The title card's `name` and
`kicker`, a brand lockup's `wordmark`, and graph and flowchart edge labels are checked only
for characters the curated face cannot draw. The shared scene `kicker`, bar comparison
`panels.N.caption`, row labels and values and `footnote`, tilted window `pair.N.label`,
`pair.N.stat`, `badge` and `footnote`, brand lockup `cta` lines and continuity editorial
text are not checked. Rendering and contact-sheet inspection remain required,
particularly for long labels, non-Latin scripts, and dense graphs.

## GraphScene

```tsx
<GraphScene
  frame={frame}
  title="A directed relationship"
  nodes={[
    {
      id: "input",
      label: "Input",
      detail: "Authored source material",
      x: 0,
      y: 0.5,
    },
    {
      id: "result",
      label: "Result",
      detail: "The reviewed output",
      x: 1,
      y: 0.5,
    },
  ]}
  edges={[
    { id: "input-result", from: "input", to: "result", label: "informs" },
  ]}
  traversal={[
    { nodeId: "input", atFrame: 24 },
    { nodeId: "result", atFrame: 84 },
  ]}
/>
```

| Prop              | Type / default                                                              | Behavior                                                                                                   |
| ----------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `nodes`           | `GraphNode[]`, required                                                     | 1–12 nodes with unique `id`, nonempty `label`, optional `detail`, and `x`,`y` in 0–1                       |
| `edges`           | `GraphEdge[]`, required                                                     | Unique `id`, existing `from` and `to` node IDs, optional `label`. Self-edges are rejected                  |
| `traversal`       | `TraversalBeat[]`, `[]`                                                     | `{nodeId, atFrame}` events in strictly increasing frame order                                              |
| `revealAtFrame`   | `number`, `10`                                                              | First card entrance; cards stagger in source order using `STAGGER`                                         |
| `nodes[].width`   | `0.1`–`0.6`, about `0.2`                                                    | Card width as a fraction of the content width, for a large box such as a system boundary                   |
| `nodes[].items`   | `string[]`, up to 8                                                         | A list inside the card under its label; each item reserves 34 px and enters `2 * STAGGER` after the last   |
| `nodes[].frame`   | `"card"` or `"ticks"`, `"card"`                                             | `ticks` draws four L-shaped corner ticks with no fill or border                                            |
| `edges[].offset`  | `-1`–`1`, `0`                                                               | Sideways shift of up to half the shorter card, so several edges between the same two cards run in parallel |
| `edges[].arrow`   | `boolean`, `true`                                                           | `false` draws a plain line, for example under packets travelling both ways                                 |
| `edges[].packets` | `{atFrame, durationInFrames, direction?: "forward"\|"reverse"}[]`, up to 12 | A `--brand` dot travels the edge with `EASE.inOut` during each window                                      |
| `packetStyle`     | `"dot"` or `"ringed"`, `"dot"`                                              | `ringed` draws larger packets with a rim and a short tail, marks each arrival on its card, and sets labels beside their lines |

Coordinates describe centers within an inset content area, so a node at 0 or 1
is still fully visible. Card height is fitted once from the complete copy,
with a 128 px minimum, then stays fixed throughout the shot. Connectors meet card
boundaries rather than crossing their text. Edges draw after both endpoint
cards enter. Traversal highlights the current node and draws each traversed
directed edge; visited edges remain highlighted. Selecting a later node does
not invent an edge when no matching connector exists.

Layout is authored, not automatic. There is no force-directed layout,
self-loop drawing, or graph camera, and edges are not routed around cards.
With `packetStyle: "ringed"`, labels look for a place clear of cards and lines,
and edges between the same two cards move apart where their packets would touch.
With `"dot"`, neither happens. Keep nodes apart and connector labels short,
then inspect the preview. The 12-node limit is a ceiling, not a promise that
any 12 authored positions or long descriptions will fit.

## FlowchartScene

| Prop            | Type / default              | Behavior                                                                                       |
| --------------- | --------------------------- | ---------------------------------------------------------------------------------------------- |
| `steps`         | `FlowStep[]`, required      | 1–6 `{id,label,detail?}` entries, in reading order                                             |
| `connectors`    | `FlowConnector[]`, required | Explicit `{from,to,label?}` directed links. Branching is supported by multiple links           |
| `stepAtFrames`  | `number[]?`                 | One increasing activation frame per step; defaults to `revealAtFrame + DUR.sheet + index * 60` |
| `activeStep`    | `string?`                   | Explicit node ID to hold highlighted, overriding automatic progression                         |
| `revealAtFrame` | `number`, `10`              | First step entrance                                                                            |

Steps use a three-column serpentine grid: left to right across the first row,
right to left across the second. Connectors use straight directed paths and
share graph rendering and validation. Nonadjacent branches can cross other
paths or cards; there is no orthogonal routing or automatic branch solver.
Use explicit graph positions when the process needs a more complex layout.

## MetricScene

| Prop                    | Type / default            | Behavior                                                           |
| ----------------------- | ------------------------- | ------------------------------------------------------------------ |
| `label`, `value`        | `string`, finite `number` | Required description and final number                              |
| `from`                  | `number`, `0`             | Starting value, including negative or fractional values            |
| `unit`                  | `string?`                 | Suffix beside the number, such as `%`, `ms`, or `items`            |
| `precision`             | integer `0`–`6`, `0`      | Decimal digits; fixed `en-US` formatting adds thousands separators |
| `detail`                | `string?`                 | Supporting copy that enters after the count completes              |
| `countAtFrame`          | `number`, `18`            | Counter start                                                      |
| `countDurationInFrames` | positive integer, `36`    | Counter duration                                                   |
| `settled`               | `boolean`, `false`        | The card, label, number, unit and detail stand complete on the first frame, and only the number moves. It keeps the room of its widest value, never turns back or passes its end, and a color lost on the card gives way to the scene's text color |

The number interpolates with the existing `ramp()` and `mix()` helpers. Labels
and numeric formatting are caller data. Font sizing reserves both endpoints
before animation, avoiding size changes while digits update. The complete
label, number/unit, detail, padding and gaps are fitted together to the
available height; their sizes remain fixed for the entire shot. Compact
layouts reduce type and spacing within their minimums, and an unsupported
amount of content fails instead of overflowing. The scene does not infer
comparisons, significance, percentages, or source provenance.

## TypographyScene

| Prop                | Type / default                                                   | Behavior                                                                                                                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lines`             | `string[]`, required                                             | 1–6 nonempty authored lines. Long lines wrap at word boundaries                                                                                                                                                                                       |
| `emphasis`          | `string[]`, `[]`                                                 | Exact case-sensitive word matches, including punctuation, use `--brand-strong`                                                                                                                                                                        |
| `align`             | `"left"` or `"center"`, `"center"`                               | Text alignment                                                                                                                                                                                                                                        |
| `fontSize`          | `number`, `92`                                                   | Requested maximum, 40–160 px; fitting may choose a smaller fixed size                                                                                                                                                                                 |
| `revealAtFrame`     | `number`, `6`                                                    | First word begins rising through its own mask                                                                                                                                                                                                         |
| `wordStaggerFrames` | integer ≥ 2, `3`                                                 | Frames between words across all lines                                                                                                                                                                                                                 |
| `revealMode`        | `"word-mask"`, `"line-fade"`, `"wipe"`, `"cut"`; `"word-mask"`   | `line-fade` fades each line with a 12 px rise; `wipe` reveals each line left to right behind a clip with a small leftward travel; `cut` shows each line on its frame                                                                                  |
| `lineStaggerFrames` | integer 0–12, `3`                                                | Frames between lines in the line modes. At 0 all lines arrive together                                                                                                                                                                               |
| `icon`              | `{src, size?: 40–480, atFrame?}`, none                           | Public-relative image above the lines (default 160 px tall), fading in without a rise. Without `atFrame` it fades in at `revealAtFrame` and the lines start `DUR.panel` later; with `atFrame` it fades in then and the lines start at `revealAtFrame` |
| `exit`              | `{atFrame, staggerFrames?: 0–12, durationInFrames?: 1–30}`, none | Staged exit: lines fade out in place top to bottom, then the icon, `staggerFrames` (3) apart over `durationInFrames` (`DUR.chip`). Must start inside the shot                                                                                         |
| `size`              | `"display"` or `"caption"`, `"display"`                          | `caption` sets one small regular-weight size (28 px, fitting down to 18) and rejects `fontSize`                                                                                                                                                       |

Words use `DUR.word` and `EASE.word`. There is no per-letter animation or
opacity animation on masked words. Emphasis is authored, not timed to speech;
the library does not infer narration timing. The caller must allow enough
shot duration for all words to reveal and then hold.

## TiltedWindowScene (`tilted-window`)

A headline column on the left and stills or footage in a 3D tilted window on
the right. The plane and boxes are tokens in
[windowTilt.ts](../src/scenes/TiltedWindowScene/windowTilt.ts): window box
`x 32.1%, y 20.3%, w 60.6%, h 62%` before the tilt (drawn on about `x 35.1%, y 16.7%, w 60.5%, h 68.2%`), `perspective(1400px) rotateY(-13deg)
rotateX(3deg) rotateZ(-1deg)`, 10 px radius, 3.5% titlebar, and a shadow from
the `shadow` token (else a mix of `--background`). Only stills and footage go
in the window, never live product UI.

| Prop           | Type / default                                                                                                                                                                                                                                                                                                                 | Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `headlines`    | `{atFrame, lines[1..3] (≤ 40 chars), subtitle?, settled?: false, until?}[]`, none                                                                                                                                                                                                                                                                       | Lines fade in 3 frames apart at a fitted size (about 6.6% of height). A later entry replaces the earlier one, which fades out over `DUR.press` ending at its `atFrame`, or at the earlier entry's own `until`, which leaves the column empty until the next one. `until` must come after the entry's `atFrame` and no later than the next one's. `settled: true` paints the entry in full on its frame, with no rise or fade. A headline that cannot stand at full size is fitted to the space left beside the window, a pushed-in one included. The subtitle is small dimmed monospace                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `layout`       | `"single"` or `"pair"`, `"single"`                                                                                                                                                                                                                                                                                             | `single` needs `windows`; `pair` needs `pair`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `windows`      | `WindowSource & {atFrame?, swap?: "slide"\|"cut"}`[1..12]                                                                                                                                                                                                                                                                      | The first window has no `atFrame`. Each later one replaces the current one at `atFrame`: `slide` (default) comes in on top from the right with blur while the old one slides left, recedes and fades over the slide's second half; `cut` swaps at once                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `WindowSource` | `{kind: "image"\|"video", src, trimBefore?, fit?: "cover", objectPosition?: {x:.5,y:0}, scrollSteps?: {atFrame, offset}[], aspectRatio?: 1.6, region?: {x, y, width, height}, highlight?: {x, y, width, height, atFrame}}`                                                                                                                                                                                                    | Loaded through `MediaPlane`. `scrollSteps` shows a tall still at full width and jumps to each `offset` (fraction of its height) over `DUR.press`. `region` shows only that part of the picture, in fractions of it, fitted to the window by `fit`; it cannot be combined with `scrollSteps`. `highlight` outlines a part of the picture from its `atFrame` in `--brand`, with a thinner line around it in `--ground`, or in `--foreground` where the ground is too close to the brand color; the outline follows the picture as it scrolls or the window moves, and must lie inside the `region` when there is one. Both place themselves from `aspectRatio`, the picture's width divided by its height                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `enter`        | `{kind: "whip", atFrame?: 1, durationInFrames?: 13, reveal?: {columns?: 4, durationInFrames}}`, `{kind: "from-sides", atFrame?: 1, durationInFrames?: 9, labelsAtFrame?, bounded?: false}`, `{kind: "flip-split", atFrame?: 1, durationInFrames?: 8, split?: {atFrame, durationInFrames?: 4}, ease?: "word"\|"inOut", labelsAtFrame?}`, `{kind: "none", atFrame?: 1}` or `{kind: "pull-back", atFrame, durationInFrames?: 18, ease?: "word"\|"inOut"}`; `whip` (single) / `flip-split` (pair) | `whip` comes in from beyond the right edge and lands after `durationInFrames`; `reveal` clips the primary window to columns rising from its bottom edge, left to right, for the first `reveal.durationInFrames` of the entrance. `pull-back` holds the window at full canvas with no tilt or chrome until `atFrame`, then lands in its box (`ease: "inOut"` starts gently, so a bright full-bleed still shrinking onto a dark field does not dim the frame in one step past the frame gate). `flip-split` and `from-sides` are pair-only: `from-sides` slides the left window in from beyond the left edge and the right one from beyond the right edge, with horizontal blur; an `atFrame` below 0 (down to -30) opens the shot with both already on their way in, so that a cut does not open on an empty field. `bounded: true` keeps the two from meeting: they only move forward and never pass their places, also on a theme curve that backs off or swings past. Without it the theme's curve is drawn as it is, and a slow curve stays slow either way. `flip-split` turns one joined card in and parts it into two; with its own `durationInFrames` or `split` the card is painted from `atFrame` on and stays joined along one seam until the turn has ended. Its `ease: "inOut"` opens on the whole card nearly edge-on and gathers speed, so a bright card does not light a dark field up again right after a cut, which the frame gate reads as a flash. `labelsAtFrame` sets when both labels appear, nothing of a label is painted before it, and it can be read on it |
| `exit`         | `{kind: "whip-left", atFrame, durationInFrames?: 8}`, none                                                                                                                                                                                                                                                                     | Windows accelerate off the left edge over `durationInFrames` (`DUR.whip`) with growing X blur; the headline fades in place from `atFrame + 1`. End the shot with a hard cut, or start it on the shot's last frame under a `stepped-column-wipe` with `outgoing: "playing"` and a longer duration so only the window slides away under the columns while the headline stays                                                                                                                                                                                                                                                                                                    |
| `windowBox`    | `"default"` or `"tall"`, `"default"`                                                                                                                                                                                                                                                                                           | Single layout: the box the window rests in, from `WINDOW_BOXES` in `windowTilt.ts`. `tall` (`x 33.1%, y 12.6%, w 58.1%, h 75.7%` before the tilt, drawn on about `x 35.8%, y 8.9%, w 58%, h 82.8%`) reaches near the top and bottom edges, for example the window a full-bleed `pull-back` lands in                                                                                                                                                                                                                                                                                                                                                                           |
| `camera`       | `{at, x, y, zoom: 1–3, ease?: "glide"\|"push"\|"whip"}[2..16]`, none                                                                                                                                                                                                                                                           | Window-only camera through `getCameraPose()`: the primary window scales by `zoom` about anchor `(x, y)` (0–1 of the window). Keys strictly increase. The headline never moves                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `secondary`    | `WindowSource & {box: {x,y,width,height} (canvas fractions), atFrame, bounded?: false}`, none                                                                                                                                                                                                                                                   | A small window in the same plane that whips in at `atFrame` and leaves with the primary. `bounded: true` works as in `from-sides`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `pair`         | two `{label, window, counter: {from?: 0, to, precision?: 1, unit?, startFrame, endFrame}, stat?}`                                                                                                                                                                                                                              | Side-by-side windows with mirrored ±8° tilt, labels above, a linear counter below that turns `--brand` at `endFrame`, and a small stat. `badge` labels the right column. Under a curated theme the counter is fitted to its window over its whole range, from its target size down to its smallest; a range that cannot fit even at the smallest size is refused at `pair.N.counter`. Classic does not fit the counter                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `chapter` | `string?` (≤ 20), none | One line that names the shot, complete on its first frame and still throughout. It stands at the bottom left above the `footnote`, or in a band above the labels when a pair shows its numbers. Over a `pull-back` it stands on a plate of the ground color |
| `showPairMetrics` | `boolean`, `true` | Pair layout: `false` leaves out both counters and stat lines, and their fit checks. `counter` stays required and the labels stay |
| `chrome`       | `"titlebar"` or `"none"`, `"titlebar"`                                                                                                                                                                                                                                                                                         | Window titlebar in `--card`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `footnote`     | `string?` (≤ 100)                                                                                                                                                                                                                                                                                                              | Small `--muted-foreground` note at the bottom left, in `--foreground` where the muted color is lost on the ground, that fades out with the exit. Use it for **Fictional demonstration data** under product stills                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

## BrandLockupScene (`brand-lockup`)

| Prop              | Type / default                                                                        | Behavior                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `logo`            | `{src, aspectRatio?: 1, height?: 16.7% of height}`                                    | Public-relative raster mark. Centred with the wordmark; raised to about 23% of the height when `cta` is set                                                                        |
| `wordmark`        | `string?` (≤ 40)                                                                      | Set beside the mark at 72% of its height; wipes in left to right                                                                                                                   |
| `build`           | `{atFrame?: 5, columns?: 8, staggerFrames?: 1.5, durationInFrames?: 8}`, none         | The mark rises through N column masks left to right. Without `build` the mark is shown complete                                                                                    |
| `wordmarkAtFrame` | frame, build end + `DUR.sheet`                                                        | When the wordmark wipe starts                                                                                                                                                      |
| `cta`             | `{atFrame, subtitle?, url?, command?, badge?, commandCharsPerSecond?: 30}`            | Subtitle at `atFrame`, URL `DUR.word` later, the `$` prompt and typed command (block cursor in `--brand`) after, badge `DUR.panel` after typing ends                               |
| `exit`            | `{kind: "fly-through", atFrame, durationInFrames?: 18, color?: theme token, "brand"}` | The wordmark retracts, then the mark's columns fly toward the camera and spread to full-height columns covering the frame in `var(--<color>)`. Cut to the next shot on that colour |

## BarComparisonScene (`bar-comparison`)

| Prop                 | Type / default                                                                                      | Behavior                                                                                                                                                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `panels`             | 1–2 `{value, precision?: 0, unit?, caption?, rows[1..8]: {label, value ≥ 0, display?, highlight?}}` | Hero number with its unit in `--brand`, caption, and ranked rows. Bars are relative to the panel's longest bar; `highlight` draws a bar in `--brand`, others in `--muted`. Row values use the panel precision unless `display` is set |
| `revealAtFrame`      | frame, `1`                                                                                          | Hero entrance; labels, bars and values follow (see motion vocabulary)                                                                                                                                                                 |
| `panelStaggerFrames` | integer 0–30, `3`                                                                                   | Delay of the second panel's staging                                                                                                                                                                                                   |
| `barEdge`            | `"straight"` or `"rough"`, `"straight"`                                                             | `rough` gives each bar a seeded torn right edge                                                                                                                                                                                       |
| `footnote`           | `string?`                                                                                           | Small note under the panels; use it for **Fictional demonstration data** unless the figures are sourced                                                                                                                               |
| `exit`               | `{kind: "erase", atFrame, staggerFrames?: 0.1, durationInFrames?: 4}`                               | Each element erases left to right behind a soft edge, in reading order, the left panel first                                                                                                                                          |

## Shot-level theme and transition

Every shot accepts two storyboard-level options next to `transitionInFrames`:

| Field        | Type / default                                                                                                                                                                                                             | Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `theme`      | token map, none                                                                                                                                                                                                            | Overrides the scene palette (`background`, `foreground`, `card`, `muted`, `muted-foreground`, `border`, `brand`, `brand-soft`, `brand-strong`, `ground`, `shadow`, each a `color.scene.*` token) for this shot. Values are a hex colour, a theme colour reference (`$atomic.swatch.slate50`, `$color.scene.brand`, `$colors.primary.6`, `$white`, `$black`), or `var(--token)` naming another storyboard token, e.g. `{"ground": "var(--brand)"}` for an accent field. Prefer a swatch reference, so a theme can restyle the field. A plan-level `theme` takes the same values except `var(--token)`                                                                                                                                                                                                   |
| `transition` | `{kind: "dissolve", outgoing?}`, `{kind: "stepped-column-wipe", columns?: 8, staggerFrames?: 0.5, from?: "bottom", order?: "left-to-right", outgoing?, outgoingDrift?: {x: -0.5–0.5, blur?: px}}` or `{kind: "cut"}`, none | Duration is `transitionInFrames` (must be above 0 for a dissolve or wipe; not allowed on the first shot). Omitted means the original dissolve, or an undeclared hard cut when `transitionInFrames` is 0. The wipe reveals the incoming shot through N columns that rise (or drop) one after another; `outgoingDrift` slides the outgoing layer by `x` of the width with X-only blur. `outgoing: "playing"` keeps the outgoing shot advancing instead of freezing its last frame. `cut` declares a deliberate hard cut and takes no options: it requires `transitionInFrames: 0` and tells the frame gate to accept a luminance jump of any size on the shot's first frame, as long as it does not swing back within 10 frames ([video pipeline](video-pipeline.md#shot-transitions-and-field-colours)) |

Transition validation messages:

| Message                                                                                         | Cause                                                       |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `<shot>: the first shot has nothing to transition from`                                         | Any `transition` on the first shot                          |
| `<shot>: a transition needs transitionInFrames above 0`                                         | A dissolve or wipe with `transitionInFrames: 0`             |
| `<shot>: a cut needs transitionInFrames set to 0`                                               | A `cut` without `transitionInFrames: 0` (the default is 18) |
| `<shot>: the last wipe column starts after the transition ends; lower columns or staggerFrames` | A wipe whose stagger cannot finish                          |

A declared cut, for example a dark field cutting to a light one:

```json
{
  "id": "light-field",
  "scene": "typography",
  "durationInFrames": 90,
  "transitionInFrames": 0,
  "transition": { "kind": "cut" },
  "theme": { "ground": "$atomic.swatch.slate50" },
  "props": { "...": "..." }
}
```

Every scene and option in this section has a short playable study in the
Motion Atlas Compositions section, with its plan in
[storyboards/vocabulary/](../storyboards/vocabulary/). See
[storyboard-scene studies](continuity-compositions.md#storyboard-scene-studies).

## MediaScene

| Prop             | Type / default                        | Behavior                                                                     |
| ---------------- | ------------------------------------- | ---------------------------------------------------------------------------- |
| `kind`           | `"image"` or `"video"`                | Required media type                                                          |
| `src`            | `string`, required                    | Public-relative asset path, for example `captures/review/screen.png`         |
| `trimBefore`     | nonnegative integer, `0`              | Composition frames at `plan.fps`; `30` means one second at 30 fps            |
| `fit`            | `"contain"` or `"cover"`, `"contain"` | How the media fits its plane                                                 |
| `objectPosition` | `{x,y}`, `{x:0.5,y:0.5}`              | Normalized alignment for contain/cover                                       |
| `crop`           | `{x,y,width,height}?`                 | Static normalized selection of the fitted media plane, all values within 0–1 |
| `callouts`       | `MediaCallout[]`, `[]`                | `{id,label,x,y,width,height,startFrame,endFrame}` with unique IDs            |

`src` resolves with `staticFile()`. Absolute paths, external URLs, traversal,
encoded paths, query strings, and fragments are rejected. Image/video failures
keep Remotion's normal render-failure behavior; the scene does not silently
replace unavailable media. The pipeline must validate file existence and
source video duration before rendering. Images use Remotion's `Img` loader;
videos use `OffthreadVideo` inside `Freeze` so the explicit scene-local frame
determines the source time. Video is muted; the narration/audio assembly owns
the film's sound track.

Crop is relative to the fitted media plane, not intrinsic source pixels. The media is fitted once at the original plane dimensions, then the selected rectangle is translated and scaled into the viewport. Use equal crop width and height to preserve aspect ratio; unequal values stretch the selection independently on each axis. It is static and does not animate a camera over captured interface text. Callout
rectangles are relative to the **final visible media viewport**, including any
letterboxing. Derive those boxes from rendered captures and verify them after
changing fit or crop. They fade within their half-open `[startFrame,endFrame)`
intervals. Labels stay within the viewport, but overlapping callouts are not
automatically rearranged.

## CaptionOverlay

| Prop              | Type / default           | Behavior                                                                          |
| ----------------- | ------------------------ | --------------------------------------------------------------------------------- |
| `frame`           | `number`, required       | Frame in the same coordinate system as the cues                                   |
| `cues`            | `CaptionCue[]`, required | `{id,startFrame,endFrame,text}` with unique IDs, ordered nonoverlapping intervals |
| `width`, `height` | `number`, `1600`,`1000`  | Canvas dimensions                                                                 |
| `bottom`          | `number`, `48`           | Bottom inset in pixels                                                            |
| `fontSize`        | `number`, `38`           | Requested size; fits down to 28 px if necessary                                   |

The current cue is selected by `startFrame <= frame < endFrame`; gaps display
nothing and a boundary cannot show two cues. Captions wrap into an opaque
token-colored box within 84% of the canvas width. Text fitting uses up to 23%
of canvas height before adding padding and borders. `captionGeometry()` in
the shared layout helpers supplies both the overlay's exact box size and its
required bottom band: fitted text height, 36 px vertical padding, 2 px border,
the bottom inset and 8 px clearance. `StoryFilm` reserves the tallest cue's
band for every shot, with a 160 px minimum, so scene height never changes
between cues. Storyboard validation rejects plans that leave less than 640 px
for scene content. Standalone scene callers must reserve the same geometry
when adding their own overlay. Overlap and malformed
cue intervals fail explicitly. This is whole-cue captioning, with no karaoke
word highlights, speech transcription, or automatic audio alignment.

## Verification boundary

`tests/scenes.test.ts` covers graph bounds and connector geometry, traversal
under random frame seeks, flow layout order, numeric formatting, fixed text
fitting, media paths/crops, and exact caption boundaries. Run it with:

```sh
node --import tsx --import ./scripts/yaml/registerYaml.ts --test tests/scenes.test.ts
npm run typecheck
```

These checks establish deterministic data/layout behavior. They do not replace
rendered preview inspection, audio alignment review, or the required frame gate.

## `avandar` storyboard scene

```json
{
  "id": "product",
  "scene": "avandar",
  "durationInFrames": 660,
  "transitionInFrames": 18,
  "props": { "feature": "import", "fromFrame": 0, "mode": "full" }
}
```

Features are `import` (660 frames), `explorer` (800), `dashboards` (720),
`cases` (660), and `map` (720). `fromFrame` selects the start of the authored
workflow; the shot must fit within it. The stage must be 1600 × 840, normally
a 1600 × 1000 canvas with single-line captions in the reserved 160 px band.
Explorer also supports `filter`, `query`, and `chart` segments, capped at
300, 330, and 230 frames respectively. Other features require `full`.

Use the video CLI, which selects the isolated product entry automatically.
These scenes reuse actual product code and fixture state; they do not execute
backend writes or provide a browser automation interface. See
[component videos](component-videos.md).

**2026-10-18 evidence update:** All 170 contracts/renderers are implemented. Completed historical 167-file MP4 and 166-poster evidence retains actual 498c/source 2ad identities. R67's isolated spatial-sampling correction is reported at e5aeb3e7c/source 38c12b84; changed-scene verification and R68 continuity are complete as recorded below; whole-branch review remains pending. See [implementation evidence](motion-atlas/implementation-validation.md).

## Historical delivered media and pending current-source verification: 2026-10-18

The [completed media record](motion-atlas/implementation-media-validation-498c717d.md) preserves 167 original decoded deliveries, 166 standalone posters, the separate HTTP preview, all retained findings and corrected custody/N6 prose at actual 498c/source 2ad identities. R67's isolated spatial-sampling correction is reported at e5aeb3e7c/source 38c12b84. R67 source/media verification and R68 complete unaffected-fixture continuity are now verified. Final whole-branch review remains pending; the dated final scoped record below supersedes earlier pending wording. No historical output is relabeled as latest. These documentation updates preserve prior approved contract wording, defaults, IDs, bindings and bounds.

## Final scoped source verification and evidence custody: 2026-10-18

R67 is closed at `e5aeb3e7cb83e23f12a9255df018e25a76cc8c0e`, stock source `38c12b84bbbe3ab14171946e12b702ceb0fe2e5805504015352b0f6bedf5fdb9`. Independent source review is spec compliant and quality approved with one deferred test-helper RO-RO Minor. The controller inspected 13 actual current images. Gallery playback covered 180 states, one wrap and zero errors. The fresh default MP4 passed the unchanged gate and independent silent H.264 1280x800/30fps/180-frame/six-second probe, completed 179 decoded callbacks and ended at six seconds with zero reported dropped frames. Dense current stills show 8/12/4; default holds show 2/5/3. No globally empty selection or schema widening was introduced.

R68 is satisfied: the strict three-file local diff and the complete 169-preset comparison retain 754 fixtures and 6,786 exact pre/post frame hashes. The full current 170-preset SVG harness passed. Unaffected outputs retain their actual historical source 2ad / HEAD 498c identities under this explicit versioned carry-forward. Only the changed preset's default MP4 is freshly rendered at source 38c. Finite screenshots and SVG equality do not establish uninterrupted pixels or fresh media for the other presets. All historical readability/transient concerns and the test-helper Minor remain for final whole-branch review, which is pending.

R69 keeps exact raw reports, callback/clock traces, session/capture material and full original-report envelopes ignored and in Downloads mirrors. Durable records retain compact per-preset/candidate outcomes, all findings/dispositions/narrative limits and source/configuration/media/report hashes with local evidence pointers. A fresh clone cannot inspect local pixels/session files directly. No original local evidence was deleted.

See [current scoped verification](motion-atlas/implementation-sampling-correction-controller-verification.json) and its linked compact continuity/delivery records.

## Continuity compositions

The strict scene registry includes `continuity`. Its nested beat schedule subtracts overlaps, supports beat-relative narration, and must fit the shot duration exactly. Product-backed continuity uses the native 1600 × 840 stage. CLI entry selection and fingerprints include nested product requirements. See [continuity compositions](continuity-compositions.md) for the API, film matrix, editorial guidance and evidence limits.

Continuity stock beats accept camera tracks and optional object flights. Product and composite beats accept timed measured annotations. Composite diagrams require an overlay interval and target rectangle. Appearance overrides change editorial palette and visual treatments without modifying beat timing or product fixture state.

Continuity appearance also accepts annotationRoughness (default 1.5) and boxRoughness (default 0), each a finite number from 0 through 3. The annotation visibility flag is independent. See continuity-compositions.md for their live controls and rendering scope.

### Reusable motion options

Continuity supports `content.cameraOptions`, `content.flight.motion`,
`content.diagrams[].overlay.motion`, and `transition.motion`. Each accepts
`preset`, `speed`, `easing`, `shutterAngle`, `samples`, and `blurStrength`. The
[reusable motion API](reusable-motion.md) defines ranges, default compatibility,
JSX components and the different effects on camera travel, overlay windows and
scene overlap. `samples` affects temporal vector blur only.
