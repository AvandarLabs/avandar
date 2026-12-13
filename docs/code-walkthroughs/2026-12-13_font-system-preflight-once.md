# Video and motion commands check text fit once, and each check measures each piece of text once

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>17</td><td>Insertions (+)</td><td>464</td></tr>
> <tr><td>Added</td><td>1</td><td>Deletions (-)</td><td>171</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+293</td></tr>
> </table>

</small>

## 1. Purpose

Before a producer's<sup>G13</sup> `npm run video -- render <plan>` or `npm run motion -- render <preset>` draws anything, the command checks that every caption, title and stock graphic<sup>G25</sup> label fits its box under the chosen theme<sup>G32</sup>, and checks stock graphics on every frame of their 180-frame loop. That entry check<sup>G5</sup> stayed, but the helpers each command called then checked the same input again: `video render` checked the plan three times, twice before the step that requires a preview and once more after staging<sup>G21</sup>, and `motion render all` ran 340 checks over 61,200 stock frames<sup>G24</sup>, about 71 seconds of checking under the Classic theme before any rendering started. Separately, one text fit check<sup>G29</sup> of the Linked Parameter Rehearsal stock preset under the Figtree Studio theme took about 1.2 seconds, 18.6 times as long as the median preset's check, because every frame measured the same labels again. Nothing a producer renders or exports changes, and no input that was accepted before is refused now; the one new refusal is of previews made before this branch (§7). The commands reach their first step after the check sooner.

This change:

- Makes each `video` and `motion` preview and render command check text fit<sup>G29</sup> once, at its entry point, with the theme<sup>G32</sup> loaded from disk once (§4).
- Makes one text fit check<sup>G29</sup> measure each distinct piece of text once, however many frames draw it (§5).
- Keeps the two caches of stock text fit<sup>G29</sup> results, which measurements show still save repeated checks, and documents what each saves (§6).
- Makes `video render` and `motion render` refuse every preview made before this branch until it is regenerated (§7).
- Also ships this change's design spec and implementation plan, and a one-sentence update to each of two producer<sup>G13</sup> docs (§3).

## 2. Background technical context

```text
apps/ava-video-producer/
├── scripts/
│   ├── video/
│   │   ├── runVideoCommand.ts                  (changed)
│   │   ├── runPictureCommand.ts                (changed)
│   │   ├── preview/                            (changed)
│   │   └── render/                             (changed)
│   ├── motion/
│   │   ├── previewMotionRequests.ts            (changed)
│   │   ├── runMotionCommand.ts                 (changed)
│   │   └── renderMotionRequests.ts             (changed)
│   └── MotionRequests/MotionRequests.ts
└── src/
    ├── showcase/textFit/
    └── stock/
        ├── registry/stockRenderers/
        └── textFit/
            ├── getStockFitFromParsedRequest.ts (changed)
            ├── getRenderedTextFitReport/       (changed)
            └── getTextFitInsideOwnBounds.ts
```

<small>

| Unit | What it is |
| --- | --- |
| `runVideoCommand` | Runs one `npm run video` command on a plan. For `validate`, `preview` and `render` it loads the chosen theme<sup>G32</sup> and calls `validate()` in the same folder, the video tool's entry text fit check<sup>G29</sup>. |
| `runPictureCommand` | Runs `video preview` or `video render` after `validate()` has passed, by applying the theme<sup>G32</sup> to the plan and calling `preview()` or `render()`. |
| `preview/` | `preview()` draws sample stills and a contact sheet<sup>G3</sup> for a plan under `out/<plan id>/preview`, and writes the manifest whose fingerprint<sup>G6</sup> `video render` requires. |
| `render/` | `render()` requires a matching preview, stages the props file<sup>G14</sup> and assets, and calls `runPictureRender`, which runs the shared render script that renders and encodes the picture<sup>G11</sup> and checks its frames with the frame gate<sup>G8</sup>. |
| `previewMotionRequests` | Writes sample stills, a contact sheet<sup>G3</sup> and a manifest for each preset<sup>G25</sup> named on a `motion preview` command, under `out/motion/preview/`. |
| `runMotionCommand` | Runs one `npm run motion` command after the licence check: `list` shows the presets, and `preview` and `render` work on the requests `MotionRequests.fromArgs` returns. |
| `renderMotionRequests` | Renders each preset<sup>G25</sup> named on a `motion render` command, checks its frames with the frame gate<sup>G8</sup>, and delivers it under `out/motion/deliveries/`, after checking that it has a current preview. |
| `MotionRequests` | Turns the preset<sup>G25</sup> names on a `motion` command line into stock requests<sup>G26</sup>, each with its theme<sup>G32</sup> and source hash<sup>G28</sup>. Its `fromArgs` is the motion tool's entry text fit check<sup>G29</sup>. |
| `showcase/textFit` | The two text fit checks<sup>G29</sup> the command-line tools and the showcase<sup>G17</sup> call: `getStoryboardTextFitReport` checks a plan's shots, captions and stock requests<sup>G26</sup>, and `getStockRequestTextFitReport` checks one stock request. |
| `stockRenderers` | The registry that maps each stock preset<sup>G25</sup> name to the component that draws one frame of it. The new tests count stock frames<sup>G24</sup> by wrapping one of its entries. |
| `getStockFitFromParsedRequest` | Where both of those checks get one stock request's<sup>G26</sup> text fit<sup>G29</sup> report. It holds the stock fit cache<sup>G23</sup> (`LAST_RENDER`) and otherwise calls `getRenderedTextFitReport`. |
| `getRenderedTextFitReport` | Renders each selected frame of one stock request<sup>G26</sup> to static markup and returns the request's text fit<sup>G29</sup> report. A collector<sup>G1</sup> from `createTextFitCollector` receives each piece of text a frame draws and records any overflow with that frame. |
| `getTextFitInsideOwnBounds` | Measures one piece of text against its box and returns its layout or an overflow issue. The text fit check<sup>G29</sup> and the drawing primitives<sup>G31</sup> `Text` and `FitText` both call it. |

