# Motion Atlas rework: each animation shows what its catalogue description says, on shared helpers, with new film transition controls

<small>Prepared December 26, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>6,095</td><td>Insertions (+)</td><td>342,297</td></tr>
> <tr><td>Added</td><td>3,605</td><td>Deletions (-)</td><td>86,067</td></tr>
> <tr><td>Deleted</td><td>1,086</td><td>Net change</td><td>+256,230</td></tr>
> </table>

</small>

## 1. Purpose

Motion Atlas<sup> G13</sup> is the video producer's catalogue<sup>G4</sup> of animations. Someone planning a video picks an entry by its description and expects the picture to show exactly that. The entry for a map of counts, for example, says that counts below a release limit get "a distinct suppressed pattern and no public numeric label". An audit of the catalogue's 194 entries recommended reworking 148 of them and keeping the other 46. In the 148, a picture fell short of its description: moves ran backwards or stalled under some video themes<sup>G30</sup>, words overflowed their cards or were crossed by shapes, a status ended with a success check nobody had claimed, and in one video a line pointing from a product field to its explanation was drawn across that same field. Two shared drawing defects affected many entries at once.

This change:

- Fixes outlines that differed between renders under a zero wobble number, and dots appearing before their lines (§4).
- Adds shared helpers for motion that never runs backwards, text that overflows its space less often, steady outlines and readable colours (§5).
- Rebuilds the preset<sup>G16</sup> animations so each one shows its described idea, and rewords 83 of the 170 preset descriptions (§6).
- Keeps the parts of animations such as bar races and pipelines in agreement, and shows a status sequence succeeding only when its author says so (§7).
- Adds controls over how one part of a film replaces the next, so two sets of words are not read on top of each other (§8).
- Lets films explain a product control with a motionless card, a line that goes around the control and a calculated total, and underline a closing sentence (§9).
- Adds optional visual effects to film scenes<sup>G20</sup>, lets SQL typed in a film take in a dataset reference in one step, and updates the built-in films (§10).

## 2. Background technical context

```text
apps/ava-video-producer/
├── avandar-adapter/          (changed)
├── storyboards/              (changed)
└── src/
    ├── gallery/              (changed)
    ├── storyboard/           (changed)
    │   └── schema/           (changed)
    ├── continuity/           (changed)
    │   ├── continuitySchema/ (changed)
    │   └── ContinuityScene/  (changed)
    ├── motion-components/    (changed)
    ├── scenes/               (changed)
    ├── videoTheme/           (changed)
    └── stock/
        ├── StockGraphic/
        ├── presets/          (changed)
        ├── graphics-*/       (changed)
        └── primitives/       (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `avandar-adapter` | Runs real Avandar product screens on fictional data, one frame at a time. A film's product segment<sup> G17</sup> shows these screens. |
| `storyboards` | The authored JSON files for the built-in films and studies<sup>G28</sup>. `pnpm video` checks and renders them. |
| `gallery` | The browser pages, served by `pnpm showcase`, where a person previews an animation at any frame. |
| `storyboard` | Checks a storyboard<sup>G27</sup> file and plays it shot<sup>G23</sup> by shot. |
| `schema` | Lists the fields each kind of storyboard<sup>G27</sup> shot<sup>G23</sup> may hold (`shotSchema`) and refuses a file that breaks them. A film plan<sup> G10</sup> is checked as the input of one kind of shot. |
| `continuity` | The film code: it checks and plays a film plan's<sup> G10</sup> beats<sup>G2</sup>. A film plan sits inside a storyboard<sup>G27</sup> shot<sup>G23</sup> whose scene<sup>G20</sup> is `continuity`. |
| `continuitySchema` | Lists the fields a film plan<sup> G10</sup> and its beats<sup>G2</sup> may hold and refuses an invalid plan before any frame is drawn. |
| `ContinuityScene` | The scene<sup>G20</sup> that plays a film plan<sup> G10</sup>: at each frame it draws the current beat<sup>G2</sup> and the transition<sup>G31</sup> into it. |
| `motion-components` | Shared motion for films, such as how one beat<sup>G2</sup> replaces the next and how the camera<sup>G3</sup> moves. |
| `scenes` | The reusable scenes<sup>G20</sup> a storyboard<sup>G27</sup> shot<sup>G23</sup> can name, such as a graph, a metric or a tilted product window. |
| `videoTheme` | Loads a video theme<sup> G30</sup>: the colours, strokes, curves<sup>G9</sup>, timing and hand-drawn seed<sup>G21</sup> that animations and films draw with. |
| `StockGraphic` | Draws any stock animation<sup> G26</sup> from its preset<sup>G16</sup> name, input and frame number. The gallery<sup>G11</sup> and films both call it. |
| `presets` | One folder per stock animation<sup> G26</sup>, holding its input schema, examples, components and timing. `StockGraphic` finds them through a registry. |
| `graphics-*` | Drawing code that several presets<sup>G16</sup> share, from single lines and cards (`graphics-common`) to whole animations. |
| `primitives` | Small drawing pieces and helpers for timing, text and colour that presets<sup>G16</sup> import. |

</small>

## 3. Shape of the solution

Everything in this change lives in `apps/ava-video-producer`, the internal tool that renders videos. It draws each frame from two things only: the authored input and the frame number. Nothing is remembered between frames, so dragging the preview slider backwards and rendering frames out of order give the same picture.

There are three kinds of authored input. A **preset<sup>G16</sup> input** fills one stock animation<sup> G26</sup>. A **film plan<sup> G10</sup>** strings "beats<sup>G2</sup>" together (a beat is one stretch of a film with its own title and content, which may be a stock animation, the Avandar product, or a statement). A **storyboard<sup>G27</sup>** is a list of shots<sup>G23</sup>, each drawn by a reusable scene<sup>G20</sup>. A film plan is not a separate file: it is the `props` of a storyboard shot whose `scene` is `continuity`.

```mermaid
flowchart TD
  input["Authored input: preset input, film plan or storyboard"]
  check["Schemas and validators accept or refuse the input"]
  film["Film and scene code: how one beat or shot hands over to the next"]
  preset["Preset folders and shared renderers: draw one animation at one frame"]
  helpers["Shared helpers: forward motion, label fitting, steady outlines, readable colour"]
  out["Gallery preview and rendered video"]
  input --> check
  check -->|"film plan or storyboard"| film
  check -->|"preset input"| preset
  film -->|"a beat that shows a stock animation"| preset
  helpers -->|"used by"| preset
  preset --> out
  film --> out
