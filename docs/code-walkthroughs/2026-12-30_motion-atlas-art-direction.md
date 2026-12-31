# Motion Atlas themes, previews and downloads

<small>Prepared December 30, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>232</td><td>Insertions (+)</td><td>4,502</td></tr>
> <tr><td>Added</td><td>190</td><td>Deletions (-)</td><td>114</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+4,388</td></tr>
> </table>

</small>

## 1. Purpose

A producer choosing a look for a diagram, composition or sample film needs to
see the same choice while browsing, playing and preparing the item for
delivery. The Motion Atlas previously opened in Classic, could lose the
selected theme from links as the producer browsed, and opened storyboard
scenes with their authored theme even when the catalog card showed a
different look.

This change:

- Adds five approved themes and adjusts how selected animations look in seven combinations of theme and animation (§4).
- Protects the five bundled themes<sup> G3</sup> and preserves older saved theme documents (§5).
- Opens a fresh Atlas in Avandar Daylight and preserves explicit theme choices across navigation (§6).
- Uses the selected theme for catalog scene<sup> G4</sup> previews and download requests, including the player readiness check (§7).

Reviewed commit `586f0c6fbc26a419f12f6bcb32227741a91e0a85`.

## 2. Background technical context

```text
apps/ava-video-producer/
├── themes/                                  (changed)
├── showcase/assets/atlas/                   (changed)
├── scripts/showcase/
│   ├── createThemeStore/                    (changed)
│   └── ShowcaseFilms/
└── src/
    ├── videoTheme/VideoThemeSnapshots/       (changed)
    ├── videoThemeEditor/ThemeDrafts/
    ├── gallery/                              (changed)
    ├── continuity/gallery/CompositionViewer/ (changed)
    └── showcase/useFilmControl.ts             (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `themes/` | The producer bundles these colour, type and styling documents into its theme library. `makeResolvedVideoThemeFromLibrary` turns a selection into concrete styling. |
| `showcase/assets/atlas/` | Card stills are stored by theme ID and catalog item ID. The gallery loads them independently of the live preview. |
| `createThemeStore` | The showcase server's theme store reads and writes saved theme documents and protects bundled IDs. |
| `ShowcaseFilms` | The showcase server loads the film and resolves its theme request to a snapshot<sup>G11</sup>. `FilmComposition` applies plan and shot colours where authored. `getDeliveryThemeFromFilm` records the saved theme ID and the resolved base theme<sup> G2</sup> hash. |
| `VideoThemeSnapshots` | Converts saved render snapshots<sup>G11</sup> to and from a theme library. `mergeVideoThemeLayers` applies the chosen theme's inheritance chain, then its item overrides and request patches<sup>G10</sup>. |
| `ThemeDrafts` | Turns the producer's theme selection and edits into a preview snapshot<sup>G11</sup> and an export theme request. |
| `gallery/` | `GalleryVideoTheme` provides the theme library, selection and edits from `useVideoThemeDraft` to the Atlas galleries. |
| `CompositionViewer` | The open item view sends theme updates and gates downloads. `isSceneEntry` identifies the storyboard scenes in `CONTINUITY_CATALOG`. |
| `useFilmControl` | The player receives control messages from the gallery and reports its theme readiness. |

</small>

## 3. Shape of the solution

The theme documents describe the picture, the Atlas chooses which document
to use, and the player and export loader independently resolve the choice.
An item can keep its authored shot<sup> G1</sup> styling on top of the selected base theme<sup> G2</sup>.
The five bundled documents use the existing version 1 schema. Catalog scenes<sup> G4</sup>
now send theme data through the existing player and export message formats.
The same visual guidance is used to evaluate frames in all five looks.

```mermaid
flowchart TD
  docs["Bundled and custom theme documents"]
  choose["Atlas theme choice and unsaved edits"]
  poster["Catalog card requests a still by theme and item"]
  snapshot["Live player receives the theme snapshot"]
  request["Download sends the theme ID and optional patch"]
  loader["Export loader resolves<br/>the theme under<br/>the same rules"]
  docs --> choose
  choose -->|Selected theme ID| poster
  choose -->|Selected theme and edits| snapshot
  choose -->|Saved ID and draft for this item| request
  snapshot -->|Current key and hash match, fit and fonts ready| request
  request --> loader
  docs -->|Saved theme documents| loader
