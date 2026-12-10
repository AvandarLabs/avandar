# Video producer fonts: every render and preview loads every curated font file, so no code works out which fonts a film needs (font system roadmap, milestone M3)

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>121</td><td>Insertions (+)</td><td>1,887</td></tr>
> <tr><td>Added</td><td>11</td><td>Deletions (-)</td><td>4,533</td></tr>
> <tr><td>Deleted</td><td>15</td><td>Net change</td><td>-2,646</td></tr>
> </table>

</small>

## 1. Purpose

The video producer draws the text of its films<sup>G8</sup> in two kinds of document<sup>G6</sup>: a Remotion<sup>G35</sup> render, a headless browser page whose frames become an MP4, and a live preview in the showcase<sup>G43</sup>, the producer's local website (`pnpm showcase`) for browsing, theming and exporting<sup>G7</sup> motions and films. Before this change, each document loaded only the font files that a per-film calculation said the film needed. That calculation, the per-film font closure<sup>G28</sup>, decided which text roles<sup>G39</sup> a film paints from lists kept by hand for each scene<sup>G41</sup> and fixed composition<sup>G13</sup>, and by drawing each stock graphic<sup>G47</sup> at 19 sampled frames. A role the lists left out never had its font face loaded, so the browser drew that text in a fallback face without any error, while the text fit check<sup>G52</sup> had measured it with the intended face's widths. No such miss had been reported: the risk was in the design, where every list had to be kept true by hand, and one function existed only to add the heavier weights some compositions draw body text in, such as the Demo composition's semibold and bold lines. The closure also produced `filmFontSignature`, a hash of which font each of the film's roles used and of the font files it chose, which travelled in the live player's<sup>G21</sup> acknowledgements<sup>G1</sup>, the state behind the **Download MP4** button, `video preview` fingerprints and each export's `delivery.json`. Production code compared it with a recorded value only in `video render`, as one field of the whole `video preview` fingerprint, which also hashes the storyboard<sup>G51</sup>, the theme files and every source file the signature<sup>G9</sup> was computed from. The one place it made a difference was the motion previews' request key<sup>G36</sup>, where it was the only part that changed when a user saved a font override<sup>G26</sup> for a single motion (§7.3).

This change:

- Loads every curated font file in every Remotion<sup>G35</sup> render and showcase<sup>G43</sup> preview, and deletes the per-film font closure<sup>G28</sup> (§4).
- Copies all 15 files into every render and hashes all 15 into each `video preview` fingerprint, so `video render` refuses a preview made before any font file changed (§5).
- Records one `fontSetDigest` in each export's<sup>G7</sup> `delivery.json` in place of the film font signature<sup>G9</sup> and per-film<sup>G8</sup> font list (§6).
- Keeps the showcase<sup>G43</sup> from reusing a stale fit check<sup>G52</sup> or acknowledgement<sup>G1</sup> after a user saves a font override<sup>G26</sup> for a single motion, now that the signature<sup>G9</sup> is gone (§7).
- Removes fields from fit reports<sup>G11</sup>, the stock fit check<sup>G52</sup> and theme snapshots<sup>G56</sup> that only the deleted closure<sup>G28</sup> read, or that nothing read (§8).
- Also carries, merged unchanged from another branch: rewritten producer docs that describe how stock text fit is measured today, from the text each graphic paints, with that work's design spec, implementation plan and walkthrough (§11).

## 2. Background technical context

```text
apps/ava-video-producer/
├── src/
│   ├── videoTheme/
│   │   ├── videoFontRegistry/VideoFontSet/    (new)
│   │   └── VideoThemeSnapshots/               (changed)
│   ├── textMetrics/loading/
│   │   ├── FontHostProvider.tsx               (changed)
│   │   └── FontReadinessGate.tsx              (changed)
│   ├── showcase/
│   │   ├── textFit/getFilmTextFitReport.ts    (changed)
│   │   └── GatedLiveFilm/                     (changed)
│   └── continuity/gallery/CompositionViewer/
│       └── useCompositionTheme/               (changed)
└── scripts/
    ├── lib/stageSelectedPublicAssets.ts       (changed)
    └── showcase/server/                       (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `VideoFontSet` | The list of the 15 font files under `public/fonts/`: each curated face<sup>G4</sup> in the font manifest<sup>G14</sup>, plus the bundled legacy Figtree<sup>G20</sup> file. Every render and preview loads from it, and staging<sup>G46</sup>, the preview fingerprint<sup>G30</sup> and `fontSetDigest` cover all of it. |
| `VideoThemeSnapshots` | The model for a theme snapshot<sup>G56</sup>: a theme's id, the theme documents<sup>G53</sup> it is built from and the user's unsaved edits. `toResolvedTheme` turns it into a resolved theme<sup>G38</sup> with its theme hash<sup>G55</sup>. |
| `FontHostProvider` | Gives every film<sup>G8</sup> drawn by one entry point that entry point's font policy: whether it loads the bundled legacy Figtree<sup>G20</sup> file and whether it waits for the Avandar app's own fonts. Each such entry point is a host<sup>G18</sup> (§4.3). |
| `FontReadinessGate` | Holds a film<sup>G8</sup>, or a Remotion<sup>G35</sup> render's frame capture, until its document<sup>G6</sup> has loaded every face on its host's<sup>G18</sup> font list. Its hook, `useDocumentFontReadiness`, does the loading, and some callers use the hook directly. |
| `getFilmTextFitReport` | Returns a film's<sup>G8</sup> fit report<sup>G11</sup>: whether all its text fits under the film's theme, measured from each font's recorded metrics by the stock or storyboard<sup>G51</sup> check that suits the film's kind. |
| `GatedLiveFilm` | Checks text fit and loads fonts in the live player<sup>G21</sup> (pictured in §4.3), then sends the showcase<sup>G43</sup> page an acknowledgement<sup>G1</sup> of the theme it drew, or of why it could not. |
| `useCompositionTheme` | Connects the composition viewer<sup>G3</sup> (pictured in §4.3) to its live player<sup>G21</sup>: it posts each theme draft<sup>G54</sup> with a request key<sup>G36</sup> that every acknowledgement<sup>G1</sup> echoes. `ThemeExportState` turns the latest acknowledgement into the state of **Download MP4**. |
| `stageSelectedPublicAssets` | Copies the font files, each checked against its digest, and a film's<sup>G8</sup> media into the public directory a Remotion<sup>G35</sup> bundle serves, before every render the `video` and `motion` commands and the showcase<sup>G43</sup> start. |
| `showcase/server` | The local server behind the showcase<sup>G43</sup> (`pnpm showcase`). It hands each **Download MP4** click to `renderFilm`, which renders the export<sup>G7</sup> and writes its `delivery.json`. |

</small>

## 3. Shape of the solution

This section gives the model the five strands share: one list of font files replaces a calculation per film<sup>G8</sup>, and the motion previews' request key<sup>G36</sup> takes over the one job the signature<sup>G9</sup> did in the showcase<sup>G43</sup>, changing when a user saves a font override<sup>G26</sup> for a single motion.

Before the change, every consumer of font files asked the closure<sup>G28</sup>, so every consumer depended on the film<sup>G8</sup> and its theme:

```mermaid
%%{init: {'flowchart': {'rankSpacing': 30}}}%%
flowchart TD
  FILM["A film: a storyboard,<br/>a stock request, a helper<br/>or a fixed composition,<br/>with its theme snapshot"]
  CLOSURE["Per-film font closure<br/>(src/showcase/fontDependencies):<br/>role lists kept by hand per scene,<br/>plus the stock graphic drawn<br/>at 19 sampled frames"]
  LIST["The film's font files,<br/>and filmFontSignature,<br/>a hash of those files<br/>and of each role's font"]
  GATE["Readiness gate<br/>in each render or<br/>preview document<br/>loads only those files"]
  SCRIPTS["Staging copies<br/>only those files;<br/>the preview fingerprint<br/>hashes only those files"]
  CARRY["delivery.json, player<br/>acknowledgements and<br/>the Download MP4 state<br/>carry filmFontSignature"]
  FILM --> CLOSURE --> LIST
  LIST --> GATE
  LIST --> SCRIPTS
  LIST --> CARRY
```

> *Every consumer of font files depended on the film<sup>G8</sup>, so a role<sup>G39</sup> missing from the closure<sup>G28</sup>'s lists was missing everywhere at once.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **role<sup>G39</sup>** | A named text style in a theme, such as `title` or `caption`, which sets the font for all text drawn in it. |
> | **`delivery.json`** | The record the showcase<sup>G43</sup> writes beside each exported<sup>G7</sup> MP4. |

After the change, one constant list names the font files for every film<sup>G8</sup>, and nothing upstream of it reads a film or a theme:

```mermaid
flowchart TD
  MANIFEST["Font manifest<br/>(src/textMetrics/data/manifest.json):<br/>14 curated files with their digests"]
  LEGACY["Legacy Figtree file<br/>(listed in<br/>videoFontRegistry.json),<br/>digest pinned in<br/>typographyAssetHelpers.ts"]
  SET["VideoFontSet:<br/>the same 15 files<br/>for every film"]
  GATE["Readiness gate<br/>in each render or<br/>preview document<br/>loads all 15, or the<br/>14 curated where the<br/>host keeps legacy<br/>Figtree unloaded"]
  SCRIPTS["Staging copies all 15<br/>and checks each digest;<br/>the preview fingerprint<br/>hashes all 15"]
  DIGEST["delivery.json records<br/>fontSetDigest: one<br/>SHA-256 over the<br/>15 per-file digests"]
  MANIFEST --> SET
  LEGACY --> SET
  SET --> GATE
  SET --> SCRIPTS
  SET --> DIGEST