</small>

## 3. Shape of the solution

The change has two independent strands that change behaviour, both about the text fit check<sup>G29</sup>. §4 removes repeated checks: the command-line tools stop calling the text fit check from helpers that run after the entry check<sup>G5</sup> has already passed. §5 makes each remaining check cheaper: inside one check, a piece of text drawn on many frames is measured once. §6 changes no behaviour: it documents the two caches of text fit results that stay. The branch also adds the design spec and implementation plan under `docs/superpowers/`, and updates one sentence in each of `apps/ava-video-producer/docs/video-pipeline.md` and `apps/ava-video-producer/docs/font-system/paint-measured-conversion.md` to say the checks run once. §4 speeds up the command-line tools only; §5 speeds up every caller of the stock text fit check, including Motion Atlas<sup>G10</sup> in the browser and the rest of the showcase<sup>G17</sup>.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 400}}}%%
flowchart TD
  CLI["npm run video -- preview or render<br/>npm run motion -- preview or render"]
  ENTRY["Entry text fit check, every frame<br/>video: validate()<br/>motion: MotionRequests.fromArgs"]
  HELPERS["Helpers that stage and render<br/>preview(), render(), runPictureRender()<br/>previewMotionRequests, renderMotionRequests<br/>no text fit check after this change"]
  CHECK["getRenderedTextFitReport<br/>renders each stock frame to static markup<br/>and measures every text slot it draws"]
  MEMO["Per-check memo<br/>one measurement per distinct slot"]
  CLI --> ENTRY
  ENTRY -->|"passes:<br/>the command continues"| HELPERS
  ENTRY -->|"each stock shot or preset"| CHECK
  CHECK -->|"each slot a frame draws"| MEMO