```
> *The card looks up a still by theme and item. The Atlas builds a snapshot<sup>G11</sup>
> for the player and an export request from the same theme selection and draft.
> The player response determines when the Atlas can send the export request.*

## 4. Five themes provide distinct looks, with targeted changes at seven theme and animation pairings

The selected theme sets the overall palette and type. The approved
motion-specific treatments<sup>G12</sup> change where the audience looks by adjusting
existing text roles, lines, surfaces and marks [1].

### 4.1 Five bundled looks use their established IDs

| Theme | Stable ID | Ground / surface | Text / accent | Primary face |
| --- | --- | --- | --- | --- |
| Avandar Daylight | `avandar-daylight` | `#eff4fb` / `#ffffff` | `#102a43` / `#0b4aea` | Figtree Studio |
| Avandar Night | `avandar-night` | `#0c2136` / `#243b53` | `#f8fafc` / `#75baff` | Figtree Studio |
| Paper | `folio` | `#f5f5f1` / `#fdfdfb` | `#102a43` / `#115b48` | Figtree Studio |
| Charcoal | `soundings` | `#25272c` / `#2d3138` | `#e3e7ef` / `#afdb9a` | Inter |
| Copper | `meridian` | `#161725` / `#161725` | `#f0f0f7` / `#ffb985` | Figtree Studio |

The Daylight document extends `figtree-studio`. The art direction designates
Daylight as the control [1]. The December 30, 2026 final local verification
checked the original H1 blob IDs and confirmed that Daylight matched the
approved H1 input byte for byte. The other four extend `avandar`. Night
applies the deeper navy to `ground`, `starterGround`, `starterBackground` and
`productBackdrop`. Paper uses the lighter ground and a `0.30` corner
multiplier. The menu names Paper, Charcoal and Copper use the same stored
IDs as their previous names.

### 4.2 Preset-level changes direct attention to the result

| Theme and preset | What the viewer should find in the frame |
| --- | --- |
| Night · Data Pipeline | The current stage has a ring. Completed stages show a check and tint. Pending stages retain a quiet background. |
| Paper · Source Merge | Three distinct input groups lead to the result. At the checked large size, the incoming strokes measure 3.3 px and the outgoing stroke measures 4.95 px. |
| Charcoal · Schema Mapping | Row bands and mono labels keep both endpoints legible. A check and ring appear at contact. |
| Copper · Metric Counter | Copper draws attention to the figure. The number, unit and qualifier remain visible with the panel and pill outlines suppressed. |
| Night · Metric Counter | The figure uses citron on navy while the supporting bars keep the blue accent. |
| Night · Word Reveal and Decision Fork | Citron singles out the emphasized word and arrow, or the selected path and its marker. |

Night starts with blue `#75baff` as its accent and gold `#eac589` as its
highlight. Metric Counter changes the local swatch that supplies
`$color.highlight` to `#f0ec7c` and points the figure to it. That gives
the number citron and leaves the regular accent blue. Word Reveal and
Decision Fork use the same local highlight as their accent. Their overrides
do not alter the accent on Data Pipeline.

The December 30, 2026 final local verification substituted five documents
in the built-in<sup>G3</sup> theme map for each comparison. It used the approved H1
documents and the preceding Paper revision, before Night's citron changes
[1]. Of 850 stock theme and preset<sup>G6</sup> pairs, 846 matched H1. The four
additional treatments<sup>G12</sup> accounted for the differences. Against the Paper
revision, 843 matched, with Night's three citron treatments accounting for
the other differences. All five results without a preset matched both
baselines. Motion, motion blur and camera settings matched in all 855
results for both comparisons.

The contrast test checks 49 declared text roles for each of the 850 stock
theme and preset<sup>G6</sup> pairs and for each of the five themes without a preset.
The fit tests sample default content in all 850 pairs and check every frame
in the seven treated pairs. The tests also check the marks for pending,
current and completed pipeline stages and the frame where each mapping row
connects.

The final verification checked hashes for five approved boards and all 38
retained frames. It also checked the metadata for all 38 frames, including
output sizes, requested versus rendered frames and font readiness. The
visual check inspected eight primary treatment<sup>G12</sup> stills and three Night
citron thumbnails, checking the pipeline state marks, line weights, field
labels and copper figures on their rendered backgrounds [1].