```

> *The font set<sup>G15</sup> reads only digests compiled into the code, so it is the same array in the browser bundle and in Node, for every film<sup>G8</sup>.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **host<sup>G18</sup>** | The entry point drawing the film<sup>G8</sup>, a Remotion<sup>G35</sup> render or a showcase<sup>G43</sup> page in the browser, with its own font policy. |
> | **`delivery.json`** | The record the showcase<sup>G43</sup> writes beside each exported<sup>G7</sup> MP4. |

§4 replaces the closure<sup>G28</sup> in the documents<sup>G6</sup> that draw text. §5 and §6 follow from it, because once every document can load any of the 15 files, staging<sup>G46</sup>, the fingerprint and the delivery record<sup>G5</sup> have to cover all of them. §7 is independent of the font set<sup>G15</sup>. The signature<sup>G9</sup> was the one part of the motion previews' request key<sup>G36</sup> that changed when a user saved a font override<sup>G26</sup> for a single motion; §7 adds a hash of the theme snapshot<sup>G56</sup> to that key, and shows with a new test that the composition viewer's<sup>G3</sup> request key already changed in that case. §8 removes the fields and options that §4 and §7 left with nothing to carry. The producer docs change in the matching passages: `docs/video-theme.md` (font loading, the acknowledgement<sup>G1</sup> and `delivery.json`), `docs/video-pipeline.md` (staging and the fingerprint) and the `fonts.ts` row of `docs/shared-scene-library.md`.

## 4. Every Remotion render and showcase preview loads every curated font file, so no code decides which fonts a film needs

This strand changes which faces the documents<sup>G6</sup> that draw text register, and deletes the calculation that used to choose them.

### 4.1 The per-film font calculation chose fonts from lists of text roles kept by hand, so text in a role the lists missed was drawn in a fallback font

#### The Problem

The closure<sup>G28</sup> visited every part of a film<sup>G8</sup> that draws text (each shot, the captions, and each stock preset<sup>G48</sup> shown inside a shot, each under its own override<sup>G26</sup> scope<sup>G42</sup>), but for every part except a stock graphic<sup>G47</sup> it read what that part paints from a list of its own rather than from the drawing code. Fixed compositions<sup>G13</sup> and helpers<sup>G17</sup> read role<sup>G39</sup> lists kept by hand (`FIXED_ROLES_BY_KIND`, which names `title` and `kicker` for the title study), storyboard<sup>G51</sup> stage shots read `getStaticStageRolesFromShot`, and stock requests<sup>G50</sup> drew the graphic at 19 sampled frames to collect the roles it painted. Each list was a second description of what the scenes<sup>G41</sup> paint, maintained beside the scenes. When a scene painted a role, or a weight derived from a role, that its list did not name, the closure left that face out, the readiness gate<sup>G33</sup> never registered it, and the browser drew the text in whatever face it fell back to. Nothing failed: the text fit check<sup>G52</sup> measures with the curated face's<sup>G4</sup> own metrics, so the check passed while the frame showed different glyphs. Keeping the lists true had a cost: a separate function, `collectDerivedAppBodyFontDependencies`, existed only because the Demo and Motion Lab compositions and the helper previews draw body text in heavier weights than the body role names, and each of those weights had to be listed by hand.

#### The Solution

Every document<sup>G6</sup> loads every shipped face its host's<sup>G18</sup> policy allows, all 15 or, in the product entry's renders, the 14 curated faces<sup>G4</sup>, so no list exists to fall out of step. The eight files of `src/showcase/fontDependencies` (1,476 lines with their tests) are deleted, and with them every call that asked for a film's<sup>G8</sup> fonts. The one function of the closure<sup>G28</sup> still needed, `hasProductShotsInStoryboard`, which decides whether a film waits for product fonts<sup>G32</sup>, moves beside the storyboard<sup>G51</sup> model to `src/storyboard/hasProductShotsInStoryboard/`, and `StockFontReadinessGate`, a gate<sup>G33</sup> wrapper that nothing imported, is deleted. The new test `src/textMetrics/loading/__tests__/hostFontSet.integration.test.ts` pins the case the closure could miss. Its film is one title shot (roles<sup>G39</sup> `title` and `kicker`) under a theme that moves the caption role to Inter semibold, and captions are off, so no painted role uses that weight. Once the film is ready, the document holds a loaded `Avandar Screen` face (the CSS family Inter is registered under, §4.2) at weight 600. The test covers a role the film does not paint rather than a painted one, because no film was found whose painted roles the old lists omitted. A face that is registered is drawn by the browser from the role's family and weight, which existing role style tests cover.

### 4.2 A new module, `VideoFontSet`, lists the 15 shipped font files once, from digests compiled into the code, so the browser and Node build the same list

This section introduces the one list the rest of the change reads.

**File: `apps/ava-video-producer/src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet.ts`**

```typescript {1,3,6,21}
const FONT_SET_ASSETS: readonly FontAssetDependency[] = Object.freeze(
  [
    ...CuratedFontInstances.all.map((instance) => {
      return makeAssetFromCuratedInstance(instance);
    }),
    ...VideoFonts.listBundledVideoFonts().map((font) => {
      return makeAssetFromBundledFont({ fontId: font.id, font });
    }),
  ].sort(compareFontAssets),
);

const CURATED_ASSETS: readonly FontAssetDependency[] = Object.freeze(
  FONT_SET_ASSETS.filter(propEq("source", "curated")),
);

export const VideoFontSet = {
  assets: FONT_SET_ASSETS,
  getHostAssets: (
    loadBundledLegacyFonts: boolean,
  ): readonly FontAssetDependency[] => {
    return loadBundledLegacyFonts ? FONT_SET_ASSETS : CURATED_ASSETS;
  },
};
```

The list has one entry per curated face<sup>G4</sup> in the font manifest<sup>G14</sup> and one per bundled legacy face<sup>G20</sup>. Each entry carries the file's public path, its CSS family, its weight, and the SHA-256 digests of the file and, for a curated face, of its metric record<sup>G22</sup>. The manifest and the pinned legacy digest are already compiled into the code, so building the list is synchronous and needs no file access. At this revision it holds these 15 files, 211,636 bytes in all:

| Family (`fontId`) | CSS family the gate registers | Files |
| --- | --- | --- |
| Figtree Studio (`figtreeStudio`) | `Avandar Grove` | 400, 500, 600, 700 |
| Inter (`inter`) | `Avandar Screen` | 400, 500, 600, 700 |
| JetBrains Mono (`jetbrainsMono`) | `Avandar Circuit` | 400, 500, 600, 700 |
| Symbol fallback (`symbols`) | `Avandar Symbols` | 400 |
| Control symbol fallback (`controlSymbols`) | `Avandar Control Symbols` | 400 |
| Legacy Figtree<sup>G20</sup> (`figtree`, bundled) | `Figtree` | one variable file, weights 300 to 900 |

`getHostAssets` returns one of two frozen arrays, so a hook that calls it on every render gets the same array and its effects do not rerun. A host<sup>G18</sup> whose policy keeps legacy Figtree<sup>G20</sup> unloaded gets the 14 curated entries; every other host gets all 15. Adding a family to the manifest, with its metric records<sup>G22</sup> imported in `CuratedFontInstances`, adds it to every host with no change to any host. The font system roadmap (`docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, from the repository root) keeps that rule, to be revisited if the set passes about 1 MB.

### 4.3 Six entry points mount the font readiness gate without passing it a font list, and each page or iframe loads each font file at most once

This section lists the hosts<sup>G18</sup>, the six entry points that draw films<sup>G8</sup> (§2), and shows where the two showcase<sup>G43</sup> hosts appear on screen.

A host's<sup>G18</sup> policy says whether it loads the bundled legacy faces<sup>G20</sup>, and whether it waits for the Avandar app's own CSS fonts before showing a film<sup>G8</sup> that embeds real Avandar screens. The policies are unchanged; only what the gate<sup>G33</sup> receives changed.

| Host | Document | Legacy Figtree | Waits for product fonts | Where the gate is mounted |
| --- | --- | --- | --- | --- |
| Stock entry, `src/stock-entry.tsx` (`motion` command previews and renders) | Remotion<sup>G35</sup> render | Loaded | No | `StockClip` |
| Product entry, `src/avandar-entry.tsx` (films<sup>G8</sup> of Avandar screens) | Remotion<sup>G35</sup> render | Not loaded | Yes | `ThemedStoryFilm` |
| Main entry, `src/index.ts` (storyboard<sup>G51</sup> films<sup>G8</sup>, fixed compositions<sup>G13</sup> and stock compositions) | Remotion<sup>G35</sup> render | Loaded | No | `ThemedStoryFilm`, `TitleStudyClip`, `MotionLabClip`, `DemoClip`, `StockClip` |
| Showcase<sup>G43</sup> render entry, `src/showcase/render-entry.tsx` (exports<sup>G7</sup>, posters<sup>G29</sup>, parity runs<sup>G27</sup>) | Remotion<sup>G35</sup> render | Loaded | Yes | `FilmComposition` |
| Live player<sup>G21</sup>, `src/showcase/LivePlayer.tsx` (the iframe inside a showcase<sup>G43</sup> dialog) | Browser | Loaded | Yes | `useGatedFilmReadiness`, `HelperPlayer` |
| Gallery page<sup>G23</sup>, `GalleryVideoTheme` on `motion.html` | Browser | Loaded | No | `HelperCardThumbnail`, `useStockPreviewFitState` |

The live player<sup>G21</sup> is the iframe inside the composition viewer<sup>G3</sup>, the dialog that opens when a composition or film<sup>G8</sup> card is clicked on the showcase's<sup>G43</sup> Motion Atlas<sup>G23</sup> page:

Screenshot (not committed): the composition viewer dialog for Shared-object handoff, with the live player, the Design tokens tab and the Download MP4 button marked.

> *The live player<sup>G21</sup> is a separate document<sup>G6</sup> inside the dialog, so it registers its own copy of the font set<sup>G15</sup>, and the dialog enables Download MP4 only after the player has acknowledged the current theme.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The live player<sup>G21</sup>: an iframe showing `live.html?id=shared-object-handoff`. |
> | **B** | The **Design tokens** tab, where a theme draft<sup>G54</sup> is edited. |
> | **C** | **Download MP4**, which renders an export<sup>G7</sup> through the showcase<sup>G43</sup> render entry. |

The gallery page<sup>G23</sup>, which is the Motion Atlas page itself (`motion.html`), is the other browser host<sup>G18</sup>. Each card on the Atlas's Motions section draws its stock graphic<sup>G47</sup> live, and the dialog a motion card<sup>G24</sup> opens draws it again, larger:

Screenshot (not committed): three motion cards on the Motions section, with the first card's live thumbnail marked.

> *Every motion card's<sup>G24</sup> thumbnail is drawn in the gallery page<sup>G23</sup>'s own document<sup>G6</sup>, so all 170 cards share one registered font set<sup>G15</sup>.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | A motion card's<sup>G24</sup> live thumbnail, drawn by `useStockPreviewFitState` and the stock renderer. |

Screenshot (not committed): the motion preview dialog for the decision-fork preset, with the live graphic and the Design tokens tab marked.

> *The motion preview dialog<sup>G25</sup> draws in the gallery page<sup>G23</sup>'s document<sup>G6</sup> too, so it needs no font load of its own once any card has loaded the set.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The motion preview dialog's<sup>G25</sup> live graphic, here the `decision-fork` preset<sup>G48</sup> ("Choose one branch"). |
> | **B** | The dialog's **Design tokens** tab. |

Helpers<sup>G17</sup>, the curve and duration demonstrations in the Atlas<sup>G23</sup>'s Helpers section, use the same two hosts<sup>G18</sup>: their cards look and work like the motion cards<sup>G24</sup> above, with thumbnails drawn in the gallery page, and the dialog a helper card opens shows a live player<sup>G21</sup> iframe:

Screenshot (not committed): the helper dialog for Ease out, with its live player iframe marked.

> *A helper's<sup>G17</sup> dialog plays the helper in a live player<sup>G21</sup> iframe, the same host<sup>G18</sup> as the composition viewer's<sup>G3</sup> player.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The helper<sup>G17</sup> player: an iframe showing `live.html?id=helper-ease-out`. |

Each gate<sup>G33</sup> reads its host's<sup>G18</sup> policy from `FontHostContext`, takes that host's list from `VideoFontSet.getHostAssets`, and passes it to `ensureFontAssets`, which keeps one cache per document<sup>G6</sup>: an in-flight promise per face, keyed by CSS family, weight, style and file digest, and a set of faces already loaded. The first gate in a document fetches, digest-checks and registers each face, except legacy Figtree<sup>G20</sup> on the gallery page<sup>G23</sup>, whose stylesheet, generated by `makeFontFaceCssFromRegistry`, already declares that face: there the gate loads the declared face without fetching or hashing it. Every later gate in that document finds every face loaded and starts in `ready` on its first render, without a fetch. Two tests in `hostFontSet.integration.test.ts` pin this for a browser host with legacy fonts on (15 faces) and a Remotion<sup>G35</sup> host with them off (14 faces): each face is registered exactly once, and a second gate in the same document is ready on its first render without any new fetch.

The showcase<sup>G43</sup> running this revision shows every face of the set loaded in a real browser. Under the Classic theme<sup>G2</sup>, whose text uses no curated face<sup>G4</sup>, the composition viewer's<sup>G3</sup> player document<sup>G6</sup> holds these loaded faces:

```text
Avandar Control Symbols 400   Figtree 300 900
Avandar Grove 400   Avandar Grove 500   Avandar Grove 600   Avandar Grove 700
Avandar Screen 400  Avandar Screen 500  Avandar Screen 600  Avandar Screen 700
Avandar Circuit 400 Avandar Circuit 500 Avandar Circuit 600 Avandar Circuit 700
Avandar Symbols 400
```