```

> *The entry check<sup>G5</sup> is now the only text fit check<sup>G29</sup> the command-line process runs before staging<sup>G21</sup>, and inside it every stock graphic<sup>G25</sup>'s text is measured once per distinct slot<sup>G18</sup>.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **slot<sup>G18</sup>** | One piece of text a stock graphic<sup>G25</sup> draws, with its font, size and box, as the text fit check<sup>G29</sup> sees it. |
> | **staging<sup>G21</sup>** | Writing the props file<sup>G14</sup> and copying assets into the output folder before Remotion<sup>G15</sup> renders. |

## 4. Each video and motion preview or render command checks text fit once, at its entry point

This strand is about which code runs the text fit check<sup>G29</sup> in the command-line tools. Both tools already checked every frame at their entry point; this strand deletes the later checks that repeated it.

### 4.1 The video command loads the theme from disk once and checks the plan once, in validate()

**File: `apps/ava-video-producer/scripts/video/runVideoCommand.ts`**

```typescript {10-15,19}
async function _runValidatedCommand({
  ...
}: ...): Promise<void> {
  await match(command)
    .with("plan", async () => {
      await validate({ plan, workspace });
      console.log("Plan artifacts:", await exportPlan({ plan, workspace }));
    })
    .with("validate", "preview", "render", async (themedCommand) => {
      // One snapshot serves the entry text fit check in `validate()` and the
      // picture.
      const theme = await loadVideoThemeSnapshot({
        request: { id: options.theme ?? "classic" },
      });
      await validate({ plan, workspace, theme });
      await match(themedCommand)
        .with("validate", () => { ... })
        .with("preview", "render", () => {
          return runPictureCommand({ options, plan, theme, workspace });
        })
        .exhaustive();
    })
    .exhaustive();
}
```

`validate()` calls `getStoryboardTextFitReport` with `frameCoverage: "all"`, so it checks every shot, caption and stock request<sup>G26</sup> on every frame. Before this change, `runPictureCommand` loaded the theme<sup>G32</sup> from disk a second time, and then three helpers checked the plan again on the 19 sampled frames<sup>G16</sup>: `preview()`, `render()`, and `runPictureRender()`, which `render()` calls after staging<sup>G21</sup>. `runPictureRender` also had a fallback that read the theme back out of the props file<sup>G14</sup> it had just written, reached only by one integration test. All three checks, the `assertTextFitReport` and `getStoryboardTextFitReport` imports in each file, the fallback, and `runPictureRender`'s `theme` option are gone. `preview()` and `render()` still take `theme`, because both still use it: `fingerprintThemedPlan` puts the resolved theme hash into the preview proof<sup>G12</sup>, `preview()` draws its stills with it, and `render()` writes it into the props file.

The rewrite of `_runValidatedCommand` keeps every command's output and refusals, case by case:

| Command | Before | After |
| --- | --- | --- |
| `plan` | No theme<sup>G32</sup> loaded; `validate()` under its Classic default; export | The same |
| `validate` | Theme<sup>G32</sup> loaded; `validate()` with it; summary printed | The same |
| `preview`, `render` | Theme<sup>G32</sup> loaded; `validate()` with it; `runPictureCommand` loads the same theme id again | Theme<sup>G32</sup> loaded; `validate()` with it; `runPictureCommand` receives that snapshot |

The one difference, in the last row, is the reason for passing the snapshot: two loads of the same theme<sup>G32</sup> id can disagree only if the theme file changes while the command runs. With one snapshot, the check and the picture<sup>G11</sup> use the same theme by construction.

The deleted sampled checks could not find anything the entry check<sup>G5</sup> missed. Every one of the 170 stock presets<sup>G25</sup> loops over 180 frames, and the 19 sampled frames<sup>G16</sup> (`DEFAULT_TEXT_FIT_FRAMES`: every tenth frame plus frame 179) all lie inside that loop, so a sampled check after an all-frame check of the same plan under the same snapshot re-runs a subset of frames that have just passed. The checks of captions and stage shots<sup>G20</sup> read no frame list, so a sampled check of them repeats the all-frame check exactly.

### 4.2 The motion command checks each preset once, in MotionRequests.fromArgs

`MotionRequests.fromArgs` parses each selected preset<sup>G25</sup>'s request and checks it with `getStockRequestTextFitReport({ frameCoverage: "all", ... })` before returning it. `previewMotionRequests` then checked each request again on the sampled frames<sup>G16</sup>, and `renderMotionRequests` checked each again on every frame. Both checks are gone, and each function's docstring now says it expects requests from `fromArgs`.

For a single preset<sup>G25</sup>, `renderMotionRequests`'s repeat cost nothing, because the stock fit cache<sup>G23</sup> (§6) answered it. For `motion render all` the cache could not: it keeps one entry per theme source<sup>G34</sup> and frame coverage<sup>G7</sup>, and all 170 requests share the one theme source built from the snapshot `fromArgs` loaded, so every request evicted the previous one and both checks rendered all 180 frames of all 170 presets.

`runMotionCommand.ts`'s private `_main()` is now the exported `runMotionCommand(argv = process.argv.slice(2))`, mirroring the existing `runVideoCommand(argv)`, so a test can run the `motion` command in the test's own process. It still calls `requireLicense()` first, and the script's direct-run guard calls it with no argument.

### 4.3 The headless browser that draws the picture still checks text fit after the command's entry check

The entry check<sup>G5</sup> is the last text fit check<sup>G29</sup> the command-line process itself runs before staging<sup>G21</sup>. It is not the last check overall: the Remotion<sup>G15</sup> compositions<sup>G2</sup> that draw the picture<sup>G11</sup> (`ThemedStoryFilm` for a video, `StockClip` for a motion preset<sup>G25</sup>) run their own text fit check in the headless browser Remotion renders with, and the text primitives<sup>G31</sup> refuse overflowing text as they draw. Neither is changed here. The showcase's<sup>G17</sup> own entry points (film load, export request, export job, caption request) each keep their single check.

### 4.4 Measured: each preview or render command now checks each plan or preset once, and `motion render all` renders half as many stock frames

Counts come from V8 precise coverage of `getStoryboardTextFitReport` and `getStockRequestTextFitReport` calls and a frame counter around `stockRenderers`, with each command stopped at its first step after the check, under Classic. `motion-reference` is the tracked plan `storyboards/motion-reference.json`, which has three stock shots<sup>G27</sup>.

| Command | Checks before | Stock frames before | Checks after | Stock frames after |
| --- | ---: | ---: | ---: | ---: |
| `video validate storyboards/motion-reference.json` | 1 | 540 | 1 | 540 |
| `video preview storyboards/motion-reference.json` | 2 | 597 | 1 | 540 |
| `video render storyboards/motion-reference.json` | 2 (a third, in `runPictureRender` after staging<sup>G21</sup>, lies past the stop point and is not counted) | 597 | 1 | 540 |
| `motion preview metric-counter` | 2 | 199 | 1 | 180 |
| `motion render metric-counter` | 2 | 180 | 1 | 180 |
| `motion render all` | 340 | 61,200 | 170 | 30,600 |

`motion render all`'s time from command start to its first step after the check fell from a median of 71,210 ms to 30,401 ms over three runs each (0.43 of the time). Part of that drop is §5's memo<sup>G9</sup>, which every remaining check also benefits from.

### 4.5 Tests that an overflowing input is refused now run the commands instead of the helpers

A helper that no longer checks cannot be tested for refusing, so the tests that called `preview()`, `runPictureRender()` and `renderMotionRequests()` directly with an overflowing input were deleted or restated, and `scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts` tests the commands instead. It runs them in process with an inert licence file from `tests/LicenseFixtures.ts`, and uses a real Classic overflow: the `word-reveal` preset<sup>G25</sup> with the masked word `"WWWWWW"`, refused as `word-overflow`.

| Test | What it proves |
| --- | --- |
| `video render rejects an overflowing field before requiring preview proof` | `video render` refuses at the entry check<sup>G5</sup>, before the preview proof<sup>G12</sup> step |
| `video preview stops at an overflowing field before staging` | `video preview` refuses and creates no `out/<plan id>/preview` folder |
| `video render checks each stock frame once before requiring preview proof` | A fitting `metric-counter` shot renders exactly 180 frames before `video render` stops at the missing preview; the start revision<sup>G22</sup> rendered 199 |
| `motion render rejects an overflowing field before requiring a preview` | `motion render` refuses at `input.words.0.word` |
| `motion preview renders no stock frame between its entry check and verifying stock sources` | 180 frames in `fromArgs`, then 0 in `previewMotionRequests` before it stops on a deliberately stale source hash<sup>G28</sup>; the start revision<sup>G22</sup> rendered 19 |
| `motion render renders no stock frame between its entry check and requiring a preview` | The same for `renderMotionRequests`, with a copied theme<sup>G32</sup> so the stock fit cache<sup>G23</sup> cannot hide a repeat; the start revision<sup>G22</sup> rendered 180 |

The two motion tests call the helpers with a `sourceHash` of `"stale"`, which makes each stop at its first step after the removed check, before anything is staged, so the frame count isolates the removed check.

## 5. Within one text fit check, each distinct piece of text a stock preset draws is measured once, however many frames draw it

This strand is independent of §4. It changes the shared function every stock text fit check<sup>G29</sup> runs, `getRenderedTextFitReport`, so it speeds up the command-line tools, Motion Atlas's<sup>G10</sup> text fit results and the rest of the showcase<sup>G17</sup> alike.

### 5.1 One sampled text fit check of the Linked Parameter Rehearsal stock preset under Figtree Studio took about a second because its frames made 5,377 measurements of 285 distinct pieces of text

`getRenderedTextFitReport` renders each selected frame of a stock graphic<sup>G25</sup> to static markup. Every text element the graphic draws reports a slot<sup>G18</sup> to a collector<sup>G1</sup>, which measures it with `getTextFitInsideOwnBounds` and records any overflow with the current frame. Many presets draw the same slot on every frame. Linked Parameter Rehearsal's value labels also measure their whole loop envelope (every value the label shows across the 180-frame loop) on each frame, so that the 19 sampled frames<sup>G16</sup> cannot miss a wider value between samples. One sampled check of it under Figtree Studio made 5,377 slot measurements for 285 distinct slots. The 285 distinct slots exceed the 128 entries of the text metrics cache<sup>G30</sup> (`TEXT_METRICS_LIMITS.cacheEntries`), the shared cache of text measurements that discards its oldest entry when full, so most measurements missed it and laid the text out again. Bar Race does the same in `useRacingBarValueFit`. The median preset repeats its measurements too, with fewer distinct slots.

### 5.2 Each text fit check keeps a map from each piece of text's measurement input, written as JSON, to its first measurement

**File: `apps/ava-video-producer/src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`**

```typescript {6,10-12}
export function getRenderedTextFitReport(
  options: Readonly<Options>,
): TextFitReport {
  ...
  // Frames repeat most slots, and equal keys mean equal measurement input.
  const measuredSlots = new Map<string, StockTextLayoutResult>();
  const collector = createTextFitCollector(request.preset, (slot) => {
    onSlot?.(slot);
    const key = _buildSlotKey(slot);
    const measured = measuredSlots.get(key) ?? getTextFitInsideOwnBounds(slot);
    measuredSlots.set(key, measured);
    return measured;
  });
  ...
}
```

The map is created inside the call and discarded with it, so a memo<sup>G9</sup> entry never outlives one check and never crosses themes<sup>G32</sup>, requests or frame coverages<sup>G7</sup>. Drawing is untouched: `measureSlotForPaint`, `Text` and `FitText` call `getTextFitInsideOwnBounds` directly, without a collector<sup>G1</sup>.

The memo<sup>G9</sup> replaces only the measurement. `createTextFitCollector`'s recorder wraps the function above and still runs on every report from every frame: it records each issue with the current frame, and keeps the first layout per slot id<sup>G19</sup> in `report.layouts`. So a slot<sup>G18</sup> that overflows on frames 0 to 179 still lists all those frames in the report, as before. The test `a repeated overflowing slot records its issue on every frame that draws it` pins that.

### 5.3 The map key tells NaN, Infinity and -0 apart, which plain JSON.stringify writes as null or 0

**File: `apps/ava-video-producer/src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`**

```typescript
function _buildSlotKey(slot: TextSlot): string {
  return JSON.stringify(slot, (_key, value: unknown) => {
    const isUnstableNumber =
      typeof value === "number" &&
      (!Number.isFinite(value) || Object.is(value, -0));
    return isUnstableNumber
      ? { number: Object.is(value, -0) ? "-0" : String(value) }
      : value;
  });
}
```

A memo<sup>G9</sup> hit is safe only when two slots<sup>G18</sup> with the same key would measure the same. `getTextFitInsideOwnBounds` is a pure function of the slot, and a `TextSlot` holds only plain data (strings, numbers, booleans, the resolved type style, bounds and hints), so equal JSON means equal input, with one gap: `JSON.stringify` writes `NaN`, `Infinity` and `-Infinity` as `null`, and `-0` as `0`. Without the replacer, a slot whose width came out `NaN` would share a key with one whose width came out `Infinity`, since both become `null`, and a `-0` offset would share a key with a `0` offset. The replacer writes each of those numbers as a tagged object instead:

| Slot field value | Plain `JSON.stringify` | `_buildSlotKey` |
| --- | --- | --- |
| `48` | `48` | `48` |
| `NaN` | `null` | `{"number":"NaN"}` |
| `Infinity` | `null` | `{"number":"Infinity"}` |
| `-0` | `0` | `{"number":"-0"}` |

The test `slots sharing a slot id but differing in text or in one number get distinct results` checks that slots<sup>G18</sup> with the same slot id<sup>G19</sup> but different text, or a font size one larger, get distinct results.

A memo<sup>G9</sup> hit returns the same result object an earlier frame received, so a reader that wrote into a measured layout would change what later frames see. The implementation searched the readers of measured layouts (`measureSlotForPaint`, the drawing primitives<sup>G31</sup>, the presets that read `fitted.slot`) and found none that writes into one. The conversion gate<sup>G4</sup>, which renders all 170 presets and compares each against its recorded markup and verdict, passed with 0 failures on the branch before the code review fixes. Those fixes rewrote `_buildSlotKey`'s replacer as one conditional expression that returns the same value for every input, and left the rest of the memo as it was.

### 5.4 Measured: a sampled check of Linked Parameter Rehearsal under Figtree Studio and Inter Studio drops from about 18.6 times the median preset's time to under 3 times

One sampled check<sup>G16</sup> of each preset<sup>G25</sup>'s default input, median of 5 runs, with each preset's time also given as a multiple of the same run's median over all 170 presets:

| Preset and theme | Before | After |
| --- | ---: | ---: |
| Linked Parameter Rehearsal, Figtree Studio | 1,172.3 ms (18.55x) | 139.1 ms (2.65x) |
| Linked Parameter Rehearsal, Inter Studio | 1,114.7 ms (18.69x) | 134.1 ms (2.81x) |
| Linked Parameter Rehearsal, Classic | 32.8 ms (1.16x) | 27.8 ms (1.11x) |
| Bar Race, Figtree Studio | 248.8 ms (3.94x) | 90.9 ms (1.73x) |
| Reject and Replace, Figtree Studio | 41.4 ms (0.66x) | 36.5 ms (0.70x) |
| Median of 170 presets, Figtree Studio | 63.2 ms | 52.4 ms |

The design spec set the goal of Linked Parameter Rehearsal and Reject and Replace at or below 5 times the median under Classic, Figtree Studio and Inter Studio [1]; both meet it. Reject and Replace was already below the median before this change. The all-frame check of all 170 presets under Figtree Studio fell from 100,953 ms to 64,081 ms (0.63 of the time).

## 6. The stock fit cache and Motion Atlas's fit cache stay, because measurements show each still saves repeated text fit renders

This strand changes no behaviour: it documents two caches that a review of the font system proposed removing, after measuring that each still saves work. Each now has a docstring naming the repeat it saves.

| Cache | Where | What it saves, measured on this branch |
| --- | --- | --- |
| Stock fit cache<sup>G23</sup> (`LAST_RENDER`) | `src/stock/textFit/getStockFitFromParsedRequest.ts` | The second check of a stock film right after its entry check<sup>G5</sup>: `FilmComposition` after `useGatedFilmReadiness` when the showcase<sup>G17</sup> plays a stock film live in the browser, and `renderFilm` after the showcase export request. Replays of each sequence for `stock-metric-counter` made 3 film checks (the film load's own check, then the replayed pair) and called `getRenderedTextFitReport` 2 times, so the pair cost one render  |
| Motion Atlas's<sup>G10</sup> fit cache (`STOCK_FIT_REPORT_CACHE`) | `src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts` | Checks repeated as a user browses Motion Atlas<sup>G10</sup>: opening a preset<sup>G25</sup> larger after seeing it among the other presets, switching to another theme<sup>G32</sup> and back, and opening the same preset a second time. Those three sequences called `getRenderedTextFitReport` 2, 4 and 2 times with the cache, against 3, 6 and 4 without it |

The stock fit cache<sup>G23</sup> cannot answer Motion Atlas's<sup>G10</sup> repeats: every view of a preset<sup>G25</sup> in Motion Atlas builds its own theme snapshot<sup>G33</sup> object, and a new one whenever the theme<sup>G32</sup> changes, while the stock fit cache is keyed by the theme source<sup>G34</sup> built from that one object.

## 7. Interface changes

No command prints anything new, and no refusal message changes. One effect is visible to a producer<sup>G13</sup>: `video render` and `motion render` refuse every preview made before this branch.

`video render` requires a complete preview whose fingerprint<sup>G6</sup> matches. `fingerprintPlan` (`scripts/lib/planHelpers/fingerprintPlan.ts`) hashes every source file under `src/` and under `scripts/video/`, among other folders, into `rendererSha256`, so that a preview only unlocks a render of the same renderer code. This branch edits files in both folders, including `runPictureRender.ts`, `render.ts`, `preview.ts` and `getRenderedTextFitReport.tsx`. Even the docstring-only edits change the hash. So a `video render` of a plan previewed before this branch stops with:

> Plan, renderer or media changed after preview; regenerate and inspect the preview

The motion side behaves the same way for a different reason. A motion preview's folder under `out/motion/preview/<preset>/` is named by a configuration hash that includes the stock source hash<sup>G28</sup>, which `StockFingerprintModule` computes over `src/stock`, `scripts/motion` and other folders this branch edits. So `motion render <preset>` no longer finds the old preview and stops with:

> Run and inspect matching preview first: <preset>

Running `video preview` or `motion preview` again produces a preview that unlocks the render. The fingerprint<sup>G6</sup> refuses these previews by design, and the cost is one preview per plan or preset<sup>G25</sup> in flight when the branch lands.

## 8. Decisions

- **The video preview and render commands drop all three later checks and the fallback that re-read the theme<sup>G32</sup> from the staged props file<sup>G14</sup>, rather than only `runPictureRender`'s check.** Keeping the sampled checks in `preview()` and `render()` would add 57 frames for `motion-reference` (11 percent) and re-run frames the entry check<sup>G5</sup> has just passed. Evidence that would reverse it: a caller of `preview()` or `render()` that does not go through `validate()` first.
- **One video command loads the theme<sup>G32</sup> once, in `_runValidatedCommand`, rather than again in `runPictureCommand`.** A second disk load was the only way the check and the picture<sup>G11</sup> could see different themes. Nothing recorded would reverse it.
- **The map that reuses each piece of text's measurement lives in `getRenderedTextFitReport`, which every stock text fit check<sup>G29</sup> runs, rather than in the two slow presets or in a larger text metrics cache<sup>G30</sup>.** The repeated measurement is shared behaviour that the two presets amplify, so a fix in either preset<sup>G25</sup> would help only that preset, and the text metrics cache is shared with stage and caption text and clones on every hit. Evidence that would reverse it: a slot<sup>G18</sup> field that JSON cannot represent, or a reader that mutates a measured layout.
- **The stock fit cache<sup>G23</sup> and Motion Atlas's<sup>G10</sup> fit cache both stay rather than being removed (§6).** Each still saves renders in the measured sequences. Evidence that would reverse it: a re-run in which either cache no longer saves a render.
- **The tests that prove an overflowing input is refused run the `video` and `motion` commands in process, rather than spawning the command-line tools or keeping a check in the helpers as defence in depth.** Running in process is faster and lets a test count frames, and the command is what a producer<sup>G13</sup> runs. A frame-counting test turns red if a check comes back in `render()` before its preview step, in `previewMotionRequests` or in `renderMotionRequests`. No test counts frames in `preview()` or in `runPictureRender()`, so a check restored there would pass every test. No evidence that would reverse the choice of in-process runs was recorded, but a difference between an in-process run and the spawned command-line tool, such as in argument or environment handling, would reverse it.

## 9. Deliberately not handled

- **The code diff is not a net deletion.** The design aimed for one: about 45 lines out, about 6 in. Excluding tests and documentation, the 11 changed code files measure +94/-93 at the last commit before the code review fixes, and +99/-93 at the reviewed head. The memo<sup>G9</sup>, its key function and the docstrings on both caches and every changed helper add back about as much as the deleted checks remove.
- **`motion render all` still cannot finish.** At the start revision<sup>G22</sup> it exited with `EMFILE: too many open files` after its text fit check<sup>G29</sup> and before staging<sup>G21</sup>: `renderMotionRequests` starts 170 `StockFingerprintModule.fromRequest` calls together, and each re-reads and re-hashes every stock source file. That code is unchanged here, so the failure is expected to remain, though the full command was not re-run on this branch. `motion preview all` likely fails the same way through `verifySources`. This predates the branch and is deferred as high-priority follow-up work, to be fixed by hashing the sources once per command with its own test (decision M6-D10 in the design spec [1]). The timings in §4.4 stop at the first step after the check, so the failure does not affect them.
- **The text fit check<sup>G29</sup> each Remotion<sup>G15</sup> composition<sup>G2</sup> runs before drawing, and the refusal of the `Text` and `FitText` components to draw overflowing text, are unchanged** (§4.3).
- **The showcase<sup>G17</sup> export request still checks twice:** film load checks the sampled frames<sup>G16</sup>, then the request checks every frame. These are two entry points chained in one request, not a helper repeating a check, and the sampled pass costs about a tenth of the all-frame pass.
- **The stock fit cache<sup>G23</sup> still keeps one entry per theme source<sup>G34</sup>,** so it never answers for a film with two or more stock requests<sup>G26</sup> on one source. Keying it by request was considered and left out.
- **The full producer<sup>G13</sup> suite, type check and lint were last run on the commit before the code review fixes** (4,833 of 4,833 tests passing).

## 10. Open questions

1. Should the full producer<sup>G13</sup> suite and the conversion gate<sup>G4</sup> be re-run on the reviewed head before merge? The code review fixes changed comments, test structure and the `_runValidatedCommand` dispatch, and rewrote the memo<sup>G9</sup>'s key function `_buildSlotKey` in an equivalent form without changing what it returns, but the recorded runs predate them.
2. Is the cost in §7, one fresh preview per plan or preset<sup>G25</sup> in flight, acceptable to announce rather than avoid? The fingerprint<sup>G6</sup> has no way to ignore comment-only edits.

## 11. Sources

[1] "Font System M6: Preflight Runs Once per Command, Slow Presets Profiled (Design)", `docs/superpowers/specs/2026-12-10-font-system-preflight-once-design.md`, in this repository.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Run every command below from `apps/ava-video-producer`. Confirm `node --version` prints `v24.x`, the version the root `package.json` `engines` field requires; if it prints anything else, switch to Node 24 first (for example with `nvm use 24`). No database is involved.
2. Run the command-level tests. A pass prints `fail 0`.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts
   ```