The producer guidance asks authors to identify a frame that lets a viewer
verify the claim. For example, someone should be able to count Source Merge's
three panels and follow the outgoing path after the title is covered. A
structural edge keeps the groups distinct while a data edge carries the
relationship. A product demonstration also needs a visible action and its
result, with a stable object or value linking the diagram and the screen [2].

## 5. Bundled themes are protected while older renders retain their authored theme documents

Bundling the five documents changes what the ordinary theme library protects.
A snapshot<sup>G11</sup> captures what an earlier render received, so reading it needs to
account for a document written when its ID was still available for custom
work.

### 5.1 The editor protects the bundled ID, and a render can carry historical data

The ordinary library uses `BUILT_IN_VIDEO_THEMES` for protected IDs and the
theme store refuses writes under them. The five compatibility IDs
`classic`, `avandar`, `starter`, `figtree-studio` and `inter-studio`
remain resolvable. Their canonical bundled values still win when an embedded
document uses one of those legacy IDs. A missing snapshot<sup>G11</sup> resolves Classic.

`VideoThemeSnapshots.toSource` builds a render library from the bundled
documents and accepted embedded documents. A custom ID can still supply its
own document. An embedded document using one of the five promoted IDs can also supply its
authored values. This preserves documents from before their IDs were bundled.
The snapshot<sup>G11</sup> reader remembers which documents under promoted IDs came
from the snapshot, so `VideoThemeSnapshots.fromLibrary` can include those
authors' values in the next snapshot. The
round-trip test saves the new snapshot as JSON and checks that reopening it
resolves the same styling. Ordinary bundled
documents are omitted when the snapshot is built, so a current Paper snapshot
can resolve from only its ID and patches<sup>G10</sup>.

| A producer's input | Render and subsequent snapshot |
| --- | --- |
| Current bundled Paper selection | `themeId: "folio"` selects bundled Paper. No bundled document is serialized. |
| Older snapshot<sup>G11</sup> with authored `folio` and a Ground of `#201510` | The embedded ground and its `shared-object-handoff` override `#111111` survive resolution and another snapshot<sup>G11</sup>. |
| Custom child of that authored `folio` | The child inherits `#201510`, while the item override stays with its parent. The next snapshot<sup>G11</sup> still embeds the historical parent. |

### 5.2 Drafting a protected theme previews the child that saving creates

Editing a built-in<sup>G3</sup> previews the prospective child, so saving the draft with
**Save as new theme** uses the same inheritance rule as playback. The child
inherits theme-level values and receives the producer's draft edits. Parent
item overrides have effect when rendering that parent. For example, a child
of Night can inherit blue and navy while Night's three citron treatments<sup>G12</sup>
remain local to Night. If a composition includes a nested preset<sup>G6</sup>, the
composition's own override still wins where both set the same value.

## 6. The Atlas uses Daylight on a fresh visit and shares explicit theme IDs

Theme compatibility determines what the Atlas can load. The **Theme** picker
and its URLs determine what the producer chooses and what a recipient gets
when opening a link.

### 6.1 A URL choice can become available after the first render

`ThemeDraftStorage.getActiveThemeIdFromLocation` first uses a
`theme` parameter that is already available. `useActiveThemeId` then
allows a remembered official or custom ID and supplies Daylight as the
Atlas fallback. The five bundled choices are available before the server
answers. The picker appends discovered custom themes once each and displays
a legacy choice while it is active. Existing storage keys preserve earlier
drafts. A legacy value in storage alone falls back to Daylight.

```mermaid
stateDiagram-v2
  state "Fallback or remembered theme is visible" as Visible
  state "Explicit custom theme is available" as Discovered
  state "Viewer has deliberately picked a theme" as Chosen
  [*] --> Visible: Explicit custom theme is still loading
  Visible --> Discovered: Discovery finds the explicit theme
  Visible --> Chosen: Viewer picks or reselects an option
  Discovered --> Chosen: Viewer picks or reselects an option
  Chosen --> Chosen: Discovery completes without replacing the pick
```
> *The viewer can act while a custom theme is loading. An intentional
> reselect commits the visible choice even when the picker value is unchanged.*

With `?theme=warm` still loading and Paper remembered, the picker shows
Paper while links carry `theme=warm`. After the server supplies Warm, it
becomes active on the open page. If the viewer deliberately reselects Paper
first, the picker stays in Paper, stores `folio`, and writes
`theme=folio` into the address and links. `ThemePicker` handles
same-option submission because a selection change event alone would miss
that intent.