The design-token end-to-end flow now checks this too: after a Figtree Studio draft<sup>G54</sup> is acknowledged, it reads `[...document.fonts]` in the player iframe, keeps the faces whose `status` is `loaded`, and expects all 14 curated family and weight pairs, including the Inter faces the draft does not use. It reads the face list rather than calling `document.fonts.check`, because `check` returns `true` for a family that has no registered face at all [1]. This change also replaces `design-tokens.spec.ts`, a file that no longer exists, with `design-tokens.fit.spec.ts` and `design-tokens.editing.spec.ts` in the `testMatch` list of `playwright.motion.config.ts`; until then that config ran neither file.

### 4.4 The font readiness hook's loading state no longer changes with each showcase request, only with whether the hook waits for the Avandar app's own fonts and whether its entry point loads the old bundled Figtree font

This section covers what is left of the readiness hook once its asset list cannot change.

**File: `apps/ava-video-producer/src/textMetrics/loading/useDocumentFontReadiness.ts`**

```typescript {6,7,8,9,10}
function usePreparedFontRequest(
  needsProductFonts: boolean,
): PreparedFontRequest {
  const config = useContext(FontHostContext);
  ...
  const assets = VideoFontSet.getHostAssets(config.loadBundledLegacyFonts);
  const shouldWaitProduct = Boolean(
    config.waitForProductFonts && needsProductFonts,
  );
  const effectiveKey = `${shouldWaitProduct ? "p" : "v"}:${config.loadBundledLegacyFonts ? "b" : "c"}`;
  ...
}
```

`useDocumentFontReadiness` and `FontReadinessGate` take only `needsProductFonts`. Each caller used to pass a `requestKey` argument that became part of the hook's own key, the readiness key<sup>G34</sup>: the film font signature<sup>G9</sup> in a Remotion<sup>G35</sup> render, and the composition viewer's<sup>G3</sup> request key<sup>G36</sup> or the stock preview key<sup>G49</sup> in the showcase<sup>G43</sup>. That part is gone, so the readiness key (`effectiveKey` in the code, stored in a settled-state field named `requestKey`) has four possible values: `p` or `v` for whether this gate<sup>G33</sup> waits for the product fonts<sup>G32</sup>, and `b` or `c` for whether the host<sup>G18</sup> loads the bundled legacy faces<sup>G20</sup>. Within one host, only a change of `needsProductFonts` changes the readiness key. No production film<sup>G8</sup> switches that flag while its gate is mounted, because each gate draws one film and whether that film shows Avandar screens is fixed by its storyboard<sup>G51</sup>, so the switch is a defensive path that the lifecycle tests pin. The readiness key still serves its two jobs: it labels the settled state, so a settlement recorded for one key is not read as the state of another, and it names the Remotion `delayRender` handle that holds frame capture while fonts load [2].

```mermaid
stateDiagram-v2
  [*] --> ready: document already holds<br/>the host's set<br/>(and product fonts,<br/>when waited for)
  loading --> ready: every face fetched,<br/>digest-checked<br/>and registered
  ready --> loading: needsProductFonts<br/>switches on before<br/>the product fonts<br/>have loaded
  loading --> failed: a face fails<br/>to fetch, fails<br/>its digest or<br/>fails to load
  failed --> [*]: browser host shows<br/>the named error#59;<br/>Remotion host cancels<br/>the render
  loading --> loading: needsProductFonts<br/>switches: the old load's<br/>result is dropped and<br/>a new load starts
  [*] --> loading: otherwise
```

> *A gate<sup>G33</sup> has at most two loads to choose between, with and without the product-font wait<sup>G32</sup>, so a local `isActive` flag per load, cleared when React cleans up the load's effect, is enough to drop a superseded result.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **ready** | The hook's `ready` status: the gate<sup>G33</sup> stops holding back the film<sup>G8</sup> or the frame capture. |
> | **loading** | The hook's `loading` status: the gate<sup>G33</sup> holds back the film<sup>G8</sup> or the frame capture while faces load. |
> | **failed** | The hook's `error` status. |
> | **otherwise** | The document<sup>G6</sup> does not yet hold the host's<sup>G18</sup> set, or the product fonts<sup>G32</sup> when the gate<sup>G33</sup> waits for them. |
> | **host<sup>G18</sup>** | The entry point drawing the film<sup>G8</sup>, a Remotion<sup>G35</sup> render or a showcase<sup>G43</sup> page in the browser, whose set is the font files its policy loads. |
> | **`needsProductFonts`** | The gate<sup>G33</sup>'s input that is true when its film<sup>G8</sup> shows real Avandar screens and so needs the product fonts<sup>G32</sup> too. |

The deleted `createFontLoadSequence` handed out increasing tokens so that a late result for a superseded asset list could not mark a newer list ready, and `useLatestFontLoadInputs` kept the latest asset array in a ref because a caller got a new array from the per-film font closure<sup>G28</sup> whenever its film<sup>G8</sup> or theme object changed, even when the files were the same. Neither problem exists with a constant list. The load effect now starts `loadHostFonts` with a local `isActive` flag and clears it in its cleanup, so when `needsProductFonts` switches mid-load, React runs the cleanup, the first load's result is ignored, and the second load settles the state:

**File: `apps/ava-video-producer/src/textMetrics/loading/useDocumentFontReadiness.ts`**

```typescript {3,11,12,17,18}
function _startFontLoad(options: Readonly<StartFontLoadOptions>): () => void {
  const { config, effectiveKey, pendingHandleRef, onSettled } = options;
  let isActive = true;
  void loadHostFonts({
    documentHost: options.documentHost,
    assets: options.assets,
    config,
    shouldWaitProduct: options.shouldWaitProduct,
  }).then(
    () => {
      if (isActive) {
        onSettled({ requestKey: effectiveKey, state: { status: "ready" } });
      }
    },
    ...
  );
  return () => {
    isActive = false;
  };
}
```

The effect now lists `assets` and `config` in its dependencies, where it used to read them through the ref so that a new array would not restart a load. Both are stable in production: `assets` is one of the two frozen arrays, and every host<sup>G18</sup> passes a module-level config constant to `FontHostProvider`. Two rewritten lifecycle tests hold this: on a Remotion<sup>G35</sup> host, across a switch of the product-font wait<sup>G32</sup> the hook holds exactly one `delayRender` handle and releases it once fonts load; on a browser host, a ready result recorded without the product-font wait does not mark a gate<sup>G33</sup> that waits for product fonts ready. The hook file shrank from 294 to 253 lines.

### 4.5 After a font fails to load in a showcase preview, that preview's font readiness gate no longer tries again when the user edits the theme

This section states a consequence of §4.4's readiness key<sup>G34</sup> no longer changing with each theme draft<sup>G54</sup>: it changes how a showcase<sup>G43</sup> preview recovers from a failed font fetch.

A browser gate<sup>G33</sup> that settles in `error` records that state under its readiness key<sup>G34</sup>, and the load effect starts no load while the settled state for the current readiness key is an error. Before this change the readiness key included the request key<sup>G36</sup> its caller passed in, which changes with every theme the showcase<sup>G43</sup> posts, so the next draft<sup>G54</sup> edit, or the composition viewer's<sup>G3</sup> **Try again** after a timeout, started a fresh load, and `ensureFontAssets` had already evicted the failed face so that the new attempt fetched it again. Now the readiness key changes only with the product-font wait<sup>G32</sup>, so a gate that has failed stays failed for as long as it is mounted. In the live player<sup>G21</sup> the gate stays mounted across requests, so the error lasts until the iframe is reloaded. On the gallery page<sup>G23</sup>, a gate mounted after the failure, such as a card's when the card scrolls into view or the motion preview dialog's<sup>G25</sup> when it opens, starts its own load and fetches the failed face again. The player still answers each new request with `font-load-failed`, and the composition viewer shows "Required local fonts failed to load in the preview. Retry or check the showcase terminal." without a retry button for that refusal. A missing or corrupt file is permanent anyway (§5.3), so this matters only for a failure that a second fetch would have fixed, such as a showcase server restarting mid-load. A Remotion<sup>G35</sup> host<sup>G18</sup> is unaffected: a font error there calls `cancelRender` and fails the render. §12 asks whether this is acceptable.

### 4.6 In the live player and the motion previews, fonts now load even while the film's text does not fit

This section covers one behaviour change in the live player<sup>G21</sup> and the gallery page<sup>G23</sup>: font loading no longer waits for a passing fit check<sup>G52</sup>.

**File: `apps/ava-video-producer/src/showcase/GatedLiveFilm/useGatedFilmReadiness.ts`**

```typescript {6,7,8}
export function useGatedFilmReadiness(
  options: Readonly<GatedFilmReadinessOptions>,
): GatedFilmReadiness {
  const { film, previewFrames, captions, themeHash, requestKey } = options;
  const { effectiveFilm, fitReport } = useGatedFilmReports(options);
  const fontReadiness = useDocumentFontReadiness(
    Boolean(film.plan && hasProductShotsInStoryboard(film.plan)),
  );
  ...
}
```

Before, while the fit report<sup>G11</sup> failed, `useGatedFilmReadiness` passed the readiness hook an empty asset list and no product-font wait<sup>G32</sup>, so a draft<sup>G54</sup> whose text overflowed loaded nothing until it was fixed. With a constant set, that condition only delays faces the fixed draft will need. The acknowledgement<sup>G1</sup> still reports the fit failure first (`_buildGateAcknowledgement` checks `fitOk` before font status), so the showcase<sup>G43</sup> sees the same refusal, and the faces are already registered when the draft is fixed. `useStockPreviewFitState`, which draws motion cards<sup>G24</sup> and the motion preview dialog<sup>G25</sup>, drops the same condition.

### 4.7 The old bundled Figtree font now loads in every page whose entry point allows it, and a pixel comparison of every Atlas item but one under the Classic theme found no change in drawn text

This section covers the one place where loading everything could change existing pixels: films<sup>G8</sup> in the Classic theme<sup>G2</sup>, whose stage text<sup>G45</sup> uses legacy Figtree<sup>G20</sup>.

The closure<sup>G28</sup> listed the bundled legacy Figtree<sup>G20</sup> face, so the gate<sup>G33</sup> registered it, only when a role<sup>G39</sup> in the film<sup>G8</sup> named `figtree`. Now every host<sup>G18</sup> except the product entry registers it in every document<sup>G6</sup>. Graphic text<sup>G16</sup> cannot name `figtree`, because graphic roles accept only `arial`, `courier` and the curated families, so stock graphics<sup>G47</sup> cannot change. Stage text<sup>G45</sup> that names the Figtree stack now always finds the face registered. That matches `develop`, the branch the font system work will merge into, where `src/fonts.ts` still registers Figtree as a side effect in every document that bundles a composition; the font system branch this change starts from had already removed that side effect. The `fonts.ts` row of `docs/shared-scene-library.md` now says that module defines `FACE`, `TYPE` and `MONO` and loads nothing.

The Classic<sup>G2</sup> parity run<sup>G27</sup> captured the Atlas<sup>G23</sup> items under the Classic theme at the start revision, `1284906ff`, and compared the branch against it with `pnpm theme:parity compare --theme classic --all`. One product film<sup>G8</sup>, `product-to-qetl`, cannot be captured at the start revision (a product component throws `AUTH_ROUTE.useRouteContext is not a function`), so the run covered the other 207 items. At `13dc03bfa`, after which no drawing code changed, 204 of the 207 matched exactly. `word-reveal` differed by 16 pixels, and differs the same way when the start revision is compared with itself. `schedule-buffer` and `mobile-clinic-relocation` differed at frame 18, by 89 and 70 pixels, each 1 to 4 RGB levels on the antialiasing of hatch and dash strokes, not on text. Those two differences appear only under the default GPU rasteriser; rendered with the software `swangle` rasteriser, frame 18 of both films is byte-identical at both revisions. The roadmap's acceptance criterion for this milestone is that a Classic parity run across the Atlas shows no change. A `swangle` comparison of every sampled frame of both films has not been recorded; §12 asks whether to wait for it.