```

> *Film code decides when and where something appears; the preset<sup>G16</sup> code decides what it looks like at that moment. The shared helpers sit under the presets, which is why one helper fix reaches many animations. Film code uses a few of them too (§8.1).*

The strands depend on each other in one direction. The two drawing fixes (§4) and the helpers (§5) come first; the preset<sup>G16</sup> rework (§6) and the animations drawn by code that several presets share (§7) are built on them. The film work (§8, §9) and the scene<sup>G20</sup> work (§10) add new optional input fields and can be read separately from the presets.

Most of the file count is one repeated pattern. About 5,300 of the changed files sit in the 147 preset<sup>G16</sup> folders under `apps/ava-video-producer/src/stock/presets/`, each holding one animation's schema, example inputs, components, timing and tests. Read two folders closely (§6) and most of the rest follow the same shape; 21 of the 147 folders changed in five files or fewer (§6.3).

## 4. Two shared drawing defects are fixed where the shapes are drawn

### 4.1 Hand-drawn outlines differed between render processes when a theme's random-number seed was zero

#### The Problem

Some video themes<sup>G30</sup> draw outlines with a hand-drawn wobble, produced by the RoughJS<sup>G19</sup> library from a numeric seed<sup>G21</sup>. RoughJS keeps only the whole 32-bit part of a seed and reads 0 as "no seed", so it picked a random one. A video's preview pictures and its final render come from separate browser processes, so the same box could have one outline in the preview and another in the finished video. No built-in theme uses a zero seed, so this concerned themes that someone writes or edits.

#### The Solution

**File: `apps/ava-video-producer/src/videoTheme/getSketchPathsFromShape/getSketchPathsFromShape.ts`**

```typescript {5,9}
export function getSketchPathsFromShape({ shape, profile, paint }: ...) {
  ...
  // RoughJS keeps only a seed's 32-bit whole part, and reads 0 as no seed: it
  // would then draw a different shape in every process of one render.
  const wholeSeed = Math.imul(profile.seed, 1);
  const generator = rough.generator();
  const paths = generator.toPaths(
    ...
      seed: wholeSeed === 0 ? ZERO_SEED : wholeSeed,
  ...
}
```

`Math.imul(seed, 1)` performs the same truncation RoughJS<sup>G19</sup> performs, so a seed<sup>G21</sup> such as 0.5 is caught too. `ZERO_SEED` is 10,000, above any seed a built-in theme<sup>G30</sup> uses. Every non-zero whole seed draws exactly the paths it drew before, and the tests record path hashes to hold that.

### 4.2 A dot showed where a line had not yet started drawing

#### The Problem

Lines "draw themselves" by sliding a dash along the path. A browser still paints the round cap of a dash that has been slid fully off the line, so a dot sat at the start of each connecting line before the line was due.

#### The Solution

**File: `apps/ava-video-producer/src/stock/graphics-common/DrawPath/DrawPath.tsx`**

```typescript {6,7,8}
export function DrawPath({ d, curve, frame, at = 20, ... }: Readonly<Props>): ReactNode {
  ...
  const t = Motion.ramp({ frame, at, dur: ..., easing: ... });
  // Browsers paint the round cap of a line whose dash is slid off its end, and
  // a line with no draw time is already whole before its cue.
  if (frame < at || t === 0) {
    return null;
  }
  return <SketchedShape ... />;
}
```

Returning nothing covers both cases named in the comment. Fixing this in the shared component means every preset<sup>G16</sup> that draws a line with this component gets it, with no per-preset workaround.

## 5. Shared helpers give every preset the same motion, text and outline guarantees

The preset<sup>G16</sup> rework kept finding the same four failures, so each is answered by one or more helpers under `apps/ava-video-producer/src/stock/primitives/`.

| Failure seen | Helper | What it guarantees |
| --- | --- | --- |
| A theme's<sup>G30</sup> curve<sup>G9</sup> backs off or overshoots, so an object retreats or slides past its slot | `getForwardProgress` | Progress never decreases and never passes 1. |
| The forward-only version then waits, so something stays invisible after its cue<sup>G8</sup> | `getSteadyProgress`, `getCueProgress`, `CueFadeIn` | Movement starts on the first frame and is complete by a stated last frame. |
| A long label runs past the bottom of its card | `LabelInRoom`, `RoomyLabel` | Line height and letter spacing tighten, and words move to another line, to end the label above the bottom it is given. Tightening stops at a set limit, so an extremely long label can still pass the bottom. |
| A hand-drawn outline of a large box strays far from the box | `SteadyShape`, `SteadyRect` | Roughness is reduced so a straight line strays at most 1.5 pixels per coordinate. |

Related colour helpers choose another colour where a theme<sup>G30</sup> would make one hard to see against its background. `getClearColor` takes the first of the theme's colours with enough contrast, or the best one available if none has it. `useQuietInk` uses the theme's muted text colour only while it can still be read, and the ordinary text colour otherwise. `useQuietLineColor` keeps a background line visible and weakens one that stands out too much.

### 5.1 Motion that never runs backwards comes in two forms: one waits while the theme's curve backs off, one starts at once

Video themes<sup>G30</sup> name their own easing curves<sup>G9</sup>, and a curve is allowed to dip below zero or swing past one. `getForwardProgress` takes the farthest point the curve has reached so far:

**File: `apps/ava-video-producer/src/stock/primitives/getForwardProgress/getForwardProgress.ts`**

```typescript {8,9}
export function getForwardProgress({ frame, from, to, easing }: Readonly<{...}>): number {
  ...
  const position = (frame - from) * KNOTS_PER_FRAME;
  const lastKnot = Math.floor(position);
  const values = Array.from({ length: lastKnot + 2 }, (_, knot) => {
    ...
  });
  const reached = Math.max(0, ...values.slice(0, -1));
  const reachedNext = Math.max(reached, ...values.slice(-1));
  return Math.min(reachedNext, reached + (reachedNext - reached) * (position - lastKnot));
}
```

It reads the curve<sup>G9</sup> four times per frame and joins the highest points with straight lines, so the result cannot decrease, including between whole frames. It recomputes from the start on each call, which keeps it a pure function of the frame.

`getSteadyProgress` first rewrites the curve<sup>G9</sup>: it drops every stretch in which the curve makes no headway and spreads what is left over the whole move, then calls `getForwardProgress`. It reads the curve at 256 even steps, keeps only the heights that are higher than the last one kept (capped at 1), and plays those kept heights evenly from the first frame to the last. In the example below the curve is below zero or at zero until p = 0.6 (p is the share of the move's time that has passed), so that whole stretch is dropped. A curve that never runs back is passed through unchanged, so one with a level stretch still waits there.

A worked example with a curve<sup>G9</sup> that backs off before setting out, `2.5p² - 1.5p`, over frames 0 to 10:

| Frame | Raw curve | `getForwardProgress` | `getSteadyProgress` |
| --- | --- | --- | --- |
| 1 | -0.125 | 0 | 0.060 |
| 4 | -0.200 | 0 | 0.301 |
| 6 | 0.000 | 0 | 0.501 |
| 8 | 0.400 | 0.400 | 0.735 |
| 10 | 1.000 | 1 | 1 |

With the forward helper alone, a card that should appear as its words are spoken would show nothing for six frames. `getCueProgress` builds on the steady form, starting a quarter frame before the cue<sup>G8</sup> so the cue frame already shows a trace, and finishing by the `last` frame whatever the theme's<sup>G30</sup> tempo<sup>G29</sup> is.

The cost of this design is that a theme's<sup>G30</sup> overshoot and anticipation are not visible in anything that uses these helpers. That is deliberate: an object that backs into its neighbour or slides past a slot changes what the picture says.

### 5.2 Hand-drawn lines are kept close to their true edge, less strictly for slanted lines

To keep a hand-drawn line near its true edge, `getSteadySketchProfile` draws a shape at the theme's<sup>G30</sup> roughness and at half of it, doubles the largest coordinate difference to estimate how far the line strays, and scales roughness down if that exceeds 1.5 pixels. Because it compares x and y separately, a slanted line can stray up to about 1.41 times the limit.

## 6. Preset animations are rebuilt so each shows its described idea

### 6.1 Each preset works out what is happening at a frame once and draws all of its parts from that

The reworked folders mostly share a structure: one place that names the frames each thing happens on (a constants file, or the top of the hook as in the example below), a function or hook that turns the frame into a state, and small components that only draw that state. The sealed handoff (a brief goes into an envelope, travels, and is opened only if the recipient may open it) is a compact example:

**File: `apps/ava-video-producer/src/stock/presets/SealedHandoff/useHandoffPhases.ts`**

```typescript {5,6,7,8}
export function useHandoffPhases({ frame, revealRule }: Readonly<{...}>): HandoffPhases {
  const getPose = usePoseProgress(frame);
  ...
  const isOpening = revealRule === "recipient";
  const folds = {
    lower: getPose("foldLower") * (1 - getOpening("unfoldLower")),
    sides: getPose("foldSides") * (1 - getOpening("unfoldSides")),
    top: getPose("foldTop") * (1 - getOpening("unfoldTop")),
  };
  ...
  return { sheet: ..., folds, addressOpacity: ..., travel: getPose("travel"), isClosed: ... };
}
```

One schedule drives the flaps, the address and the travel, so the envelope is closed before it leaves and lands before it opens under every theme<sup>G30</sup>. Themes still change the shape of each movement; they do not change the order.

![The sealed handoff at three frames](2026-12-26_motion-atlas-rework-assets/preset-sealed-handoff.png)

> *The same brief is readable, then covered in transit, then readable again only at the recipient.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The flaps are closing over the brief. |
> | **B** | Closed and travelling: the brief is covered, and the outside shows only the sender, the recipient and a reference ("Example brief A"). |
> | **C** | Opened in the recipient's tray. |

### 6.2 A second example: the map's public side never receives a held-back count

**File: `apps/ava-video-producer/src/stock/presets/MinimumCountMapSuppression/MinimumCountMapSuppression.tsx`**

```typescript {5}
export function MinimumCountMapSuppression({ input, frame, accent, id }: Readonly<Props>): ReactNode {
  ...
      <PublicMap
        {...{ labels, frame, accent, id }}
        cells={makePublicCellsFromInput(input)}
      />
  ...
}
```

The public side is handed cells with small counts already removed. It cannot draw a held-back number, because it never receives one. It does receive the fact that a count was held back, which the hatching shows, so a viewer still learns that the count was above zero and below the threshold.

![The minimum-count map before and after release](2026-12-26_motion-atlas-rework-assets/preset-map-suppression.png)

> *A held-back count, a reported zero and missing data look different on the released map.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Before release: the local counts for four map areas (cells), which are 2, 6, 0 and none reported, and the threshold of 5; the released map is empty. |
> | **B** | After release: cell A (2) is hatched, B shows 6, C shows a reported 0, D shows no data. |

### 6.3 What the rework keeps, and what its evidence covers

- **How presets<sup>G16</sup> are drawn and looked up is unchanged.** Presets are still frame-driven React and SVG, drawn by the same stock renderer in the gallery<sup>G11</sup> and in video. The preset registry and the shared input contracts<sup>G7</sup> do not change at all. Two shared files beside them do: the code that builds gallery controls from an input schema can now offer a list of choices, which the status cycle<sup> G25</sup> uses, and two documented text width limits are wider (152 to 154 pixels, and 60 to 70).
- **Apart from the status cycle<sup> G25</sup> (§7.2), no preset's<sup>G16</sup> input schema changes shape.** Text placement did change, and whether every very long input that fitted before still fits was not checked preset by preset. Some example and display texts changed too. For instance, the street shade example now says "Street awning", the wide-table preset counts the missing cells it kept as well as those it omitted, and the battery dispatch preset now lists the fixed words it shows on screen in its contract<sup>G7</sup>, the object that describes the preset to the gallery<sup>G11</sup> and renderer.
- **83 of the 170 preset<sup>G16</sup> descriptions were reworded.** Both pictures and descriptions changed so that each matches the other, and 133 presets have some change to their catalogue<sup>G4</sup> text.
- **The rework changes what many presets<sup>G16</sup> look like, on purpose.** The later cleanup and follow-up fix commits on this branch (shared helpers, module folders, renames, fixes for unusual but valid input) leave the built-in pictures unchanged, checked by comparing rendered markup before and after them. That check says nothing about the rework itself.
- **Three drawing pieces that no preset<sup>G16</sup> uses are kept.** `DocumentFragment`, `TableCell` and `MembershipMarker` under `primitives/` are drawn by no preset. They are kept, with tests, as documented shared pieces.
- **21 of the 147 preset<sup>G16</sup> folders change in five files or fewer.** Seven of them hold animations drawn by shared code (§7). Ten change only in imports and types. The last four get one visible fix: a drawn person that was given a gesturing arm no longer also shows the resting arm on that side.

## 7. Animations drawn by shared code keep their parts in step, and a status cycle shows success only when told to

### 7.1 Bar race, data pipeline, event bus and merge animations compute all their parts together for each frame

Several presets<sup>G16</sup> are drawn by renderers shared under `apps/ava-video-producer/src/stock/graphics-*`. The same "one state per frame" rule was applied to them:

- **Bar race:** one function gives each bar both its value and its row from the same moment of the race, and the race's clock never runs backwards. The rows follow the ranks the author gave for each period, not the value at that instant, so a bar can pass another in value shortly before it passes it in rank. Bars gain leader lines and callouts.
- **Data pipeline:** stages, the lines between them and progress read one pipeline state. The frames on which stages finish are listed for one to four stages, the most the input allows.
- **Event bus:** an event travels only from a producer to the bus. The subscribers' marks stay on their lines to the bus and all brighten together while no event is travelling, so the picture does not suggest which subscriber receives which event. There are three arrival windows, one per allowed producer.
- **Source merge, schema mapping, node traversal, dot matrix:** a result appears only once what feeds it has made contact, and labels are placed to stay clear of lines.

![Bar race leader lines and callouts](2026-12-26_motion-atlas-rework-assets/bar-race-leaders.png)

> *Each bar's name and value stand in a column at the right, joined to the bar by a line.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | A leader line, from a bar to its callout. |
> | **B** | A callout: the bar's name and value. |

### 7.2 A status cycle that does not declare success now ends neutral

A status cycle<sup> G25</sup> is the animation that steps one item through two or three named states, each on its own cue<sup>G8</sup>. Before, every status cycle ended with a check mark and, where it shows progress, a full bar. A cycle that only shows states such as "Queued", "Processing" and "Closed" therefore claimed a success its author never stated. The input gains an optional `terminalOutcome` of `success` or `neutral`.

**File: `apps/ava-video-producer/src/stock/graphics-interface/StatusCycle/getStatusProgressFromFrame.ts`**

```typescript {5,7,8}
export function getStatusProgressFromFrame({ input, frame, motion }: ...): StatusFrameState {
  ...
  const isTerminal = activeIndex === states.length - 1;
  const isBusy = states.length === 3 && activeIndex === 1;
  const isSuccess = isTerminal && input.terminalOutcome === "success";
  ...
  if (isSuccess) { return { ...flags, percent: STATUS_PROGRESS_MAX }; }
  if (states.length === 2) { return { ...flags, percent: 0 }; }
  ...
}
```

```mermaid
stateDiagram-v2
  [*] --> Waiting
  Waiting --> Busy: cue of the middle state (three states only)
  Busy --> EndSuccess: last cue, terminalOutcome is success
  Waiting --> EndSuccess: last cue, terminalOutcome is success (two states)
  Waiting --> EndNeutral: last cue, neutral or omitted (two states)
  Busy --> EndNeutral: last cue,<br/>neutral or omitted
  EndSuccess: Check mark and 100 percent
  EndNeutral: Dot, progress held below 100 percent
```

> *Success is reached only through the authored field; no path infers it from the last state's label.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Waiting** | The cycle before its next state's cue<sup>G8</sup>. |
> | **Busy** | The middle state of a three-state cycle. |
> | **terminalOutcome** | The optional input field that says whether the cycle ends in success or neutral. |

A three-state neutral cycle holds the progress it reached, at most 99 percent. A two-state neutral cycle shows 0 percent. **This changes saved inputs:** one written without the field renders a different ending now. The built-in example sets `success`.

![A status cycle with and without a declared success](2026-12-26_motion-atlas-rework-assets/status-cycle-endings.png)

> *The same three states end two ways, decided only by `terminalOutcome`.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | `success`: check mark, 100%. |
> | **B** | `neutral` or omitted: dot, 99%. |

The gallery<sup>G11</sup> exposes the field as a control under its **Details** tab:

![The Terminal Outcome control](2026-12-26_motion-atlas-rework-assets/status-cycle-terminal-field.png)

> ***Terminal Outcome** with `neutral` chosen; an omitted value behaves the same.*

## 8. Film authors get optional controls over how one beat replaces the next

A transition<sup>G31</sup> is the overlap<sup>G14</sup> in which one beat<sup>G2</sup> replaces the next. All the controls below are optional fields of a beat's `transition` in the film plan<sup> G10</sup>, except `titleClearBefore`, which sits on the beat itself; a plan without them plays its transition as before.

| Field | What the viewer sees | Accepted only on |
| --- | --- | --- |
| `band` | An opaque stripe crosses with the wipe<sup>G32</sup> and hides the seam | a wipe<sup>G32</sup> |
| `focus` | The circular reveal opens part way on one subject, pauses, then finishes; optionally with a ring | an aperture<sup>G1</sup> that follows a beat<sup>G2</sup> showing a stock animation<sup> G26</sup> |
| `blurWindow` | Motion blur only on the fastest part of a slide | a spatial move<sup> G24</sup> |
| `scope: "body"` | The diagrams move while the title area stays put | any transition<sup>G31</sup> except a cut (a cut is allowed only on the first beat<sup>G2</sup>) |
| `title: "held"` | The title stays on screen across both beats<sup>G2</sup> | a body transition<sup>G31</sup> between beats<sup>G2</sup> with the same title and subtitle |
| `titleFrom` | The new title waits for part of the overlap<sup>G14</sup> before appearing | beats<sup>G2</sup> that draw a title |
| `titleClearBefore` (on the beat<sup>G2</sup>) | The old title is gone before the overlap<sup>G14</sup> starts | beats<sup>G2</sup> that draw a title |
| `ink` | All old words are gone before the first new word appears | not a cut |
| `opensOn` | A morph<sup>G12</sup> grows from a stated rectangle | a morph<sup>G12</sup> |

**File: `apps/ava-video-producer/src/motion-components/makeSceneTransitionSpecFromProps.ts`**

```typescript {5,6,7}
function _getBlurSpan({ easing, frames, blurWindow }: Readonly<{...}>): BlurSpan {
  const latest = 1 - blurWindow;
  ...
  const { from, until } = stretches.reduce((fastest, stretch) => {
    const gain = stretch.until - stretch.from - (fastest.until - fastest.from);
    const isEven = Math.abs(gain) < ROUNDING;
    return (isEven ? stretch.offCenter < fastest.offCenter : gain > 0)
      ? stretch
      : fastest;
  });
  return { from, until };
}
```

`blurWindow` is the share of a spatial move's<sup> G24</sup> time that is blurred. The code compares stretches of that length, keeps the one in which the slide covers the most distance (of equally fast ones, the one nearest the middle), and blurs only while the slide is inside it.

Film plans<sup> G10</sup> also gain new fields outside `transition`:

- **`evidenceRail`, on the plan itself:** sets the area that holds the film's two small labels, its title and its evidence line (what kind of material the film shows). Without it, they stay in the shared row along the bottom of the frame.
- **Four fields on a beat's<sup>G2</sup> `token`,** the labelled box that neighbouring beats share and that travels from one to the next: `followsCamera` keeps the box on the same part of a stock diagram<sup> G26</sup> as the camera<sup>G3</sup> moves, and `appearBefore` sets how many frames before the next overlap<sup>G14</sup> the box starts to appear. `labelFadeOutBy` sets the beat frame from which its label is no longer drawn, and `outlineClearBy` the beat frame from which the box, label included, is no longer drawn.

### 8.1 A wipe can carry an opaque stripe that hides the edge between the old and new pictures

The `band` field in the table above adds this stripe to a wipe<sup>G32</sup>.

![A wipe in progress with its band](2026-12-26_motion-atlas-rework-assets/transition-wipe-band.png)

> *No frame shows the two diagrams directly against each other.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The band. |
> | **B** | The outgoing diagram, not yet covered. |
> | **C** | The incoming diagram, already uncovered. |

**File: `apps/ava-video-producer/src/motion-components/sceneTransitionStyleHelpers.ts`**

```typescript {2,3}
export function getWipeBandBounds({ progress, band, width }: Readonly<{...}>) {
  const left = progress * (width + band.width) - band.width;
  return { left, right: left + band.width };
}
```

The band starts fully off the left edge and ends fully off the right one. The pictures of both beats<sup>G2</sup> are clipped at its middle. The previous beat's picture is clipped as well as painted over, because a theme's<sup>G30</sup> background may be translucent. A wipe<sup>G32</sup> with a band also uses the forward-only curve<sup>G9</sup> of §5.1, so the band cannot jump back.

### 8.2 A circular reveal (aperture) can pause on the thing it is about to explain

With `focus.ring`, an accent ring is drawn around the subject in the last frames before the overlap<sup>G14</sup>, and it then becomes the rim of the opening.

![The ring around the subject, then the aperture paused part way open](2026-12-26_motion-atlas-rework-assets/transition-aperture-ring.png)

> *The ring picks out the subject before the circle opens, and the pause is long enough to read the detail while the diagram it came from is still around it.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The ring around the subject (the "Case" node), on the first frame of the overlap<sup>G14</sup>. |
> | **B** | The opening, held at its radius and showing the next beat<sup>G2</sup>; its rim is the same ring. |
> | **C** | The previous beat's<sup>G2</sup> diagram, still visible outside it. |

The author states the subject's point and radius in the diagram's own units, and when in the overlap<sup>G14</sup> to hold, as fractions.

**File: `apps/ava-video-producer/src/motion-components/makeSceneTransitionSpecFromProps.ts`**

```typescript {7,9,10,11}
function _makeDwellEasing({ easing, frames, dwell: { radius, from, until }, openRadius }: ...): Easing {
  const held = Math.min(1, radius / openRadius);
  const arrive = _makeForwardEasing({ easing, frames: from * frames });
  const leave = _makeForwardEasing({ easing, frames: (1 - until) * frames });
  return (elapsed) => {
    if (elapsed < from) {
      return held * arrive(elapsed / from);
    }
    return elapsed <= until
      ? held
      : held + (1 - held) * leave((elapsed - until) / (1 - until));
  };
}
```

With `from: 0.3`, `until: 0.7` and a radius that is a tenth of the fully open one, the circle grows to 0.1 in the first 30 percent of the overlap<sup>G14</sup>, stays until 70 percent, then grows to 1. The point and radius are converted to screen pixels using the previous beat's<sup>G2</sup> camera<sup>G3</sup> at the frame the overlap starts, so a zoomed diagram opens a proportionally larger circle, capped at half the diagram area's height. A subject the camera has moved away from opens from the nearest screen edge.

### 8.3 A diagram can wait to start playing until the transition has revealed it

A diagram normally starts playing on its beat's<sup>G2</sup> first frame, which is while the previous beat still covers it. A stock beat<sup> G26</sup> may now carry `clock: { holdFrame, releaseAt }`: the diagram stays on its own frame `holdFrame` until the beat reaches frame `releaseAt`, then plays until its own frame `settleFrame` (150 unless the beat says otherwise), where it stops.

```mermaid
%%{init: {'state': {'rankSpacing': 130}, 'flowchart': {'rankSpacing': 130}}}%%
stateDiagram-v2
  [*] --> Held
  Held: Held on holdFrame
  Playing: Playing at 0.85 diagram frames per beat frame
  Settled: Still on settleFrame
  Held --> Playing: beat frame reaches releaseAt or the overlap's end, whichever is later
  Playing --> Settled: diagram frame reaches settleFrame
```

> *A slowed or lengthened transition<sup>G31</sup> moves the release later, so the diagram never plays behind it.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **holdFrame** | The diagram's own frame that it stays on while it waits. |
> | **releaseAt** | The beat<sup>G2</sup> frame at which the diagram may start playing. |
> | **settleFrame** | The diagram's own frame where it stops, 150 unless the beat<sup>G2</sup> says otherwise. |
> | **overlap<sup>G14</sup>** | The frames when both the old and the new beat<sup>G2</sup> are on screen. |

The camera<sup>G3</sup> is delayed by the same number of frames. Under a paused aperture<sup>G1</sup> the camera moves that the film author scheduled before the release are instead stretched or squeezed to fit the overlap<sup>G14</sup>, so a view that widens while the circle opens is fully wide when the circle is.

### 8.4 Film validation rejects most new transition fields where they would have no effect

Most fields in the table above are accepted only where the renderer can show them, so most mistakes fail when the film is validated and not in the middle of a render. §14 lists the gaps, such as a `titleFrom` on a cut, which is accepted and ignored.

**File: `apps/ava-video-producer/src/continuity/continuitySchema/validateBodyTransition.ts`**

```typescript {3,4}
export function validateBodyTransition({ beat, previousBeat, ... }: Readonly<{...}>): void {
  ...
  if (previousBeat && scope && kind === "cut") {
    issue("A cut has no overlap for a still title");
  }
  ...
}
```

A `cut` has no overlap<sup>G14</sup>, so a `scope` on it after the first beat<sup>G2</sup> has nothing to act on and the renderer cannot draw it. `scope` is a new field, so no film written before this change is affected.

## 9. Films can explain a product control with a still card, a routed line and a result

### 9.1 The line from a product control goes around it and ends at a small circle on a card's edge

One built-in study<sup>G28</sup> (a short demonstration film) picks "Sum" in a real product field and explains what that does. Before, the dashed line crossed the field it came from, and the sum's working (`2 + 4 + 4`) floated as unlabelled text, apart from the card with the total. In a composite beat<sup> G5</sup>, one that draws explanatory diagrams over the product, a diagram can now be `pose: "still"`: a card that holds its records, with an optional `connector` and `result`.

![The causal signal frame before this change](2026-12-26_motion-atlas-rework-assets/diagram-before.png)

> *Before: the line runs across the field.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The signal line, crossing the control it starts from. |

![The causal signal frame after this change](2026-12-26_motion-atlas-rework-assets/diagram-after.png)

> *After: the line leaves the field sideways, and the card shows which value is missing.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **B** | The connector<sup>G6</sup>, routed beside the field to a port<sup>G15</sup> on the card. |
> | **C** | The still card with one column per record. |
> | **D** | The result tile with the calculated total. |
> | **E** | The mark: the highlight on the control the diagram explains, with the rest of the screen dimmed. |

**File: `apps/ava-video-producer/src/continuity/DiagramConnector/SignalLine/getSignalRoute/getSignalRoute.ts`**

```typescript {6,7,8}
export function getSignalRoute({ source, port, card, bend }: Readonly<{...}>): string {
  const isLeft = port.x + port.width / 2 < card.x + card.width / 2;
  ...
  const swing = 2 * Math.max(LEAST_BEND, bend);
  ...
  const laneX = isLeft
    ? Math.max(Math.min(STAGE_MARGIN, outermost), outermost - swing)
    : Math.min(Math.max(farthest, outermost), outermost + swing);
  ...
}
```

The port's<sup>G15</sup> side of the card decides which side the line leaves from. The path runs sideways to a vertical "lane" beside the control, goes up or down, and turns back to the port with rounded corners. The lane stays 40 pixels inside the screen edge, unless the control or port is already closer to the edge than that; then the lane goes with it so the line never doubles back. For a left-side port with the control and port both at x = 500 and `bend` 8, the lane is at x = 484.

The result tile is implemented for one preset<sup>G16</sup>, the grouped value picker. A mean that needs rounding is shown with two decimals and prefixed with "≈".

A diagram can highlight the control it explains (its mark, E above), and `focusAt` sets the frame the highlight starts. The validator also requires that a mark with its own `focusAt` starts only after every earlier diagram's mark has gone, that the connector<sup>G6</sup> does not leave before the beat's<sup>G2</sup> signal cue<sup>G8</sup>, the frame its line is allowed to set off, and that the result tile does not cover any part of its card.

Three smaller options sit beside these. A still card can put its label on the left (`labelSide`), a card can stand empty until a frame at or after the signal's arrival (`payloadAt`), and `source: null` gives a diagram that highlights no control. Outside composite beats<sup> G5</sup>, a stock beat<sup> G26</sup> that shows the node traversal preset<sup>G16</sup> may set `presentation: { routeSummary: "deferred" }`, so the written route appears whole when the walk reaches its last node instead of growing one name at a time.

### 9.2 A closing statement can be laid out line by line from measured text and underlined once

A statement is a few lead-in lines and one takeaway. `settled` shows it whole from the first frame (or from the first new word, when the transition<sup>G31</sup> into it sets `ink`), `leads: "emphasis"` gives the takeaway the larger type and the lead-in lines the smaller one, and `underline` sets how long the line under the takeaway takes to draw. A statement beat<sup>G2</sup> that sets `settled`, `leads` or `underline` is laid out by measuring its rows; one that sets none keeps the earlier staggered layout.

![A placed closing statement](2026-12-26_motion-atlas-rework-assets/closing-statement-underline.png)

> *The underline ends at the last letter of the takeaway, not in the spacing after it.*

Because the rows are measured, this layout depends on recorded font measurements. A font without a record is measured with a recorded one that is about as wide or wider, and a word too long for its row continues on the next. With `settled` or `underline`, text that is still too long is made smaller. Drawing stops with an error only when no recorded font can stand in or the words cannot be broken into rows at all.

## 10. Storyboard scenes, product typing and the built-in films

### 10.1 New scene options are opt-in

A storyboard<sup>G27</sup> shot<sup>G23</sup> can now ask for:

- **Graph scenes<sup>G20</sup>:** `packetStyle: "ringed"`, dots with a rim and tail that light the card edge they arrive at.
- **Metric scenes<sup>G20</sup>:** `settled`, a card that stands complete from the first frame, where only a number that counts still moves.
- **Tilted product windows:** a chapter label, a picture `region` or `highlight`, side entrances with timed labels, and timing for the flip-then-split entrance.
- **Headlines beside a tilted window:** `settled` and `until`.
- **Typography shots<sup>G23</sup>:** `lineStaggerFrames` may now be 0, so all the lines enter together.

![Ringed packets on a graph](2026-12-26_motion-atlas-rework-assets/graph-ringed-packets.png)

> *A packet's arrival lights the edge of the card it reached.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The arrival mark on the Workspace card's edge. |

![Two product windows entering from the sides](2026-12-26_motion-atlas-rework-assets/window-chapter.png)

> *The chapter label at the lower left names the technique; the two windows enter from opposite sides.*

![The flip-then-split entrance at three frames](2026-12-26_motion-atlas-rework-assets/window-flip-split.png)

> *Two windows flip into view as one surface and only then part.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The flip: the joined windows turn toward the viewer. |
> | **B** | Facing the viewer, not yet parted. |
> | **C** | Split, with a label over each window. |

Five changes apply to saved storyboards<sup>G27</sup> that set nothing new:

- A secondary window is no longer mounted before the frame it is due.
- An emphasised word falls back to the text colour when the brand colour would be hard to read on the scene's<sup>G20</sup> background.
- The small muted text of a pair of windows (the note under a figure, and the footnote) falls back to the text colour in the same way.
- A label over one of two windows is made smaller when it would run into the other column, a badge or the edge of the frame.
- A headline that already has to shrink, or that has letter spacing, also keeps clear of a window that has been pushed in.

### 10.2 SQL typed in a film can take in a dataset reference in one step

The Explorer reenactment<sup>G18</sup> already typed SQL into the product's own editor at 30 characters a second, dataset reference included. A film's product segment<sup> G17</sup> may now set `nativeInput`: the whole reference then appears in one step, as the product's `@` completion does, and the pointer stops showing a clickable hand once a click has removed its button. Films that omit the field type as before.

One change reaches every film that shows the reenacted case screen. The opened case starts to appear one frame earlier, and the column of field names is wider so that a long name does not run into its value (A in the second capture below).

![A dataset reference in the product's SQL editor, as a film shows it](2026-12-26_motion-atlas-rework-assets/explorer-native-input.png)

> *The film types the query into the product's own editor, where the dataset reference stands as one chip.*

![The opened case screen as a film shows it](2026-12-26_motion-atlas-rework-assets/case-field-column.png)

> *The opened case in a built-in study<sup>G28</sup>: the longest field name, `supply_kits_delivered`, stays well clear of its value.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The space between the column of field names and the column of values, under **DETAILS**. |

### 10.3 Built-in films and studies were re-authored

The storyboard<sup>G27</sup> files of 19 built-in films and studies<sup>G28</sup> under `apps/ava-video-producer/storyboards/` changed. Fourteen use the fields from §8 to §10. The other five change only what the camera<sup>G3</sup> frames or where a shared button stands. In four films the camera's close view was reframed because it cut off the chosen branch, a route, a table's key, a label, or a graphic with its note. In `film-qetl-motion` and two studies the shared button stood on the graphic's record counts; it now stands under them and clear of the evidence line. One test checks the close views in three of the four films, and another checks the button; the camera of `film-plugin-ecosystem` has no such test. The poster images were regenerated, and so were the measured pointer positions on the case screen.

A storyboard<sup>G27</sup> saved outside this repository gets no such correction. If its camera<sup>G3</sup> is aimed at a reworked preset<sup>G16</sup>, it still loads but can now frame the wrong part, so its author should preview those beats<sup>G2</sup> and aim the camera again where needed.

![The button two beats share, above the evidence line](2026-12-26_motion-atlas-rework-assets/film-shared-button.png)

> *In the built-in film `film-qetl-motion`, the shared button now stands whole above the evidence line.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The shared button, labelled "The question", which two beats<sup>G2</sup> have in common. |
> | **B** | The evidence line: small print saying what kind of material the film shows. |

## 11. Interface changes

The video producer is an internal tool, so these are changes to what a video shows and what the gallery<sup>G11</sup> previews.

- **Preset<sup>G16</sup> previews:** most of the gallery's<sup>G11</sup> animations look different (§6, with captures).
- **Status cycle<sup> G25</sup>:** a new **Terminal Outcome** control in the gallery's<sup>G11</sup> **Details** tab, and a neutral ending by default (§7.2).
- **Film transitions<sup>G31</sup>:** banded wipes<sup>G32</sup> and paused apertures<sup>G1</sup> (§8.1, §8.2).
- **Film explanations:** still cards, routed connectors<sup>G6</sup>, result tiles and the underlined closing statement (§9).
- **Scenes<sup>G20</sup>:** ringed packets and chapter labels (§10.1).

## 12. Decisions

- **Keep the frame-driven React and SVG renderers.** The alternative was a new rendering engine for the reworked animations. The existing renderers already give the same picture in the gallery<sup>G11</sup> and in video; evidence that SVG cannot express a needed idea would reopen this.
- **Rework each preset<sup>G16</sup> inside its own folder, leaving the registry and shared contracts<sup>G7</sup> alone.** The alternative was changing the registry or contracts to suit individual animations. Keeping them fixed keeps saved inputs valid; a description that cannot be shown under the current contract would reverse it.
- **Fix a defect shared by many presets<sup>G16</sup> in the shared code.** The alternative was a workaround in each affected preset. One fix covers current and future presets; a preset that needs the old behaviour would be the counter-evidence.
- **Make new film and scene<sup>G20</sup> behaviour opt-in.** The alternative was changing how every existing transition<sup>G31</sup> and scene plays. Saved plans keep their behaviour except where §10.1 and §10.2 say otherwise.
- **A status cycle<sup> G25</sup> shows success only when its input says it succeeded.** The alternative was keeping the check mark unless the input says neutral. A check mark is a claim, and the catalogue<sup>G4</sup> should not make one the author did not; many existing inputs that meant success would argue for the opposite default.
- **When a theme's<sup>G30</sup> hand-drawn seed<sup>G21</sup> is zero, use a fixed number instead.** The alternative was refusing a zero seed in themes. Replacing it keeps existing themes loading; a theme that relied on a different outline each render would be the reason to revisit.
- **Where moving backwards or past the target would change the meaning, ignore that part of a theme's<sup>G30</sup> motion curve<sup>G9</sup>.** The alternative was playing every curve as written. A backward or overshooting object can read as a different event; a preset<sup>G16</sup> where the bounce is the point would justify bypassing the helper.
- **Keep three tested drawing pieces that no preset<sup>G16</sup> currently uses.** The alternative was deleting them. They are tested and documented as shared pieces; if nothing uses them after the next round of presets, delete them.

## 13. Deliberately not handled

- A theme<sup>G30</sup> with a tempo<sup>G29</sup> of 0 can still produce an invalid number in the shared component that brings elements into view (`graphics-common/Arrive`). No valid theme has that tempo: the allowed range is 0.8 to 1.5.
- `getSteadySketchProfile` can let a slanted hand-drawn line wander about 1.41 times as far as the 1.5-pixel limit (§5.2).
- A mean such as that of 0.1 and 0.2 displays as "≈ 0.15" although it is exact, because the computer stores such decimals slightly off and the code takes that for rounding.
- When placing the numbered badges on a map, the code treats two far-apart line segments that lie on one straight line as crossing. Fixing that would move one numbered map badge in the `GisLayerIntersectionTally` preset<sup>G16</sup>, which counts the homes picked out by two map layers, from below its home's dot to its right (A in the capture at the end of this section).
- A few presets<sup>G16</sup> crowd at their densest inputs, for example attribute guides crossing captions.
- In the built-in film `film-qetl-motion`, the button labelled "The question" (pictured in §10.3) appears at full strength on the first frame of a wipe<sup>G32</sup>, before the wipe has reached it, and disappears in a single frame when the next beat<sup>G2</sup> starts to slide in.
- The code review that preceded this document did not read preset<sup>G16</sup> source in full.
- The full video producer test suite passed, 25,291 of 25,291 tests, on the final source. That source includes a later fix, not described in the sections above, that stops `pnpm showcase` running out of memory: the product script is now built once at startup and kept out of the page bundle. No image of every changed preset<sup>G16</sup> was compared by eye: earlier checks compared markup and reviewed rendered clips.

![The numbered map badges in the tally preset](2026-12-26_motion-atlas-rework-assets/map-numbered-badges.png)

> *Each home on the map is a dot with a numbered badge; home 4's is the only badge below its dot rather than to its right.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The badge that would move from below its dot to its right. |

## 14. Open questions

These choices are not settled. Merging this change as it is chooses the option marked "No action required".

1. **Should the remaining film and storyboard<sup>G27</sup> validation gaps be closed before merging?** Each lets an authored file pass validation and then play differently from what it says:

   - A `connector` is accepted on a composite beat<sup> G5</sup> whose `effect` is `bracket` or `focus`, although only the `signal` effect is meant to draw one.
   - A connector<sup>G6</sup> on a diagram without `focusAt` can start while an earlier diagram's mark is still up.
   - `titleFrom` on a `cut` is accepted and ignored.
   - A held title can jump in size next to a settled statement<sup> G22</sup>.
   - A flip-then-split entrance without `durationInFrames` is checked as if the flip took no time, although it takes as long as the theme's<sup>G30</sup> fast whip movement (its whip duration). A split authored before the flip ends passes validation and then starts later than stated.
   - **Recommendation:** Merge as is and close them in a follow-up, because no built-in film depends on them and each needs its own decision about what to refuse.
     - **No action required.** The change already behaves as listed; a ticket is optional.
   - **Alternative:** Fix the gaps before merging.
     - **Required before merging:** the author adds the refusals in `validateBodyTransition.ts`, `validateBeatDiagrams.ts` and `StoryboardValidation.ts` under `apps/ava-video-producer/src`, with a test for each.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. No database is needed. From the repository root, move into the video producer.

   ```sh
   cd apps/ava-video-producer
   ```

2. Start the gallery<sup>G11</sup>.

   ```sh
   pnpm showcase
   ```

3. Open the status cycle<sup> G25</sup>.

   > http://localhost:4173/motion.html#status-cycle

4. Drag **Preview frame** to the end. Look for a check mark and `100%`.
5. In **Details**, set **Terminal Outcome** to `neutral`.
   - **Before this change:** every cycle ended with a check mark and a full bar.
   - **Now:** a dot replaces the check and the figure reads `99%`.
6. Open the sealed handoff and drag **Preview frame** from start to end. The envelope closes before it moves and opens only after it lands.

   > http://localhost:4173/motion.html#sealed-handoff

7. Open the minimum-count map and drag to the end. Cell A is hatched, cell C shows a reported zero and cell D shows no data.

   > http://localhost:4173/motion.html#minimum-count-map-suppression

8. In a second terminal in the same directory, render the causal signal stills.

   ```sh
   pnpm video preview storyboards/explainers/study-causal-signal.json
   ```

9. Open `out/causal-signal/preview/index.html`.
   - **Before this change:** the signal line crossed the product field and the sum's working was unlabelled.
   - **Now:** the line runs beside the field to a card, and a tile reads `Illustrative total: 10 kits`.
10. Render the wipe<sup>G32</sup> and aperture<sup>G1</sup> studies<sup>G28</sup> and open each `preview/index.html`. No still shows two sets of words on top of each other.

    ```sh
    pnpm video preview storyboards/explainers/study-occlusion-wipe.json
    ```

    ```sh
    pnpm video preview storyboards/explainers/study-aperture-detail.json
    ```

11. Make a copy of the wipe<sup>G32</sup> study<sup>G28</sup> with a body-scope cut and validate it.

    ```sh
    python3 - <<'PY'
    import json
    film = json.load(open("storyboards/explainers/study-occlusion-wipe.json"))
    film["shots"][0]["props"]["beats"][1]["transition"] = {"kind": "cut", "frames": 0, "scope": "body"}
    json.dump(film, open("/tmp/cut-body.json", "w"))
    PY
    ```

    ```sh
    pnpm video validate /tmp/cut-body.json
    ```

    Validation fails with `A cut has no overlap for a still title`.

12. The zero-seed<sup>G21</sup> fix (§4.1) and the early-dot fix (§4.2) have no dependable path through the gallery<sup>G11</sup>. Run their tests.

    Zero seed<sup>G21</sup>: it shows only with a custom theme<sup>G30</sup> that sets the seed to 0, so the test run is how to check it.

    - **Before this change:** with such a theme<sup>G30</sup>, the same box could have one outline in the preview and another in the finished video.
    - **Now:** every render process draws the same outline.

    Early dot: the tests cover the shared line component.

    - **Before this change:** a dot sat at the start of a connecting line before the line was due.
    - **Now:** nothing shows until the line starts drawing.

    ```sh
    node --import tsx scripts/requireLicense.ts
    ```

    ```sh
    node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-concurrency=1 src/videoTheme/getSketchPathsFromShape/getSketchPathsFromShape.test.ts src/stock/graphics-common/DrawPath/DrawPath.test.tsx
    ```

    A pass reports no failed tests.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Aperture | A transition<sup>G31</sup> in which a circle opens to reveal the next part of the film. |
| **G2** Beat (beats) | One stretch of a film with its own title and content: a stock animation<sup> G26</sup>, the Avandar product, or a statement. |
| **G3** Camera | The virtual viewpoint of a film, which can zoom and pan over a diagram or product screen. |
| **G4** Catalogue | Motion Atlas's<sup> G13</sup> list of animations and film examples, each with a written description of what it shows. |
| **G5** Composite beat | A beat<sup>G2</sup> that shows the product with explanatory diagrams drawn over it. |
| **G6** Connector | A line in a film running from a control on the product screen to the card that explains it. |
| **G7** Contract | The object that describes one preset<sup>G16</sup> to the rest of the video producer, including what input it accepts. |
| **G8** Cue (cues) | The frame at which something is due to happen, usually timed to the words spoken or shown. |
| **G9** Curve (easing curve) | The rule, chosen by the video theme<sup> G30</sup>, for how fast a movement goes at each point; it may dip back or swing past its end. |
| **G10** Film plan | The authored list of beats<sup>G2</sup> that makes up a film, held inside one storyboard<sup>G27</sup> shot<sup>G23</sup>. |
| **G11** Gallery | The browser pages where a person previews any animation at any frame. |
| **G12** Morph | A transition<sup>G31</sup> in which a rectangular opening grows until it shows the whole of the next beat's<sup>G2</sup> picture. |
| **G13** Motion Atlas | The video producer's browsable catalogue<sup>G4</sup> of animations and films. |
| **G14** Overlap | The frames during a transition<sup>G31</sup> when both the old and the new beat<sup>G2</sup> are on screen. |
| **G15** Port | The small circle on a card's edge where a connector<sup>G6</sup> ends. |
| **G16** Preset (presets) | One ready-made stock animation<sup> G26</sup> that an author fills with their own words and values. The project's docs also call it a motion. |
| **G17** Product segment | A stretch of a film that shows real Avandar screens performed on fictional data. |
| **G18** Reenactment | Real Avandar screens performed by code, frame by frame; not a screen recording. |
| **G19** RoughJS | The drawing library that gives outlines their hand-drawn wobble. |
| **G20** Scene (scenes) | A reusable layout that draws one shot<sup>G23</sup> of a storyboard<sup>G27</sup>, such as a graph or a tilted product window. |
| **G21** Seed | A number that fixes which random wobble a hand-drawn outline gets; the same seed draws the same outline. |
| **G22** Settled statement | A closing statement that stands still in its final arrangement from its beat's<sup>G2</sup> first frame. |
| **G23** Shot | One entry in a storyboard<sup>G27</sup>, drawn by one scene<sup>G20</sup>. |
| **G24** Spatial move | A transition<sup>G31</sup> in which the old picture slides away as the new one slides in. |
| **G25** Status cycle | The animation that steps one item through two or three named states. |
| **G26** Stock animation (stock beat, stock diagram) | An animation from the ready-made preset<sup>G16</sup> collection, as opposed to real product screens. |
| **G27** Storyboard (storyboards) | The authored file listing a video's shots<sup>G23</sup> in order. |
| **G28** Study (studies) | A short built-in film that demonstrates one technique. |
| **G29** Tempo | A video theme<sup> G30</sup>'s overall speed setting for motion. |
| **G30** Theme (video theme) | The set of colours, lines, motion curves<sup>G9</sup> and timing that decides how a video looks and moves. |
| **G31** Transition | The change from one beat<sup>G2</sup> to the next. |
| **G32** Wipe | A transition<sup>G31</sup> in which an edge sweeps across the screen, uncovering the next beat<sup>G2</sup> behind it. |

</small>