### 6.2 Navigation links carry what is explicit in the address

`atlasThemeHref` appends the encoded explicit ID to each destination's own
selectors. Composition and Helper URL rewrites retain that ID while changing
a category or opening an item. Links to Atlas sections, a source film and
the home page follow the same rule. A bare address stays bare even when the gallery remembers a
theme. Motion keeps its hash-based preview links. A deliberate pick
replaces the current history entry and publishes an event so the existing
anchors read the new query value. On Motion Back, the selection hook reapplies
the deliberate pick to the restored address.

When a sandbox refuses the history write, the picker and memory still update.
The links reflect the earlier address in that environment.

## 7. Scene and continuity downloads wait for the current themed preview

Opening a catalog card starts a live player. A scene and a continuity
composition<sup> G5</sup> share the selected base theme<sup> G2</sup> and the check that makes the
download available, while each keeps its own supported controls.

### 7.1 Cards fetch a still independently of the live player

Each composition and sample-film card looks up
`assets/atlas/<theme-id>/<catalog-id>.jpg`. The five new sets contain 35
JPEGs each. The coverage test derives the expected filenames from the live
catalog and checks the sets for Classic and Avandar as well. A failed selected
poster<sup>G7</sup> can fall back to Classic with **Preview in classic theme**. If neither
loads, the card shows **NO POSTER YET**. The selected theme still supplies the
live player and export request. For example, the same entry has separate
[Daylight](../../apps/ava-video-producer/showcase/assets/atlas/avandar-daylight/brand-lockup.jpg)
and [Night](../../apps/ava-video-producer/showcase/assets/atlas/avandar-night/brand-lockup.jpg)
card stills.

### 7.2 The readiness check joins player state to the export request

The player checks the selected theme's snapshot<sup>G11</sup> while the export later
looks up the same saved theme ID and applies the request's patch<sup>G10</sup>. The viewer
holds the download until the current theme is ready and the active player
has separately reported the options the export uses.

#### Step 1. `useCompositionDraftTheme`

The settings derive the preview snapshot<sup>G11</sup> through `ThemeDrafts.toSnapshot`
and derive the download's `{id, patch?}` through `ThemeDrafts.toExportTheme`
from the same selection and valid draft. Previously a catalog scene<sup> G4</sup> sent no
selected snapshot. For Brand lockup with Night and no edits, this now means a
snapshot for `avandar-night` and export theme `{id: "avandar-night"}`.
The settings can compute both before the player is ready.

#### Step 2. `useCompositionTheme` and `useFilmControl`

**File: `apps/ava-video-producer/src/continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState.ts`**

```typescript {7-8,10-11}
function _matchesExpectedReadiness(
  input: Readonly<ThemeExportStateInput>,
): boolean {
  const { acknowledgement, expectedHash } = input;
  return (
    acknowledgement !== undefined &&
    _isForExpectedRequest(input) &&
    acknowledgement.hash === expectedHash &&
    acknowledgement.fontsReady !== false &&
    (!input.requireStrictReadiness ||
      (acknowledgement.fitOk === true && acknowledgement.fontsReady === true))
  );
}
```

The settings send the snapshot<sup>G11</sup> and the key for the current revision to the
iframe. The viewer requests strict readiness because a response with the
right theme values can arrive before the preview has finished checking text
and loading fonts. The player accepts theme messages for continuity and registered
catalog scenes<sup> G4</sup>. A fixed film outside that supported set still rejects the
theme message. The player applies the snapshot and reports its resolved hash,
text fit and font readiness to the gallery.

#### Step 3. `useCompositionDownload` and `ShowcaseFilms.load`

After readiness, the gallery submits the selected caption choice and theme.
Brand lockup previously sent `{captions: true}` in this example. The intercepted
request now contained `{captions: true, theme: {id: "avandar-night"}}`.
A valid unsaved draft adds a patch<sup>G10</sup> built from edits that apply to
the open item. A draft with edits only on other items still sends a patch,
which can be empty. On a built-in<sup>G3</sup> theme that tells the server to resolve
the same prospective child that the preview uses. A continuity download
also carries its appearance flags. The server's `loadVideoThemeSnapshot`
rebuilds the snapshot<sup>G11</sup> using the requested ID and any patch.

#### The preview and download use the same theme settings