## 5. Every render copies all 15 font files into its own public directory, and every `video preview` fingerprint hashes all 15

This strand follows from §4: once any document<sup>G6</sup> may register any of the 15 files, the scripts that prepare a render have to copy all of them into the render and check each file's bytes against its digest.

### 5.1 Before bundling a render, `stageSelectedPublicAssets` copies all 15 font files into the render's fresh public directory and checks each against its digest

A Remotion<sup>G35</sup> bundle serves only the files in its public directory, so each script that bundles a renderer first stages<sup>G46</sup> a fresh public directory: the font files plus the media the film<sup>G8</sup> references. `stageSelectedPublicAssets` used to receive the closure<sup>G28</sup>'s list from its caller. It now stages `VideoFontSet.assets` itself:

**File: `apps/ava-video-producer/scripts/lib/stageSelectedPublicAssets.ts`**

```typescript {5,6,7,14}
export async function stageSelectedPublicAssets(
  options: Readonly<StageSelectedPublicAssetsOptions>,
): Promise<void> {
  const uniqueMedia = [...new Set(options.mediaAssets)].sort();
  const reservedFontPaths = new Set(
    VideoFontSet.assets.map(prop("publicPath")),
  );
  _assertNoMediaCollisions({
    mediaAssets: uniqueMedia,
    reservedFontPaths,
  });
  await fs.rm(options.targetDirectory, { recursive: true, force: true });
  await fs.mkdir(options.targetDirectory, { recursive: true });
  await promiseMapSequential(VideoFontSet.assets, (fontAsset) => {
    return _stageOneFontAsset({
      ...
    });
  });
  ...
}
```

`_stageOneFontAsset` is unchanged: it hashes the source file, refuses it with `SHA-256 digest mismatch for required font asset <fontId>/<instanceId> (<path>)` when the bytes differ from the digest in the list, and copies it otherwise. Because the staged<sup>G46</sup> bytes are checked against the same digests the delivery record<sup>G5</sup> summarizes (§6), the recorded value names the files the render used. The five callers stop computing a font list: `stageAssets` (`video preview` and `video render`), `renderFilm` (showcase<sup>G43</sup> exports<sup>G7</sup>), `bundleShowcaseFilms` (posters<sup>G29</sup> and parity frames), and the `motion` command's `renderMotionRequests` and `previewMotionRequests`. The staging test now expects all 15 files for a Classic<sup>G2</sup> plan, where the test it replaces expected unused families to be left out, and a new test flips one byte of `inter/500.woff2` in a copied font root and expects the digest error.

### 5.2 The `video preview` fingerprint hashes every font file, so changing any font file makes `video render` refuse every earlier preview

`video render` refuses to run unless a completed `video preview` exists whose fingerprint still matches: the plan's bytes, the referenced media, the renderer sources, and the font files. The fingerprint used to hash only the closure<sup>G28</sup>'s files, and skipped a missing one when its caller passed no theme, which only tests did, because `video preview` and `video render` always pass the resolved theme<sup>G38</sup>, Classic<sup>G2</sup> by default. It now hashes all 15 for every plan:

**File: `apps/ava-video-producer/scripts/lib/planHelpers/fingerprintFontAssetHelpers.ts`**

```typescript {8,9,10,11}
async function _hashFontSetFile(
  options: Readonly<
    HashFontSetOptions & { fontAsset: Readonly<FontAssetDependency> }
  >,
): Promise<string> {
  ...
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new Error(
        `Missing required font asset ${fontAsset.fontId}/${fontAsset.instanceId} (${fontAsset.publicPath})`,
      );
    }
    throw error;
  }
}
```

`hashFontSetFromRoot` maps `_hashFontSetFile` over `VideoFontSet.assets` in order and records each `{ path, sha256 }` beside the plan's media in `PlanFingerprint.assets`. The theme option disappears from `fingerprintPlan`, `stageAssets` and their types, because no step of either needs the theme to choose files any more. `fingerprintThemedPlan` returns the plan fingerprint plus the resolved theme<sup>G38</sup> hash, so a preview still unlocks only a render of the same theme. Two new tests hold the two edges: changing a byte of `inter/500.woff2` changes the fingerprint of a Classic<sup>G2</sup> plan that uses no Inter face, and deleting that file makes `fingerprintPlan` reject a plan with no theme, naming `inter/500`.

### 5.3 A missing or corrupt font file stops every film, at the first step that reads it, with an error that names the file

This section collects what happens when one of the 15 files is wrong, because the answer is now the same for every film<sup>G8</sup>, including films that never draw that family.

| Where | What happens |
| --- | --- |
| `pnpm test` | The manifest digest test names the file. |
| `video preview` and `video render` | The fingerprint throws `Missing required font asset <fontId>/<instanceId> (<path>)` for a missing file; a changed file changes the fingerprint, and staging<sup>G46</sup> then refuses it. |
| Staging<sup>G46</sup> for `video`, showcase<sup>G43</sup> exports<sup>G7</sup>, posters<sup>G29</sup>, parity runs<sup>G27</sup> and the `motion` command | The missing-file or digest-mismatch error names the file before bundling starts. |
| Remotion<sup>G35</sup> render | `ensureFontAssets` throws a `FontReadinessError` naming `fontId/instanceId` (`fetch-failed`, `digest-mismatch` or `face-load-failed`), and `cancelRender` stops the render. |
| Live player<sup>G21</sup> and gallery page<sup>G23</sup> | The gate<sup>G33</sup> draws the error message in place of the film<sup>G8</sup>, the player posts `font-load-failed`, and the composition viewer<sup>G3</sup> refuses the export<sup>G7</sup>. |

The roadmap accepted the cost: a corrupt file in a family no film<sup>G8</sup> uses now blocks every film. A new lifecycle test serves a corrupt `inter/500.woff2` to a browser gate<sup>G33</sup> and expects `SHA-256 digest mismatch for inter/500` on screen.

### 5.4 `video preview` results from before this change no longer match, so each storyboard needs one new `video preview`

A preview manifest<sup>G31</sup> written at the start revision fingerprints only its closure<sup>G28</sup>'s font files, so its `assets` list differs from what this revision computes, and `video render` refuses it as stale. Each storyboard<sup>G51</sup> needs one `video preview` after upgrading; nothing converts an old preview manifest.

## 6. An export's `delivery.json` names the shipped font set with one SHA-256 digest instead of a per-film font list

This strand follows from §4 and §5: an export<sup>G7</sup> can draw with any of the 15 files, so its record names the whole set, and the value is the same for every film<sup>G8</sup>.

### 6.1 `fontSetDigest` is a SHA-256 over the sorted per-file digests, so it does not depend on the film or on the order of the list

This section shows how the record's single digest for the whole set is computed.

**File: `apps/ava-video-producer/scripts/showcase/makeFontSetDigestFromAssets/makeFontSetDigestFromAssets.ts`**

```typescript {6,8,9,10}
export function makeFontSetDigestFromAssets(
  assets: readonly FontAssetDependency[],
): string {
  const digests = assets
    .map((asset) => {
      return makeDigestFromFontAsset(asset);
    })
    .sort(compareFontDigests);
  return createHash("sha256")
    .update(VideoThemeHashes.makeCanonicalJsonFromValue(digests))
    .digest("hex");
}
```

`makeDigestFromFontAsset` reduces each entry to `{ fontId, instanceId, assetSha256, metricsSha256 }`, the file's identity and the digests of its bytes and of its metric record<sup>G22</sup>. `compareFontDigests` sorts the 15 by font id, then instance id, then the two digests, and `makeCanonicalJsonFromValue` serializes the sorted list with object keys sorted at every depth and undefined values dropped. The legacy Figtree<sup>G20</sup> entry has no metric record, so its object has no `metricsSha256` key at all. The SHA-256 of that JSON, in lowercase hex, is the digest. At this revision every film's<sup>G8</sup> record holds:

```text
fontSetDigest: 8bbfbe489715ede6bdeab56330112f260f8a312287bfd2a955bf4bd093160778
```

Three properties follow, and the new tests check each: the same list in reverse order gives the same digest, because the list is sorted before hashing; changing one file digest, or one metric record<sup>G22</sup> digest, gives a different digest; and a stock film<sup>G8</sup>, a storyboard<sup>G51</sup> film and a helper<sup>G17</sup> film record the same value. The function lives in `scripts/showcase/` because only the Node export<sup>G7</sup> path reads it, and it uses `node:crypto` so that the value is a SHA-256 like the per-file digests it summarizes, rather than the synchronous theme hash<sup>G55</sup> the browser bundle uses.

### 6.2 `delivery.json` drops `filmFontSignature` and `fontInstanceDigests` and gains `fontSetDigest`

`renderFilm` writes `delivery.json` beside each export<sup>G7</sup>, spreading `getDeliveryThemeFromFilm(film)` into the record. That function now returns `{ themeId, themeHash, themeDraft?, fontSetDigest }`. For the `decision-fork` stock film<sup>G8</sup> under Classic<sup>G2</sup>, the theme part of the record reads, at this revision:

```text
"film": "stock-decision-fork",
"themeId": "classic",
"themeHash": "1ea33c3c0e01f50cbd6d98622839",
"fontSetDigest": "8bbfbe489715ede6bdeab56330112f260f8a312287bfd2a955bf4bd093160778",
```

Before, the same place held `filmFontSignature` (the closure<sup>G28</sup>'s hash) and `fontInstanceDigests` (the closure's sorted list of per-file digests). Nothing in the producer reads a delivery record<sup>G5</sup> back, so no reader needed changing; the design-token end-to-end check now asserts that `fontSetDigest` is 64 lowercase hex characters and keeps its `themeDraft` and `themeHash` assertions. `docs/video-theme.md` describes the new field.

### 6.3 The showcase server's key for deduplicating export requests no longer includes the film font signature

This last part of the strand covers the one other place the export<sup>G7</sup> path used the signature<sup>G9</sup>: the job key by which the showcase<sup>G43</sup> server deduplicates export requests. For a stock film<sup>G8</sup> it is unchanged: the configuration hash of the stock film's fingerprint, a SHA-256 over the stock request<sup>G50</sup>, its sampled frames and the producer source it reads, which already includes every file under `public/fonts`. For every other film it is now the JSON of `{ generation, film }`, where `generation` counts source rebuilds, instead of `{ generation, filmFontSignature, film }`. The font set<sup>G15</sup> changes only when source changes, which already advances `generation`, so the signature added nothing to the key.

## 7. Without the film font signature, the showcase still tells a current preview from a stale one after a user saves a font override for a single motion

This strand is independent of the font set<sup>G15</sup>. The signature<sup>G9</sup> was the one part of the motion previews' request key<sup>G36</sup> that changed when a user saved a font override<sup>G26</sup> for a single motion; this strand shows what changes that key now, and why the composition viewer<sup>G3</sup> never needed the signature for it.

### 7.1 A film's theme hash includes only the overrides saved for the film itself, so an override saved for a motion shown inside the film leaves it unchanged

A theme can carry overrides<sup>G26</sup> keyed by item: settings that apply only inside one composition, film<sup>G8</sup> or stock preset<sup>G48</sup>. When a storyboard<sup>G51</sup> film nests a stock preset, such as a `decision-fork` shot, an override keyed `decision-fork` applies only inside that shot. A user saves one from the Design tokens tab by applying an edit to the item alone instead of to the whole theme:

Screenshot (not committed): the top of the composition viewer's Design tokens tab, with the theme selector and the Whole theme or This composition only control marked.

> *Choosing **This composition only** turns the next edit into an override<sup>G26</sup> for this one item instead of a change to the whole theme.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The theme selector, here **Classic<sup>G2</sup> (built-in)**. |
> | **B** | The control that chooses what an edit applies to: **Whole theme** or **This composition only**. |