3. Run the memo<sup>G9</sup> tests. A pass prints `fail 0`.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.test.ts
   ```

4. Run the restated preflight tests. A pass prints `fail 0`.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/video/__tests__/themedTextPreflight.integration.test.ts scripts/__tests__/validate-and-export-check-every-frame.integration.test.ts
   ```

5. The next steps run the real command-line tools, which require the producer<sup>G13</sup> licence file `.env.video-producer.local` at the repository root. Validate the tracked plan and look for `"valid": true` in the printed summary.

   ```sh
   npm run video -- validate storyboards/motion-reference.json
   ```

6. Try to render the same plan without a preview made on this branch.

   ```sh
   npm run video -- render storyboards/motion-reference.json
   ```

   - **Before this change:** with a preview made on the start revision<sup>G22</sup>, the render proceeded past the preview proof<sup>G12</sup>.
   - **Now:** the command stops with `Run preview before render; its complete manifest is missing` when no preview exists, or `Plan, renderer or media changed after preview; regenerate and inspect the preview` when the preview predates this branch.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Collector | The object a text fit check<sup>G29</sup> hands to a stock preset<sup>G25</sup> while rendering it. Every piece of text the preset draws reports its slot<sup>G18</sup> to the collector, which measures it and records any overflow with the current frame number. |