Step 1 derives both representations from the same selected theme and valid
draft. Step 2 applies the preview snapshot<sup>G11</sup> in the player. Step 3 sends the
saved ID and applicable edits so the film loader can rebuild the theme the
producer previewed.

#### Only the current ready preview unlocks the download

In step 2 the viewer checks the reply against its expected request key<sup> G9</sup>
and theme hash. Even two requests that resolve to the same hash have
different keys when the preview revision<sup> G8</sup> advances. The controlled replay
for Brand lockup appends `-stale` to the key on a held ready reply. Download
stays disabled until the original reply arrives and step 3 can send the request.

```mermaid
stateDiagram-v2
  state "Pending · Download disabled" as Pending
  state "Ready · Download enabled" as Ready
  state "Blocked · Download disabled" as Blocked
  [*] --> Pending
  Pending --> Ready: Preview passes
  Pending --> Blocked: Check fails
```
> *This diagram follows the download check for one preview request. A reply
> with an old request key<sup> G9</sup> leaves a pending download disabled, as do fonts
> that are still loading.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Preview passes** | The player reply has the current request key<sup> G9</sup>, the expected theme hash, fitting text and loaded fonts. |
> | **Check fails** | The draft is invalid, the theme cannot be resolved, the player refuses the current request or reports a text-fit failure, or the wait times out. |

Changing the item or snapshot<sup>G11</sup> opens a new preview revision<sup> G8</sup>.
Changing continuity appearance options or selecting **Try again** also
opens a new request. The scene caption choice comes from the player's
separate options reply. If the active item had an earlier valid preview,
the viewer marks the preview as stale while the new theme request waits.
A late ready reply can still enable the download after a timeout if the
request is still current.

#### The exported film keeps its authored shot colours

Step 3 loads the selected theme as the base for rendering. The renderer
applies the scene plan and authored shot<sup> G1</sup> colours where they take
precedence, so changing the base theme<sup> G2</sup> preserves colours set by the author
for a particular shot.

#### Delivery metadata records the theme the player confirmed

Step 2 reports the hash of the item's resolved base theme<sup> G2</sup>. In step 3
`getDeliveryThemeFromFilm` resolves the film's rebuilt snapshot<sup>G11</sup> for the
same item. It records the saved theme ID and the same base hash in
`delivery.json`.

### 7.3 Tests compare the preview theme with the export loader's theme before encoding

The export-loader tests compare its resolved hash with the hash the player
would acknowledge for 13 scenes across all five themes. They check that
authored shots<sup> G1</sup> and durations are preserved, that direct ID-only scene
loads default to Classic, and that a valid unsaved patch<sup>G10</sup> yields the same
resolved hash for preview and delivery.

The browser acceptance spec opens Brand lockup and call to action and Shot
vocabulary in both Daylight and Night. It checks that each preview's ready
state exposes a request key<sup> G9</sup> with its resolved hash and that the
download sends the selected theme and caption setting. An additional case
injects a nonmatching response key and verifies that the button waits for
the current one. The browser spec intercepts the request before job creation.

A separate final headless check covered 20 combinations across all five
themes and four items. It opened Shared-object handoff, Ask before moving
data, Brand lockup and call to action, and Shot vocabulary. It decoded the card posters<sup>G7</sup> and
verified that the live player was ready for the current request key<sup> G9</sup>, with
text fitting and fonts loaded. After intercepting Download, it passed the
request to the film loader and compared the acknowledged theme hash with
the delivery metadata. Direct ID-only loads of all four items resolved to
Classic. The check stopped at delivery metadata, before job creation, MP4
encoding or pixel comparison.

## 8. What changes in the Atlas controls

The picker and preview controls are reached from the item the producer
opens. The approved screenshots and proof frames are untracked, so this
repo-only walkthrough uses the wireframe below and the tracked card stills
in §7.1.

```text
Motion Atlas home        Motions | Compositions | Sample films | Helpers

Catalog card                         Open item
+-----------------------------+      +-------------------------------+
| Card poster in chosen theme |      | Live preview                  |
| Preview in classic theme *  |      |                               |
+-----------------------------+      | Details | Design tokens **      |
                                     | Playback controls             |
                                     | Download MP4 ***              |
                                     +-------------------------------+
* Appears when the selected poster falls back.
** Theme and Save as new theme are in Design tokens on an editable preview.
   A catalog scene has no Design tokens tab or continuity appearance controls.
*** While the button waits, it shows Loading preview… or Applying design tokens…
    Download MP4 becomes available once the current preview is ready.
```