The theme hash<sup>G55</sup> the showcase<sup>G43</sup> and the player compare is resolved at the film's<sup>G8</sup> own scope<sup>G42</sup> (`overrideIds: [film.id]`), so it includes the film's override<sup>G26</sup> but not one keyed by a preset<sup>G48</sup> nested inside it. The new test `src/__tests__/nested-font-overrides-make-new-preview-requests.integration.test.ts` makes this concrete. Its theme extends Classic<sup>G2</sup> with Figtree Studio as the primary family, and a second version adds an override for `decision-fork` that sets the `text.graphic.choice` role<sup>G39</sup> to bold at `$fontSizes.lg`. For the mixed storyboard<sup>G51</sup> that nests a `decision-fork` shot, both versions resolve to the same root theme hash<sup>G40</sup>. The closure<sup>G28</sup> walked into the nested scope and hashed the override's font, so the signature<sup>G9</sup> changed in this case. Only the motion previews relied on that: it was the one part of their request key<sup>G36</sup> that changed (§7.3). The composition viewer<sup>G3</sup> never did, because its trigger key<sup>G57</sup> already holds the whole snapshot (§7.2) and no production caller compared the signature (§7.4).

### 7.2 The composition viewer already starts a new numbered request whenever any part of the theme it sends changes, including an override saved for a motion inside the film

The composition viewer<sup>G3</sup> is the showcase<sup>G43</sup> dialog shown in §4.3. It numbers its requests: each time the theme draft<sup>G54</sup>, the appearance options (the **Captions**, **Camera motion**, **Motion blur** and **Annotations** checkboxes in the §4.3 capture) or the retry count changes, the request revision<sup>G37</sup> goes up by one, and the request key<sup>G36</sup> it posts to the live player<sup>G21</sup> carries it.

**File: `apps/ava-video-producer/src/continuity/gallery/CompositionViewer/useCompositionTheme/makeTriggerKeyFromCompositionRequest.ts`**

```typescript {5,6}
export function makeTriggerKeyFromCompositionRequest(
  options: Readonly<Options>,
): string {
  const { id, snapshot, appearanceKey, attempt } = options;
  const snapshotKey = snapshot ? JSON.stringify(snapshot) : "";
  return JSON.stringify([id, snapshotKey, appearanceKey, attempt]);
}
```

This construction already existed inline in `useThemeRequest`; the change extracts it unchanged so a test can hold it to the nested case. The snapshot JSON includes every theme document<sup>G53</sup> and patch, overrides<sup>G26</sup> included, so a changed nested override changes the trigger key<sup>G57</sup>, `advanceCompositionRequestRevision` moves the request revision<sup>G37</sup> from 1 to 2, and the request key<sup>G36</sup> changes from `<film>:r1:<hash>:0` to `<film>:r2:<hash>:0` although `<hash>` is the same. The flow below follows that edit to the export<sup>G7</sup> button:

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 340, 'rankSpacing': 30}}}%%
flowchart TD
  EDIT["A user saves a decision-fork override<br/>that sets text.graphic.choice to bold"]
  SAME["Root theme hash of<br/>the film: unchanged"]
  KEY["Trigger key: changed, because it<br/>holds the whole snapshot JSON"]
  REV["Request revision 1 becomes 2;<br/>the request key becomes film:r2:hash:0"]
  PLAYER["Live player recomputes the fit report<br/>from the new snapshot, nested scope<br/>applied, and acknowledges film:r2:hash:0"]
  EXPORT["Download MP4 is enabled only by an<br/>acknowledgement echoing film:r2:hash:0"]
  EDIT --> SAME
  EDIT --> KEY
  KEY --> REV --> PLAYER --> EXPORT