| **G2** Composition | The React component Remotion<sup>G15</sup> turns into video frames, such as `ThemedStoryFilm` for a plan or `StockClip` for one stock preset<sup>G25</sup>. |
| **G3** Contact sheet | One image that tiles a preview's sample stills, so a producer<sup>G13</sup> can inspect them at a glance. |
| **G4** Conversion gate | The script `scripts/textFit/comparePaintMeasured.mts`, which runs the text fit check<sup>G29</sup> on all 170 stock presets<sup>G25</sup> and compares each result with recorded baselines. It fails when any markup or verdict changes. |
| **G5** Entry check (entry text fit check) | The text fit check<sup>G29</sup> a command runs on every frame before it does anything else: `validate()` for the `video` tool, and `MotionRequests.fromArgs` for the `motion` tool. |
| **G6** Fingerprint | A hash a preview records of the plan, theme<sup>G32</sup>, media and renderer source files. A render compares it with a fresh hash and refuses when they differ. |
| **G7** Frame coverage | Which frames of a stock preset's<sup>G25</sup> loop a text fit check<sup>G29</sup> renders: the sampled frames<sup>G16</sup>, or all 180 (`frameCoverage: "all"`). |
| **G8** Frame gate | The check `scripts/checkFrames.ts` that the render script runs on the finished video before accepting it. |
| **G9** Measurement memo (memo) | The map one text fit check<sup>G29</sup> keeps from each slot's<sup>G18</sup> key to that slot's first measurement, so a slot drawn on many frames is measured once. It is discarded when the check returns. |
| **G10** Motion Atlas | The showcase<sup>G17</sup> page at `motion.html` that catalogues the stock presets<sup>G25</sup>, where a user can open a preset larger and switch themes<sup>G32</sup>. |
| **G11** Picture | The video a `video render` produces from a plan. |
| **G12** Preview proof | The complete preview manifest whose fingerprint<sup>G6</sup> `video render` requires. A render refuses to start when the manifest is missing or its fingerprint no longer matches. |
| **G13** Producer | A person who makes videos with this app by running its `video` and `motion` commands. |
| **G14** Props file | The JSON file `render()` writes for Remotion<sup>G15</sup>, holding the plan and the theme<sup>G32</sup> the composition<sup>G2</sup> draws with. |
| **G15** Remotion | The React library that renders the app's videos, frame by frame, in a headless browser. |
| **G16** Sampled frames (sampled check) | The 19 frames a quicker check renders out of a stock preset's<sup>G25</sup> 180-frame loop: every tenth frame plus frame 179 (`DEFAULT_TEXT_FIT_FRAMES`). |
| **G17** Showcase | The app's local website, started with `npm run showcase`, which plays films and stock presets<sup>G25</sup> live and exports videos on request. |
| **G18** Slot (text slot) | One piece of text a stock preset<sup>G25</sup> draws on one frame, with its font, size, position and box: everything the measurement reads. |
| **G19** Slot id | The name of a fixed text position in a stock preset<sup>G25</sup>, such as a row label. Slots<sup>G18</sup> with different text on different frames can share one slot id. |
| **G20** Stage shot | A shot in a plan that uses one of the app's built-in scenes, such as a title or a chart, rather than a stock preset<sup>G25</sup>. |
| **G21** Staging | Writing the props file<sup>G14</sup> and copying a plan's assets into the output folder before Remotion<sup>G15</sup> renders. |
| **G22** Start revision | The commit this branch starts from, `6f4774d19`, against which every "before" figure was measured. |
| **G23** Stock fit cache | `LAST_RENDER`: the last stock text fit<sup>G29</sup> report for each theme source<sup>G34</sup> and frame coverage<sup>G7</sup>. It answers a second check of the same stock request<sup>G26</sup> made right after the first. |
| **G24** Stock frame | One frame of a stock preset's<sup>G25</sup> loop, rendered to static markup for a text fit check<sup>G29</sup>. The frame counts in this document count these. |
| **G25** Stock preset (stock graphic, preset) | One of 170 ready-made animated graphics, such as `metric-counter` or Linked Parameter Rehearsal, each a 180-frame loop. A producer<sup>G13</sup> renders one with `motion` or places it in a plan. |
| **G26** Stock request | A stock preset's<sup>G25</sup> name plus its input values, such as the words of `word-reveal`. A text fit check<sup>G29</sup> checks one request. |
| **G27** Stock shot | A shot in a plan that shows a stock preset<sup>G25</sup>. |
| **G28** Stock source hash (source hash) | A hash of the source files stock presets<sup>G25</sup> are built from, computed by `StockFingerprintModule`. It is part of the configuration hash that names a motion preview's folder, so any edit to those files makes `motion render` miss the old preview. |
| **G29** Text fit check (text fit) | The check that every piece of text fits its box under the chosen theme<sup>G32</sup>. An overflow fails the command and lists the item, field and slot<sup>G18</sup>. |
| **G30** Text metrics cache | A cache shared by all text in the app that keeps up to 128 results for each kind of text measurement. It discards its oldest entry when full and returns a copy on every hit. |
| **G31** Text primitives (drawing primitives) | The components `Text` and `FitText`, which stock presets<sup>G25</sup> use to draw text. They refuse to draw text that overflows. |
| **G32** Theme | The visual style a video is rendered in, such as Classic (the default), Figtree Studio or Inter Studio. Fonts, sizes and spacing come from it, so text that fits under one theme can overflow under another. |
| **G33** Theme snapshot | The theme<sup>G32</sup> loaded from disk for one command, held as one object for the rest of the command. |
| **G34** Theme source | The in-memory object built once from each theme snapshot<sup>G33</sup> object. The stock fit cache<sup>G23</sup> is keyed by it, so two snapshots with identical content still get separate cache entries. |

</small>