Scenes show a note explaining the selected theme and authored shot<sup> G1</sup>
colours. When a scene download is blocked, a refusal message directs the
producer to close the scene to choose another theme or open **Design tokens**
in a continuity composition<sup> G5</sup>. A timeout offers **Try again**. The stage
shows a stale-preview banner when the active draft has validation issues.

## 9. Decisions

- **Night uses deeper navy, Paper uses a lighter ground and softer corners, and three themes get new display names.**
  Night's earlier `#102a43` ground gave way to `#0c2136`, which increases
  contrast with the existing text and blue accent. Paper's earlier ground
  looked green, and its corners were sharper. The approved ground is
  `#f5f5f1` and the corner multiplier is `0.30`. Paper, Charcoal and Copper replace Folio, Soundings and Meridian
  in the picker and retain `folio`, `soundings` and `meridian` as saved IDs.
  Daylight remains the approved reference. Revisit with a new approved
  visual comparison, contrast checks for roles and rendered labels, and
  compatibility checks for saved IDs and old links [1].
- **Daylight replaces Classic as the fallback in the gallery.**
  The art direction chose Daylight as the control and gallery default.
  The gallery still honours an explicit legacy ID, and a direct ID-only scene
  load still defaults to Classic. The choice can be revisited with a new
  approved comparison and checks of old links and scene load defaults.
- **Colour and component treatments<sup>G12</sup> belong to the preset<sup>G6</sup> pairs whose frames were approved.**
  A shared override would recolour unrelated presets. The approval chose the
  softer 80% citron and 20% gold mixture for three Night presets after the
  earlier colour looked too stark. Revisit the treatment if review at both
  approved widths shows the intended state, relationship or number has
  become harder to read.
- **An old render can keep a theme document authored under an ID that is now protected.**
  Applying the ordinary store collision rule to old snapshots<sup>G11</sup> would replace
  those authored values. A different collision policy would need a migration
  that preserves the earlier rendered values.
- **Catalog scenes<sup> G4</sup> use the same readiness checks as continuity previews.**
  Using only the scene's original base theme<sup> G2</sup> would leave the selected poster<sup>G7</sup>
  and download request out of agreement. If a future scene accepts a different
  set of controls, its allowed payload and its preview-to-export agreement
  need their own check.

## 10. Known limits and verification scope

- **Light backgrounds authored in individual shots.** Racing pair's light shot
  and shots 4–6 of Shot vocabulary retain their authored light backgrounds.
  These Atlas scenes previously played and exported with Classic's scene accent
  at 2.91:1. They now also accept Night, Charcoal and Copper, whose scene accents
  measure 1.96:1, 1.26:1 and 1.48:1 against the authored fills. Those
  accents can be difficult to distinguish during scene playback and in
  exports. Preview readiness checks text fit and fonts. The stock contrast
  tests check declared text roles in their stock scopes [3]. The scene
  contrast remains a follow-up (G38).
- **Custom-theme discovery and stress fixtures.** A pending stale theme list
  can remove a newly saved custom entry from the live picker while the
  selected ID remains active (G16). The Motions page's fit count includes
  synthetic examples that stress text layout. Earlier checks of those 647
  examples found 646 fit in Daylight, Night, Paper and Copper, and 645 fit
  in Charcoal (G51). Default content passed. The open preview checks its own
  content before enabling download. G16 and G51 remain follow-ups without
  external tracker filings.
- **Scene downloads use the active draft's validation.** The gallery refuses
  a scene download when any override in the active draft fails theme
  validation, including an override for a different item. The refusal asks
  the producer to close the scene to choose another theme or to open
  **Design tokens** in a continuity composition<sup> G5</sup> to edit the draft.
- **Known browser failure (W16).** The JetBrains Mono fit case failed at the
  unchanged `[data-catalog-fit-report="true"]` locator before its stale-card
  assertions. The locator occurs only in that test in both revisions. The
  original base was inspected in Git only.
- **Checks run for this change.** The final focused Node checks passed 242/242
  on Node 24.11.1. The overlapping affected CI test groups passed 859/859 on
  Node 24.18.0. Separate configured browser runs on the checked tree passed
  navigation 26/26, composition appearance 8/8, editing 7/7 and motion
  content 3/3. The fit spec passed 6/7, with W16 failing. Exact CI Node
  24.15.0 and the Ubuntu runner were untested. The full Producer suite's
  25,480 passing tests are from the pre-conventions revision.