```

> *The request key<sup>G36</sup>, not the theme hash<sup>G55</sup>, is what tells a current acknowledgement<sup>G1</sup> from a stale one, so the hash staying equal does not let an old acknowledgement through.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **`decision-fork`** | A stock preset<sup>G48</sup> ("Choose one branch") that the film<sup>G8</sup> shows inside one of its shots. |
> | **`text.graphic.choice`** | The text role<sup>G39</sup> for the wording of each option in a decision graphic, such as the branch labels of `decision-fork`. |
> | **nested scope<sup>G42</sup>** | The scope<sup>G42</sup> the `decision-fork` shot is drawn in, which adds the preset<sup>G48</sup>'s id so its override<sup>G26</sup> applies there. |
> | **`film:r2:hash:0`** | The composition viewer's<sup>G3</sup> request key<sup>G36</sup> for revision 2: the film's<sup>G8</sup> id, the request revision<sup>G37</sup>, the film's root theme hash<sup>G40</sup> and the retry count. |

The new test checks each link: the root hashes are equal, the request revision<sup>G37</sup> advances to 2, and `ThemeExportState` stays `pending` for an acknowledgement<sup>G1</sup> echoing the `r1` key and becomes `ready` only for the `r2` key. A second case makes the override<sup>G26</sup> overflow its slot<sup>G44</sup> (the `text.graphic.choice` role<sup>G39</sup> at medium weight and the `text.graphic.data` role at regular weight, both at size 28): the film's<sup>G8</sup> fit report<sup>G11</sup> fails on the nested `decision-fork` slot, so the player answers that request with `text-fit-failed`. The showcase<sup>G43</sup> server also reruns the all-frames fit check<sup>G52</sup> on the snapshot it exports<sup>G7</sup>, so a stale export that got past the showcase would still be refused.

### 7.3 The motion cards' and motion preview dialog's request key now includes a hash of the theme their fit check uses, so saving an override for that motion changes the key

The motion cards<sup>G24</sup> and the motion preview dialog<sup>G25</sup> give each fit check<sup>G52</sup> a request key<sup>G36</sup> of their own, the stock preview key<sup>G49</sup>. It has three jobs: it indexes the gallery's fit report<sup>G11</sup> cache, it decides when the last valid frame<sup>G19</sup> (the frame a preview keeps showing while a newer draft<sup>G54</sup> fails its fit check or is still loading) is replaced, and the dialog records it in its `data-acknowledged-request-key` attribute. Its theme hash<sup>G55</sup> is the stock film's<sup>G8</sup> root theme hash<sup>G40</sup>, resolved at the film's own scope<sup>G42</sup>, `stock-<presetId>`, so an override<sup>G26</sup> keyed by the preset<sup>G48</sup> id does not reach it, and only the signature<sup>G9</sup> made the key change when such an override changed a font.

**File: `apps/ava-video-producer/src/gallery/MotionGallery/PreviewDialog/makePreviewRequestKeyFromStockRequest.ts`**

```typescript {5,6}
export function makePreviewRequestKeyFromStockRequest(
  options: Readonly<Options>,
): string {
  const { presetId, themeHash, snapshot, request } = options;
  const snapshotDigest = VideoThemeHashes.fromContent(snapshot);
  return `${presetId}:${themeHash}:${snapshotDigest}:${JSON.stringify(request)}`;
}
```

The snapshot is the fit snapshot<sup>G12</sup>: the theme with the draft<sup>G54</sup>'s theme-wide edits plus this preset<sup>G48</sup>'s own override<sup>G26</sup>, and no other item's unsaved overrides. So a saved per-preset override changes `snapshotDigest`, the key misses the cache, and the fit check<sup>G52</sup> reruns. The motion preview dialog<sup>G25</sup> in the running showcase<sup>G43</sup> echoes a key of this shape, `decision-fork:1ea33c3c0e01f50cbd6d98622839:099d3f7993389f0b8857c936a209:{"preset":"decision-fork",...}`. The new test builds the stock preview for the theme from §7.1 without an override and with the overflowing override from §7.2's second case, using a `decision-fork` request whose text fits without the override and overflows with it: the theme hashes<sup>G55</sup> are equal, the keys differ, and the fit check passes for one and fails for the other, so reusing the first key's cached report would have reported the overflowing override as fitting. `VideoThemeHashes.fromContent` is the same synchronous hash the theme hash uses: two 53-bit hashes of the canonical JSON, not a cryptographic digest, computed over a few kilobytes per card, where the closure<sup>G28</sup> drew each card's graphic at 19 frames. `useStockPreviewFitState` no longer passes the request to `getStockPreviewFitIdentityFromSnapshot`, which now returns only the stock film's<sup>G8</sup> scope<sup>G42</sup> and the theme and root theme hash<sup>G40</sup> resolved for it.

### 7.4 Download MP4 still needs the player's reply to echo the current request key and theme hash and report passing text fit and loaded fonts, and no longer needs a font signature

The live player<sup>G21</sup> answers each posted theme with an acknowledgement<sup>G1</sup> message, and the composition viewer<sup>G3</sup> enables **Download MP4** only for one that is strictly ready for the current request:

**File: `apps/ava-video-producer/src/continuity/gallery/CompositionViewer/useCompositionTheme/receiveCompositionPlayerReply.ts`**

```typescript
function _isStrictReadyAcknowledgement(
  acknowledgement: Readonly<ReceivedThemeAcknowledgement>,
): boolean {
  return (
    typeof acknowledgement.requestKey === "string" &&
    acknowledgement.requestKey.length > 0 &&
    typeof acknowledgement.hash === "string" &&
    acknowledgement.hash.length > 0 &&
    acknowledgement.fitOk === true &&
    acknowledgement.fontsReady === true &&
    acknowledgement.issues.length === 0 &&
    (acknowledgement.fitIssues === undefined ||
      acknowledgement.fitIssues.length === 0)
  );
}
```

The check used to require a non-empty `filmFontSignature` as well, and `ThemeExportState` compared it with an expected value when one was supplied. No production caller supplied one: the composition viewer<sup>G3</sup> passed no `expectedFilmFontSignature`, so that comparison always short-circuited. Both acknowledgement<sup>G1</sup> message types, the `film-theme` ready reply and the `film-theme-error` refusal, drop the field, the message builders lose their signature<sup>G9</sup> argument, and `ThemeAcknowledgement`, `DraftRevisionIdentity`, the replies equality in `usePlayerReplies`, `acknowledgedIdentity` and `useGateAcknowledgement` lose it too. The composition viewer and the motion preview dialog<sup>G25</sup> stop rendering `data-acknowledged-font-signature` and keep `data-acknowledged-theme-hash` and `data-acknowledged-request-key`. Everything that blocks a stale export<sup>G7</sup> is unchanged: an acknowledgement for another request key<sup>G36</sup> leaves export `pending`, a late success for a superseded request is kept only as the last valid revision<sup>G19</sup>, and a draft<sup>G54</sup> with token issues is refused as `draft-issues`. The rewritten editor tests keep these cases: editing A, then B, then A again needs a fresh reply, a late success from A does not unblock B, and download stays disabled until request key, hash, fit and fonts all match.

### 7.5 The helper dialog's live player now posts its replies through `useGateAcknowledgement`, the hook the other live films use

This finishes §7.4's change to acknowledgements<sup>G1</sup>: the helper<sup>G17</sup> dialog's live player<sup>G21</sup> was the one sender that built them by hand. `HelperPlayer` built its two messages itself: the ready acknowledgement once fonts loaded, and `font-load-failed` when they failed. It now calls `useGateAcknowledgement` with `fitOk: true` and a module-level empty issue list, because helpers have no text fit check<sup>G52</sup>, and `shouldPostToParent: true`. Two new cases in that hook's tests post exactly those two messages, with the echoed request key<sup>G36</sup>, so the helper's messages are unchanged apart from the removed signature<sup>G9</sup>.

## 8. Fit reports, the stock fit check and theme snapshots drop the fields and options that only the deleted font calculation read, or that nothing read

This strand removes what §4 and §7 left behind. Each removal is checked by the type checker, and none changes a fit result.

### 8.1 `FilmTextFitReport` loses `filmFontSignature` and `revision`, which nothing in production read

`getFilmTextFitReport` wrapped each stock or storyboard<sup>G51</sup> report to attach the closure<sup>G28</sup>'s signature<sup>G9</sup>, and every report carried a `revision` string that callers set to whatever identified their request: a file name, a source hash, the word `gate`. Nothing read either field, so both go, and the `revision` option goes from the film<sup>G8</sup>, storyboard and stock report options, from the evaluate functions in `src/showcase/textFit/`, and from their callers in the `video`, `motion` and showcase<sup>G43</sup> scripts, the Remotion<sup>G35</sup> entries, the live player<sup>G21</sup> and the gallery page<sup>G23</sup>. A report sent in an HTTP error body is still serialized whole; no client read either field. The fit collector's<sup>G10</sup> own `TextFitReport.revision` stays, defaulting to `"0"`. After this change no production code passes a `revision` to the collector or reads that field. The design spec kept it because the Design tokens tab's background check of every preset<sup>G48</sup> records which draft<sup>G54</sup> revision it checked, but that record is a separate field, `CatalogFitSnapshot.revision`, so the collector's field is now always `"0"` and unread.

### 8.2 The stock fit check stops collecting font roles, and its fit results are unchanged

`getStockFitFromParsedRequest` is the entry point every stock preset's<sup>G48</sup> fit check<sup>G52</sup> goes through. It used to pass an `onSlot` callback to `getRenderedTextFitReport`, collect each painted slot's<sup>G44</sup> font role<sup>G39</sup> into a map for the closure<sup>G28</sup>, return those slots beside the report, and stamp the caller's `revision` onto a cached report on a cache hit. It now returns `{ report }` and returns a cached result as is:

**File: `apps/ava-video-producer/src/stock/textFit/getStockFitFromParsedRequest.ts`**

```typescript {11,13,14,15}
function _getRenderedFit({
  request,
  outerSource,
  frameCoverage,
}: Readonly<Options>): Fit {
  const key = buildRenderedFitCacheKey({ request, frameCoverage });
  ...
  const entries = LAST_RENDER.get(outerSource) ?? {};
  const cached = entries[coverage];
  if (cached?.key === key) {
    return cached.fit;
  }
  const fit = {
    report: getRenderedTextFitReport({ request, outerSource, frameCoverage }),
  };
  entries[coverage] = { key, fit };
  LAST_RENDER.set(outerSource, entries);
  return fit;
}
```

Inside `getRenderedTextFitReport`, the collector<sup>G10</sup> calls `onSlot?.(slot)` and then measures the slot<sup>G44</sup> with `getTextFitInsideOwnBounds(slot)`; the callback's return value is ignored, and the removed callback only wrote into a map local to the old function. So the measurement, the issues and the layouts are the same with or without it. The only field that differs is the report's own `revision`, which is now always `"0"`, and §8.1 shows that no reader of a film<sup>G8</sup> report saw it: `evaluateStockRequestTextFit` copies only the report's issues and layouts. A cache hit now returns the same report object instead of a copy with a new `revision`, and the updated cache test asserts exactly that. `StockFitEvaluation` loses `fontSlots` and `normalizedRequest`, and `getCachedStockFontSignature`, a cache kept only for the signature<sup>G9</sup>, is deleted. The baseline comparison script `scripts/textFit/comparePaintMeasured.mts`, written to check the move of stock presets<sup>G48</sup> to measuring the text each graphic paints, compares every preset's fit verdicts, issues and text positions with recorded baselines. It ran over all 170 presets (76,623 rows) at `13dc03bfa` with `"failures":0` for each; nothing under `src/stock` or `scripts/textFit` changed after that revision except tests.

### 8.3 `expectedTypographySignature` is removed, and a theme snapshot or film request that still sends it is rejected

A theme snapshot<sup>G56</sup> could carry `expectedTypographySignature`, and resolving the snapshot threw a `Stale typography signature` error when it differed from the resolved theme's<sup>G38</sup> `typographySignature`. No producer code set it. The field goes from `VideoThemeSnapshot`, `VideoThemeSnapshots.fromLibrary`, `addPatches` and `toResolvedTheme`, from `makeSnapshotFromThemeRequest`, `loadVideoThemeSnapshot`, the showcase<sup>G43</sup> film<sup>G8</sup> theme option and the snapshot message schema:

**File: `apps/ava-video-producer/src/showcase/FilmThemeMessages/filmThemeMessageSchemas.ts`**

```typescript
export const snapshotSchema = z.strictObject({
  themeId: z.string().regex(VIDEO_THEME_SLUG_PATTERN),
  documents: z.array(videoThemeDocumentSchema).max(8),
  patches: z.array(videoThemePatchSchema).max(4),
});
```

Both schemas, the snapshot message schema and the showcase<sup>G43</sup> film<sup>G8</sup> options schema (`ShowcaseFilmOptions.ts`), are strict objects, so a snapshot or a film option that still sends the field now fails validation with an error naming it, and two tests pin that refusal. `ResolvedVideoTheme.typographySignature` stays: `makeResolvedVideoThemeFromLibrary` hashes it into the theme hash<sup>G55</sup>, so the theme hash still changes when a role's<sup>G39</sup> font binding changes. The function that computes those bindings, in the renamed `getRoleDependenciesFromResolvedTiers.ts`, keeps only the bindings and drops the asset list nobody reads.

## 9. Interface changes

No showcase<sup>G43</sup> screen looks different. One error path behaves differently: after a font fails to load in a showcase preview, editing the draft<sup>G54</sup> no longer retries it (§4.5). The other changes a user or a tool can observe are in files, messages and errors.

| Surface | Before | After |
| --- | --- | --- |
| A font error in the live player<sup>G21</sup> or the gallery page<sup>G23</sup> | The next draft<sup>G54</sup> edit or retry started a new load | Stays until the failed gate<sup>G33</sup> remounts, which in the live player<sup>G21</sup> means until the iframe reloads (§4.5) |
| `delivery.json` of an export<sup>G7</sup> | `filmFontSignature`, `fontInstanceDigests` | `fontSetDigest`, the same for every film<sup>G8</sup> (§6.2) |
| `video render` after upgrading | Renders from an existing matching preview | Refuses each preview made before this change until a new `video preview` (§5.4) |
| `video preview` with a missing font file the film<sup>G8</sup> does not draw | Neither hashed nor staged<sup>G46</sup> that file, so did not notice it was missing | Stops with `Missing required font asset <fontId>/<instanceId> (<path>)` (§5.2) |
| Player acknowledgement<sup>G1</sup> messages | Optional `filmFontSignature` | No signature<sup>G9</sup> field (§7.4) |
| Theme snapshots<sup>G56</sup> and film<sup>G8</sup> theme options | Accepted `expectedTypographySignature` | Rejected by strict validation (§8.3) |
| Composition viewer<sup>G3</sup> and motion preview dialog<sup>G25</sup> attributes | `data-acknowledged-font-signature` present | Removed (§7.4) |
| `data-acknowledged-request-key` of the motion preview dialog<sup>G25</sup> | No snapshot digest | Its third segment is a snapshot digest (§7.3) |
| `delayRender` label while fonts load | `Load local fonts (<request key>:<p or v>:<b or c>)` | `Load local fonts (<p or v>:<b or c>)` (§4.4) |

## 10. Decisions

- **Each font readiness gate<sup>G33</sup> stays on the component it was mounted on and loads its entry point's whole font list, instead of one gate at the root of each entry point.** A root gate would hold Remotion<sup>G35</sup> composition registration and the whole gallery interface until fonts loaded, and the product-font wait<sup>G32</sup> is decided per film<sup>G8</sup> at the mount sites. The per-document<sup>G6</sup> cache makes every gate after the first free. A measured cost from repeated gates would reverse it.
- **The old bundled Figtree file loads in every entry point whose font policy allows it, instead of only when a text role<sup>G39</sup> names it, or never in the stock entry's renders.** Loading it only when a role names it would be a closure<sup>G28</sup> again, and turning it off on the stock entry would change a host<sup>G18</sup> policy the roadmap keeps; graphic text<sup>G16</sup> cannot name Figtree anyway. A Classic<sup>G2</sup> parity difference traced to the face would reverse it.
- **The font set<sup>G15</sup> includes the old bundled Figtree file as well as the 14 font files that have metric records<sup>G22</sup>, instead of those 14 only.** Staging<sup>G46</sup> and the fingerprint must cover every face any host<sup>G18</sup> may register, and one list keeps them in step. Retiring legacy Figtree<sup>G20</sup> would shrink the set to the curated files<sup>G4</sup>.
- **The font set<sup>G15</sup> digest in `delivery.json` is a SHA-256 over the per-file digests, computed in Node, instead of the synchronous hash the browser bundle uses for theme hashes<sup>G55</sup>.** Only the export<sup>G7</sup> path reads it, and a SHA-256 matches the file digests it summarizes. A browser reader for the value would reverse it.
- **The motion previews' request key<sup>G36</sup> includes a hash of the whole theme snapshot<sup>G56</sup> their fit check<sup>G52</sup> uses, instead of nothing, or a theme hash<sup>G55</sup> resolved with the preset<sup>G48</sup>'s own override<sup>G26</sup>.** With nothing, the gallery would reuse a fit report<sup>G11</sup> cached before a saved per-preset override; a theme hash resolved with the override would describe the theme's scopes<sup>G42</sup> a second time. A measured cost of hashing every card's snapshot would reverse it; the gallery's caches are judged in a later milestone.
- **Fonts load whether or not the fit check<sup>G52</sup> passes, instead of only once it passes.** With a constant set, waiting only delays faces the fixed draft<sup>G54</sup> needs, and the fit refusal is still reported first. A measured cost from loading the set for drafts that are never fixed would reverse it.
- **The `revision` field is removed from film<sup>G8</sup> fit reports<sup>G11</sup> and from the stock fit check<sup>G52</sup>'s results, instead of kept for callers to fill.** Callers filled it with whatever named their request, and the stock fit check stamped the caller's value onto cached reports, but nothing read it. A reader that needs to tell two fit reports apart would reverse it. The collector<sup>G10</sup>'s own `TextFitReport.revision` stays, always `"0"` and unread (§8.1, §11).
- **The `video preview` fingerprint now stops on a missing font file for every caller, instead of skipping the file when a caller passed no theme.** Skipping contradicted the rule that a missing font file stops every film<sup>G8</sup>, and only tests relied on it, because `video preview` and `video render` always pass the resolved theme<sup>G38</sup>. A production caller that must fingerprint a plan without the font files present would reverse it.
- **A resolved theme<sup>G38</sup> keeps its typography signature<sup>G58</sup>, the hash of each text role<sup>G39</sup>'s font choice, and only the check against an expected value is removed.** It is part of the theme hash<sup>G55</sup>, so removing it would let a font binding change without changing the hash. Moving the role bindings into the theme hash some other way would make it removable.
- **The functions that take one flag take a plain boolean, instead of an options object.** The repository's TypeScript rules do not wrap a single parameter in an object, so `VideoFontSet.getHostAssets(true)` and `useDocumentFontReadiness(needsProductFonts)` differ from the spec's `{ loadBundledLegacyFonts }` and `{ needsProductFonts }`. A second option on either function would bring back an options object.

## 11. Deliberately not handled

- **Documentation merged in from another branch is reviewed on that branch, not here.** The rewritten producer docs for how stock text fit is measured, that work's spec, plan and walkthrough, and the roadmap entry marking it done, arrive through a merge and are reviewed on their own branch. This walkthrough describes only this change's edits to `docs/video-theme.md`, `docs/video-pipeline.md` and `docs/shared-scene-library.md`.
- **The browser's digest check of each font file and the font readiness gate<sup>G33</sup> stay.** Every face is still fetched and hashed in each document<sup>G6</sup> before it is registered, except legacy Figtree<sup>G20</sup> on the gallery page<sup>G23</sup>, whose stylesheet already declares it (§4.3).
- **Each entry point's policy for loading the old bundled Figtree font and waiting for the Avandar app's own fonts does not change.**
- **The policy of the gallery's fit report<sup>G11</sup> cache and of the stock fit check<sup>G52</sup>'s one-entry render cache is left as it is.** This change only changes the key that indexes the gallery cache.
- **`makeFontFaceCssFromRegistry` still leaves curated faces<sup>G4</sup> out of the CSS it generates.** They load only through `ensureFontAssets`, with the digest check.
- **An asset list and a report field that nothing reads are left in place.** `getFallbackAssetsFromCuratedInstance` still returns an asset list beside the digests its only caller reads, and the collector<sup>G10</sup>'s `TextFitReport.revision` is always `"0"` (§8.1).
- **The design-token end-to-end test of switching to JetBrains Mono in a motion dialog fails.** Its failure is a stale `data-catalog-fit-report` assertion that predates this change, and the test passes with that assertion removed.
- **The `product-to-qetl` Atlas<sup>G23</sup> item cannot be captured at the start revision for the pixel comparison under the Classic theme<sup>G2</sup>.** A product component throws without its router context; the failure is unrelated to fonts.

## 12. Open questions

1. A font load error in the live player<sup>G21</sup> or the gallery page<sup>G23</sup> now lasts until the failed gate<sup>G33</sup> remounts, which in the live player means until the iframe reloads, where the next draft<sup>G54</sup> edit used to retry (§4.5). Is that acceptable, or should the gate retry when the showcase<sup>G43</sup> posts a new request?
2. Two Classic<sup>G2</sup> parity frames differ by 1 to 4 RGB levels under the default GPU rasteriser and match exactly under `swangle` (§4.7). Accept them now, or wait for the `swangle` comparison of every sampled frame of both films<sup>G8</sup>?

## 13. Sources

[1] W3C, "CSS Font Loading Module Level 3", section on the `check()` method of `FontFaceSet`. https://www.w3.org/TR/css-font-loading-3/

[2] Remotion, "delayRender() and continueRender()". https://www.remotion.dev/docs/delay-render

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. From `apps/ava-video-producer` on this branch, confirm the workspace root holds `.env.video-producer.local`, which the producer's licence guard copies into the app; see the licence section of `apps/ava-video-producer/README.md`. No database is needed. Build the generated files the focused tests read, without running the suite:

   ```sh
   pnpm test --test-shard=1/100000
   ```

2. Run the new and rewritten tests. All 160 pass at this revision. DOM suites need Node 24, so check `node --version` first.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet.test.ts src/textMetrics/loading/__tests__/hostFontSet.integration.test.ts src/textMetrics/loading/__tests__/fontReadinessLifecycle.integration.test.ts src/textMetrics/loading/__tests__/fontReadiness.integration.test.ts scripts/video/__tests__/font-staging-and-fingerprint.integration.test.ts scripts/lib/planHelpers/__tests__/preview-proof-matches-current-plan-assets.integration.test.ts scripts/showcase/makeFontSetDigestFromAssets/makeFontSetDigestFromAssets.test.ts scripts/showcase/getDeliveryThemeFromFilm/getDeliveryThemeFromFilm.test.ts scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts src/__tests__/nested-font-overrides-make-new-preview-requests.integration.test.ts src/showcase/GatedLiveFilm/useGateAcknowledgement/useGateAcknowledgement.test.tsx src/stock/textFit/getStockFitFromParsedRequest.test.ts src/showcase/textFit/__tests__/filmTextFit.integration.test.ts src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.test.ts src/videoThemeEditor/__tests__/fontPickerAndMessages.integration.test.ts src/videoThemeEditor/__tests__/fontFitStatus.integration.test.ts src/videoThemeEditor/__tests__/fontFitRegressions.integration.test.ts src/videoThemeEditor/__tests__/compositionThemeRegressions.integration.test.ts src/storyboard/hasProductShotsInStoryboard/hasProductShotsInStoryboard.test.ts
   ```

3. Confirm no film font signature<sup>G9</sup> or closure<sup>G28</sup> name remains. The first command prints nothing. The second prints only lines from the two tests that check a theme snapshot<sup>G56</sup> or film<sup>G8</sup> option still sending `expectedTypographySignature` is rejected (§8.3):

   ```sh
   rg filmFontSignature src scripts tests
   ```

   ```sh
   rg "fontDependencies/|getFontDependenciesFrom|expectedFilmFontSignature|expectedTypographySignature|getCachedStockFontSignature|StockFontReadinessGate|createFontLoadSequence" src scripts tests
   ```

4. Start the showcase<sup>G43</sup> on a free port:

   ```sh
   pnpm showcase --port 4183
   ```

5. Open `http://127.0.0.1:4183/motion.html?section=compositions&film=shared-object-handoff`. The **Shared-object handoff** dialog opens on the **Details** tab under the **Classic<sup>G2</sup> (built-in)** theme. Wait until **Download MP4** is enabled.
   - In the browser's developer tools, choose the dialog's player iframe (`live.html?id=shared-object-handoff`) as the console context and run:

     ```js
     [...document.fonts].filter((face) => face.status === "loaded").map((face) => face.family + " " + face.weight)
     ```

   - Expect the 15 faces listed in §4.3, although the Classic<sup>G2</sup> composition draws none of the curated ones.
     - **Before this change:** the list held only the faces the film's<sup>G8</sup> roles<sup>G39</sup> named.
     - **Now:** every face of the host's<sup>G18</sup> set is loaded.
   - Inspect the element in the dialog that carries `data-acknowledged-theme-hash`. It also carries `data-acknowledged-request-key`, shaped `shared-object-handoff:r1:<hash>:0`, and no `data-acknowledged-font-signature`.

6. Open `http://127.0.0.1:4183/motion.html?section=motions#decision-fork`. The **Choose one branch** dialog's `data-acknowledged-request-key` reads `decision-fork:<theme hash>:<snapshot digest>:{"preset":"decision-fork",...}`.

7. With the showcase<sup>G43</sup> still running, run the design-token end-to-end checks one at a time. All three pass:

   ```sh
   pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.fit.spec.ts -g "selecting an overflowing measured face" --workers=1
   ```

   ```sh
   pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.editing.spec.ts -g "a download waits for the player to acknowledge the theme" --workers=1
   ```

   ```sh
   pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.editing.spec.ts -g "an item override changes only that item" --workers=1
   ```