## 11. Open questions

There are no open questions for the reviewer.

## 12. Sources

[1] [Motion Atlas art direction and acceptance](../archive/2026-12-30-motion-atlas-art-direction.md#acceptance).

[2] [Visual direction for explainers and demos](../../apps/ava-video-producer/.claude/skills/product-demo/references/visual-direction.md).

[3] [Continuity compositions and authored scene constraints](../../apps/ava-video-producer/docs/continuity-compositions.md).

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. In a disposable checkout, follow the [Producer licence setup](../../apps/ava-video-producer/README.md#license-keys). The standalone Motion Atlas uses the Producer's local showcase and needs no Avandar database or sign-in. Install the dependencies from the repository root, install Chromium for the headless tests, and start the showcase.

   ```sh
   pnpm install --frozen-lockfile
   cd apps/ava-video-producer
   pnpm exec playwright install chromium --only-shell
   pnpm showcase --port 4183
   ```

2. In a fresh browser profile, open `/motion.html`. Click **Explore Metric landing**, then **Design tokens**, then **Theme**. Expect **Avandar Daylight (built-in<sup>G3</sup>)** selected and **Avandar Night (built-in)**, **Paper (built-in)**, **Charcoal (built-in)** and **Copper (built-in)** after it. Check that the address still lacks a `theme` query parameter. Block `GET /api/themes` in the browser and reload. The same five built-ins and preview should work. Unblock it before continuing.
3. With Paper selected, navigate to `/motion.html?theme=classic` and reopen the same picker. Expect **Classic (legacy)** selected and the only legacy choice. Select **Paper (built-in<sup>G3</sup>)** and reopen the picker. Classic should disappear and the address should contain `theme=folio`. Click **Compositions**, **Sample films**, **Helpers**, then the **Avandar Motion Atlas home** link. Check that each destination retains `theme=folio`. Paste a copied section link into a fresh profile and check that it opens in Paper.
4. Open `/motion.html?theme=classic`, open the metric preview and deliberately reselect the current **Classic (legacy)** or choose **Paper (built-in<sup>G3</sup>)**. Use browser Back to close the preview and check the new explicit choice and section link. Run the section and discovery regression spec, which also covers a pending custom **Warm** link, deliberate same-value selection, and navigation that starts with a bare URL. Run from the Producer directory with the showcase listening on 4183.

   ```sh
   pnpm exec playwright test --config playwright.motion.config.ts motion-navigation.spec.ts
   ```

5. In a disposable theme store, open the Daylight metric's **Design tokens** tab. Make one theme-wide **Accent** edit in **Look and feel** without using **This motion only**. Click **Save as new theme**, enter the name below in **New theme name**, and click **Create theme**. Expect the custom entry once after the five built-ins<sup>G3</sup>, with the edited preview. Reload the explicit URL and then visit a bare `/motion.html` in the same profile. The custom choice should survive both. Make this write only in a disposable checkout or store.

   > Atlas Review Warm

6. Open `/motion.html?section=compositions&theme=avandar-night` and inspect **Brand lockup and call to action** before opening its preview. Its card image URL ends in `assets/atlas/avandar-night/brand-lockup.jpg` and the image decodes. Click **Explore Brand lockup and call to action** and examine the live player. In **Details**, the scene's note says that downloads use the selected theme and that authored shot<sup> G1</sup> colors take precedence. Confirm that the scene has no **Design tokens** tab. Repeat with **Shot vocabulary** at `/motion.html?section=films&film=shot-vocabulary&theme=avandar-night` and with **Shared-object handoff** at `/motion.html?section=compositions&film=shared-object-handoff&theme=avandar-night`. The continuity preview offers **Design tokens** and appearance controls.
7. Block the request to `assets/atlas/avandar-night/brand-lockup.jpg` and open `/motion.html?section=compositions&theme=avandar-night` in a fresh page. Confirm that **Brand lockup and call to action** shows a decoded Classic poster<sup>G7</sup> and **Preview in classic theme**. Open the card and confirm that the live player still uses Night. Unblock the image request.
8. Run the two intercepted download checks separately. The scene spec checks the current player response before enabling **Download MP4**, including a reply with a deliberately nonmatching request key<sup> G9</sup> that must leave it disabled. The editing spec verifies a continuity download after an unsaved edit. Both intercept `POST /api/exports` and check request data without starting an encode.

   ```sh
   pnpm exec playwright test --config playwright.motion.config.ts composition-appearance.spec.ts --grep 'scene export matches|scene download waits'
   ```

   ```sh
   pnpm exec playwright test --config playwright.motion.config.ts design-tokens.editing.spec.ts --grep 'a download waits for the player'
   ```

9. Run the focused theme and poster<sup>G7</sup> guards from the Producer directory. Expect tests to cover the seven approved treatments<sup>G12</sup>, stock fit and contrast, historical snapshots<sup>G11</sup>, built-in<sup>G3</sup> protection, real scene loader parity and all seven poster sets.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-concurrency=3 \
     src/__tests__/atlasPresetThemes.integration.test.ts \
     src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.test.ts \
     scripts/showcase/createThemeStore/createThemeStore.test.ts \
     scripts/showcase/ShowcaseFilms/__tests__/catalogSceneThemes.integration.test.ts \
     tests/e2e/pipeline/catalog-posters-stay-current.test.ts
   ```

10. Open each address below under **Motions**. Drag **Preview frame** to the two indicated frames and confirm the **FRAME** readout. Inspect the primary frame for each width, then compare both frames at both sizes. Use the [archived approval](../archive/2026-12-30-motion-atlas-art-direction.md#acceptance) for the reference canvas dimensions and the Daylight control frames.

    | Address | Frame at 960 × 600 | Frame at 352 × 220 | What to look for |
    | --- | ---: | ---: | --- |
    | `/motion.html?theme=avandar-night#data-pipeline` | 75 | 170 | Pending, current and completed steps have distinct marks. |
    | `/motion.html?theme=folio#source-merge` | 124 | 64 | Three inputs stay countable and one heavier line leads to the result. |
    | `/motion.html?theme=soundings#schema-mapping` | 112 | 65 | Checks appear at contact and the path leads to the correct field name. |
    | `/motion.html?theme=meridian#metric-counter` | 132 | 65 | The copper number and unit lead, with the source qualifier readable. |

11. Use frame 132 at both sizes for Night's citron comparisons. Open the paths below one at a time. A citron figure leaves the supporting bars blue in Metric Counter. A citron word and arrow share the emphasis in Word Reveal. In Decision Fork, the citron path indicates the active choice. Compare an early frame with the settled result.

    ```text
    /motion.html?theme=avandar-night#metric-counter
    /motion.html?theme=avandar-night#word-reveal
    /motion.html?theme=avandar-night#decision-fork
    ```

12. Open `/motion.html?section=compositions&film=racing-pair&theme=avandar-night` and `/motion.html?section=films&film=shot-vocabulary&theme=avandar-night`. Compare the light authored shots<sup> G1</sup> after replacing `avandar-night` in each path with `soundings` and then `meridian`. The accents can be hard to read on the light backgrounds even if playback and download readiness succeed.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Authored shot | A segment of a film whose creator supplies settings such as background or colours. Those settings can take precedence over the selected base theme<sup> G2</sup>. |
| **G2** Base theme | The selected styling for an item before the film applies its authored settings. |
| **G3** Built-in (bundled theme, bundled themes) | A theme shipped with the producer. The theme store protects its ID from ordinary writes. |
| **G4** Catalog scene | A storyboard-based item offered in the Motion Atlas for preview and download. |
| **G5** Continuity composition | A catalog item assembled from a sequence of shots. Its preview offers appearance controls. |
| **G6** Motion preset (preset, presets) | A reusable animation offered in the Atlas, such as Metric Counter or Source Merge. |
| **G7** Poster | The still image shown on a catalog card before someone opens the item. |
| **G8** Preview revision | The version of the open item's preview that the viewer is waiting to hear about. Changes to the item, snapshot<sup>G11</sup>, continuity appearance options or retry attempt advance it. |
| **G9** Request key | The label the viewer sends with its current preview revision<sup> G8</sup> so it can identify the matching player reply. |
| **G10** Theme patch (patch, patches) | A set of edits applied to a selected theme for preview or download. |
| **G11** Theme snapshot (snapshot, snapshots) | The saved theme selection and any included documents or edits that allow a preview or render to recreate its look. |
| **G12** Treatment | A visual adjustment for one theme and motion preset<sup> G6</sup>, such as changing a highlighted number's colour. |

</small>