8. Check that a missing font file stops a storyboard<sup>G51</sup> preview, then put the file back:

   ```sh
   mv public/fonts/inter/500.woff2 /tmp/inter-500.woff2
   ```

   ```sh
   pnpm video preview storyboards/library.json
   ```

   - **Before this change:** the library storyboard<sup>G51</sup>, previewed under Classic<sup>G2</sup>, which draws no Inter face, neither hashed nor staged<sup>G46</sup> that file, so its preview did not notice the file was missing.
   - **Now:** the preview stops with:

     > Missing required font asset inter/500 (fonts/inter/500.woff2)

   ```sh
   mv /tmp/inter-500.woff2 public/fonts/inter/500.woff2
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Acknowledgement | The message the live player<sup>G21</sup> sends back to the showcase<sup>G43</sup> page each time it receives a theme: whether the film's<sup>G8</sup> text fits and its fonts have loaded, the theme hash<sup>G55</sup> it drew, and the request key<sup>G36</sup> it answers. The composition viewer<sup>G3</sup> enables **Download MP4** only for an acknowledgement that answers its current request with both checks passing. |
| **G2** Classic theme (Classic) | The built-in theme that keeps the producer's original look and uses no curated face<sup>G4</sup>: its text is set in legacy Figtree<sup>G20</sup>, Arial, Courier and the system monospace font. |
| **G3** Composition viewer | The showcase<sup>G43</sup> dialog that opens when a user clicks a composition or sample film<sup>G8</sup> card in the Motion Atlas<sup>G23</sup>: the film's live player<sup>G21</sup>, its **Details** and **Design tokens** tabs, and **Download MP4** (pictured in §4.3). |
| **G4** Curated face (curated file, curated files) | One weight of a font family the producer ships with a metric record<sup>G22</sup>, stored as one file under `public/fonts/`: Figtree Studio, Inter and JetBrains Mono at four weights each, plus two symbol fallbacks, 14 in all. The code calls each one a curated font instance (`CuratedFontInstance`). |
| **G5** Delivery record | The `delivery.json` file the showcase<sup>G43</sup> writes beside each exported<sup>G7</sup> MP4, recording the theme it was rendered with and, after this change, the font set<sup>G15</sup> by one digest. Nothing in the producer reads it back. |
| **G6** Document | One browser page or iframe, with its own list of registered fonts (`document.fonts`): a Remotion<sup>G35</sup> render's headless page, one live player<sup>G21</sup> iframe, or the Motion Atlas<sup>G23</sup> page. A font registered in one document is not available in another, so each loads the font set<sup>G15</sup> itself. |
| **G7** Export | An MP4 the showcase<sup>G43</sup> renders when a user clicks **Download MP4**, with the film's<sup>G8</sup> theme and the user's unsaved edits. The showcase server writes a delivery record<sup>G5</sup> beside it. |
| **G8** Film | Anything the showcase<sup>G43</sup> can play in a live player<sup>G21</sup> or export<sup>G7</sup>: a storyboard<sup>G51</sup> film, a stock film (one stock preset<sup>G48</sup> on its own, with an id such as `stock-decision-fork`), a helper<sup>G17</sup>, or a fixed composition<sup>G13</sup> such as the title study. The producer's naming guide uses "film" only for a video made from a storyboard; the code's `Film` type is this wider one. |
| **G9** Film font signature (signature, signatures) | A short hash the per-film font closure<sup>G28</sup> computed for one film<sup>G8</sup> over which font each text role<sup>G39</sup> in each part of the film used and the font files it chose (`filmFontSignature`). This change deletes it, with every field that carried it. |
| **G10** Fit collector (collector) | The object that records the measurement of each text slot<sup>G44</sup> while a stock graphic<sup>G47</sup> is drawn for its text fit check<sup>G52</sup>, and turns those measurements into a report (`TextFitCollector`). |
| **G11** Fit report | The result of the text fit check<sup>G52</sup> for one film<sup>G8</sup>: whether all of its text fits, and an issue for each slot<sup>G44</sup> that does not (`FilmTextFitReport`). |
| **G12** Fit snapshot | The theme snapshot<sup>G56</sup> a motion card's<sup>G24</sup> or the motion preview dialog's<sup>G25</sup> fit check<sup>G52</sup> runs against: the theme with the draft<sup>G54</sup>'s theme-wide edits plus that stock preset's<sup>G48</sup> own override<sup>G26</sup>, and no other item's unsaved overrides. |
| **G13** Fixed composition | A composition whose content is written in code rather than in a storyboard<sup>G51</sup>: the title study, Motion Lab and Demo. The per-film font closure<sup>G28</sup> kept a list of text roles<sup>G39</sup> for each, written by hand. |
| **G14** Font manifest | The generated file `src/textMetrics/data/manifest.json` that lists each curated face's<sup>G4</sup> file with the SHA-256 digests of the file and of its metric record<sup>G22</sup>. The code imports it, so the browser and Node read the same digests without opening any file. |
| **G15** Font set | The 15 font files the producer ships: the 14 curated faces<sup>G4</sup> and the legacy Figtree<sup>G20</sup> file, listed in code by `VideoFontSet`. After this change every host<sup>G18</sup> loads it, every render copies it, every preview fingerprint<sup>G30</sup> hashes it, and each delivery record<sup>G5</sup> names it by one digest (`fontSetDigest`). |
| **G16** Graphic text (graphic roles) | Text drawn inside a stock graphic<sup>G47</sup>, styled by the theme's `text.graphic.*` roles<sup>G39</sup>, which accept only Arial, Courier and the curated faces<sup>G4</sup>. |
| **G17** Helper | A live demonstration of one shared animation function, such as the Ease out curve, shown in the Motion Atlas's<sup>G23</sup> Helpers section. Helpers have no text fit check<sup>G52</sup>. |
| **G18** Host | One of the six entry points that draw films<sup>G8</sup>, each with its own font policy: whether it loads legacy Figtree<sup>G20</sup> and whether it waits for product fonts<sup>G32</sup>. Four render MP4s through Remotion<sup>G35</sup>; the other two are the showcase's<sup>G43</sup> live player<sup>G21</sup> and its Motion Atlas<sup>G23</sup> page. |
| **G19** Last valid frame (last valid revision) | The last frame a showcase<sup>G43</sup> preview drew under a theme draft<sup>G54</sup> that passed its text fit check<sup>G52</sup> and loaded its fonts. While a newer draft fails or is still loading, the preview keeps showing that frame. |
| **G20** Legacy Figtree (bundled legacy face, bundled legacy faces) | The variable Figtree font file (`public/fonts/figtree-latin.woff2`, weights 300 to 900) that the Classic theme's<sup>G2</sup> stage text<sup>G45</sup> uses. It has no metric record<sup>G22</sup>, its digest is pinned in code rather than in the font manifest<sup>G14</sup>, and the product entry never loads it. |
| **G21** Live player | The iframe that plays a film<sup>G8</sup> inside a showcase<sup>G43</sup> dialog (`live.html?id=<film>`), in the composition viewer<sup>G3</sup> and in a helper's<sup>G17</sup> dialog (pictured in §4.3). It is a separate document<sup>G6</sup> from the Motion Atlas<sup>G23</sup> page around it. |
| **G22** Metric record | The recorded measurements of one curated face<sup>G4</sup>, such as each glyph's width and the face's ascender and descender, stored as JSON under `src/textMetrics/data/`. The text fit check<sup>G52</sup> measures text with these rather than asking the browser. |
| **G23** Motion Atlas (Atlas, gallery page) | The showcase's<sup>G43</sup> main page (`motion.html`), with sections for motions, compositions, sample films<sup>G8</sup> and helpers<sup>G17</sup>. Each entry in it is an Atlas item with an id, such as `decision-fork`; the code calls the page the gallery. |
| **G24** Motion card | A card in the Motion Atlas's<sup>G23</sup> Motions section that draws its stock preset's<sup>G48</sup> animation live, in the Motion Atlas page's own document<sup>G6</sup> (pictured in §4.3). Clicking it opens the motion preview dialog<sup>G25</sup>. |
| **G25** Motion preview dialog | The dialog a motion card<sup>G24</sup> opens: the stock preset<sup>G48</sup> drawn larger, beside its **Details** and **Design tokens** tabs, still in the Motion Atlas<sup>G23</sup> page's document<sup>G6</sup> (pictured in §4.3). |
| **G26** Override | Theme settings saved for one Atlas<sup>G23</sup> item only, made in the Design tokens tab by applying an edit to that item alone, through an option such as **This composition only** (pictured in §7.1). An override saved for a stock preset<sup>G48</sup> also applies wherever a storyboard<sup>G51</sup> film<sup>G8</sup> shows that preset. |
| **G27** Parity run | A pixel comparison made with `pnpm theme:parity`: it captures frames of Atlas<sup>G23</sup> items at one revision, renders the same frames at another, and reports every pixel that differs. |
| **G28** Per-film font closure (closure) | The calculation this change deletes, which listed the font files one film<sup>G8</sup> would draw with, from role<sup>G39</sup> lists kept by hand and by drawing each stock graphic<sup>G47</sup> at 19 sampled frames (`getFontDependenciesFromFilm` in `src/showcase/fontDependencies`). It is not a JavaScript closure. |
| **G29** Poster | The still image a composition or sample film<sup>G8</sup> card shows in the Motion Atlas<sup>G23</sup>, rendered for each theme by `pnpm atlas:posters`. |
| **G30** Preview fingerprint | The record `video preview` keeps of everything a preview depended on: the storyboard's<sup>G51</sup> bytes, its media, the renderer's source files and, after this change, all 15 font files. `video render` computes it again and refuses to start unless it still matches. |
| **G31** Preview manifest | The `manifest.json` file `video preview` writes under `out/<id>/preview/`, which holds the preview fingerprint<sup>G30</sup>. |
| **G32** Product fonts (product-font wait) | The Avandar app's own fonts, which a film<sup>G8</sup> needs as well as the font set<sup>G15</sup> when it shows real Avandar screens. The product-font wait is a host<sup>G18</sup> holding such a film until those fonts have loaded too; the product entry, the showcase<sup>G43</sup> render entry and the live player<sup>G21</sup> wait, and the other hosts do not. |
| **G33** Readiness gate (gate, gates) | The check that holds a film<sup>G8</sup> back in a showcase<sup>G43</sup> preview, or holds frame capture in a Remotion<sup>G35</sup> render, until its document<sup>G6</sup> has registered every font on its host's<sup>G18</sup> list, checking each file it fetches against its digest (`FontReadinessGate` and its hook, `useDocumentFontReadiness`). |
| **G34** Readiness key | The label the readiness gate<sup>G33</sup> files its loading result under, `<p or v>:<b or c>`: whether it waits for product fonts<sup>G32</sup>, and whether its host<sup>G18</sup> loads legacy Figtree<sup>G20</sup>. A result filed under one key is never read as the state of another; the code calls it `effectiveKey` and stores it in a field named `requestKey`, which is not a showcase<sup>G43</sup> request key<sup>G36</sup>. |
| **G35** Remotion | The React library the producer makes videos with. A Remotion render opens a film<sup>G8</sup> in a headless browser page and captures its frames into an MP4, and `delayRender` holds the capture until the page reports it is ready. |
| **G36** Request key | The string a showcase<sup>G43</sup> page sends with each theme it asks a preview to draw, which the reply echoes so the page can tell a reply to its current request from a stale one. The composition viewer's<sup>G3</sup> is `<film>:r<request revision>:<theme hash>:<retry count>`; the motion previews' is the stock preview key<sup>G49</sup>. |
| **G37** Request revision | The number the composition viewer<sup>G3</sup> gives each request it posts to the live player<sup>G21</sup>: it starts at 1 and goes up by one whenever the trigger key<sup>G57</sup> changes, and the request key<sup>G36</sup> carries it as `r<number>`. |
| **G38** Resolved theme | A theme with every token reference replaced by its value and the overrides<sup>G26</sup> of one scope<sup>G42</sup> applied. Its hash is the theme hash<sup>G55</sup>. |
| **G39** Role (text role) | A named text style in a theme, such as `title`, `kicker`, `caption` or `text.graphic.choice`, which sets the font family, weight, size and colour of all text drawn in that role. |
| **G40** Root theme hash | The theme hash<sup>G55</sup> resolved at a film's<sup>G8</sup> own scope<sup>G42</sup>, which the showcase<sup>G43</sup> and the live player<sup>G21</sup> compare. An override<sup>G26</sup> saved for a stock preset<sup>G48</sup> shown inside the film does not change it. |
| **G41** Scene | The code that draws one kind of storyboard<sup>G51</sup> shot, such as a title card or a product window. For each scene, the per-film font closure<sup>G28</sup> kept a list of text roles<sup>G39</sup>. |
| **G42** Scope | The list of Atlas<sup>G23</sup> ids whose overrides<sup>G26</sup> apply when a theme is resolved for one part of a film<sup>G8</sup> (`overrideIds`). A film's own scope holds only its id; a stock preset<sup>G48</sup> shown inside a storyboard<sup>G51</sup> film is drawn in a nested scope that adds the preset's id, so its override applies there. |
| **G43** Showcase | The producer's local website, started with `pnpm showcase`, for browsing, theming and exporting<sup>G7</sup> motions and films<sup>G8</sup>. Its main page is the Motion Atlas<sup>G23</sup>. |
| **G44** Slot | One place in a stock graphic<sup>G47</sup> where a piece of text is drawn, with the box it must fit inside, such as one branch label in `decision-fork`. |
| **G45** Stage text | Text a film<sup>G8</sup> draws outside any stock graphic<sup>G47</sup>, such as titles, kickers, captions and the text of app windows, styled by the theme's `text.stage.*` roles<sup>G39</sup>. Under the Classic theme<sup>G2</sup> it uses legacy Figtree<sup>G20</sup>. |
| **G46** Staging (stages, staged) | Copying the font set<sup>G15</sup> and a film's<sup>G8</sup> media into a fresh public directory before Remotion<sup>G35</sup> bundles a render, checking each font file against its digest on the way (`stageSelectedPublicAssets`). |
| **G47** Stock graphic | The animated diagram a stock preset<sup>G48</sup> draws, such as the branching decision of `decision-fork`. |
| **G48** Stock preset (preset, presets) | One ready-made animated diagram in the producer's library, such as `decision-fork`, titled "Choose one branch"; each has a motion card<sup>G24</sup> in the Motion Atlas<sup>G23</sup>. The producer's naming guide calls these motions. |
| **G49** Stock preview key | The request key<sup>G36</sup> a motion card<sup>G24</sup> and the motion preview dialog<sup>G25</sup> give each fit check<sup>G52</sup>, `<preset>:<theme hash>:<snapshot digest>:<request JSON>`. It selects the cached fit report<sup>G11</sup> to reuse and decides when the last valid frame<sup>G19</sup> is replaced. |
| **G50** Stock request | A request to draw one stock preset<sup>G48</sup> with specific content: the preset's id and its input, such as `{ "preset": "decision-fork", "input": ... }`. |
| **G51** Storyboard | A JSON file that describes a film<sup>G8</sup> shot by shot, with its captions and narration, which the `video` commands preview and render. The code and those commands call the file a plan. |
| **G52** Text fit check (fit check) | The producer's check, before a preview or export<sup>G7</sup>, that every piece of text in a film<sup>G8</sup> fits its slot<sup>G44</sup> under the film's theme, measured from each face's metric record<sup>G22</sup> rather than by the browser. For a stock preset<sup>G48</sup> it draws the graphic at sampled frames and measures each slot it paints. |
| **G53** Theme document | The JSON file that defines one custom theme: its tokens, the theme it extends and its overrides<sup>G26</sup>. |
| **G54** Theme draft (draft) | The unsaved edits a user has made in the Design tokens tab. Previews draw with them, and an export<sup>G7</sup> renders with them. |
| **G55** Theme hash | A short, fast, non-cryptographic hash of a resolved theme<sup>G38</sup>, covering every token value and each role's<sup>G39</sup> font, such as `1ea33c3c0e01f50cbd6d98622839`. The showcase<sup>G43</sup> and the live player<sup>G21</sup> compare it to agree on which theme a preview drew. |
| **G56** Theme snapshot | Everything needed to rebuild one theme in another page or process: its id, the theme documents<sup>G53</sup> it is built from, and the user's unsaved edits. The showcase<sup>G43</sup> posts one to the live player<sup>G21</sup> with each request, and each film<sup>G8</sup> carries its theme as one. |
| **G57** Trigger key | The value whose change makes the composition viewer<sup>G3</sup> start a new request: the film<sup>G8</sup> id, the whole theme snapshot<sup>G56</sup> as JSON, the appearance options and the retry count (`makeTriggerKeyFromCompositionRequest`). |
| **G58** Typography signature | A hash of the font, weight and style each role<sup>G39</sup> of a resolved theme<sup>G38</sup> uses (`typographySignature`). It is part of the theme hash<sup>G55</sup>, so changing any role's font changes the theme hash. |

</small>
