# Motion Atlas themes from selection to download

<small>Prepared December 31, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>233</td><td>Insertions (+)</td><td>5,205</td></tr>
> <tr><td>Added</td><td>190</td><td>Deletions (-)</td><td>138</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+5,067</td></tr>
> </table>

</small>

## 1. Purpose

A producer could open a themed card for Brand lockup and call to action while the catalog scene<sup>G8</sup> still played and downloaded in Classic with its authored shot colours. Producers also needed to choose an Atlas<sup>G1</sup> theme before opening a preview, keep it while browsing, and share an address that opens with the same choice.

This change:

- Makes five approved looks available throughout the Atlas<sup>G1</sup> and applies citron to specific Night animations (§4).
- Shares the header and editor theme selection and carries deliberate theme choices through Atlas<sup>G1</sup> links (§5).
- Keeps the artwork in old film theme snapshots<sup>G9</sup> reproducible after those theme IDs become built-ins (§6).
- Keeps stock and scene<sup>G8</sup> downloads in agreement with the selected theme and valid unsaved edits (§7).

## 2. Background technical context

```text
apps/ava-video-producer/
├── themes/                                      (changed)
├── showcase/assets/atlas/                       (changed)
├── src/
│   ├── gallery/
│   │   ├── GalleryVideoTheme/
│   │   └── MotionGallery/PreviewDialog/
│   ├── videoTheme/
│   │   ├── makeVideoThemeLibraryFromDocuments/  (changed)
│   │   └── VideoThemeSnapshots/                 (changed)
│   ├── videoThemeEditor/ThemeDrafts/
│   ├── continuity/gallery/CompositionViewer/    (changed)
│   └── showcase/useFilmControl.ts               (changed)
└── scripts/showcase/ShowcaseFilms/
```

<small>

| Unit | What it is |
| --- | --- |
| `themes/` | Theme documents supply colours and other styling for video previews and exports. The five Atlas<sup>G1</sup> documents are bundled into the theme library<sup> G13</sup>. |
| `assets/atlas/` | Theme-specific still images for composition and sample-film cards. The gallery requests one using the selected theme and catalog item IDs. |
| `GalleryVideoTheme` | Shares the active theme and draft<sup>G5</sup> with the header, editor and previews. `GalleryItemTheme` supplies the relevant draft values to each live item preview. |
| `PreviewDialog` | `useStockPreviewFitState` checks the motion preview’s text and fonts. `usePreviewDownload` sends its validated content and draft<sup>G5</sup> theme for export. |
| `makeVideoThemeLibraryFromDocuments` | Builds the library used to find and resolve theme documents, including the bundled themes<sup> G2</sup>. |
| `VideoThemeSnapshots` | Saves and restores the theme documents and patches needed to reproduce a film's appearance. |
| `ThemeDrafts` | Converts editor changes into theme inputs for preview snapshots<sup>G9</sup> and export requests. |
| `CompositionViewer` | Holds the catalog player and controls. `CompositionSettings` prepares the theme for scenes<sup>G8</sup> and continuity compositions<sup> G3</sup>, which have additional appearance options. |
| `useFilmControl` | Handles controls inside the player. `FilmThemeMessages` validates theme requests and constructs replies for the gallery. |
| `ShowcaseFilms` | The Showcase server's film loader. It constructs the film used for delivery from the selected theme and request options. |

</small>

## 3. Shape of the solution

A producer chooses one active theme in the Atlas<sup>G1</sup>. The gallery applies it to the item under review, while the download sends the saved theme ID and any unsaved edits needed to reproduce the preview. Older films with embedded theme documents keep their own inputs during replay.

```mermaid
flowchart TD
    choice["Atlas header and editor theme selectors"]
    active["Gallery state with active theme and producer's draft"]
    selection["Address and links carrying an explicit theme choice"]
    item["Current item with effective theme and draft edits"]
    browser["Live stock or film preview"]
    export["Showcase export loads the selected theme and applies the request's draft"]
    choice -->|both update| active
    choice -->|deliberate choice writes| selection
    active -->|supplies| item
    item -->|resolves for| browser
    item -->|supplies theme ID and patch to| export
    browser -->|current preview readiness controls| export
```
> *The same selection drives both preview and export. The URL carries the explicit theme ID so a copied address can repeat that choice.*

## 4. Five bundled themes give the Atlas ready-to-use looks, with citron on selected Night animations

The registry gives the Atlas<sup>G1</sup> an ordered set of ready-to-use looks before the browser has received any custom themes<sup> G4</sup> [1]. The theme documents carry the approved appearance and stable identifiers.

| Atlas label | Theme ID | Appearance |
| --- | --- | --- |
| Avandar Daylight | `avandar-daylight` | Bright gallery baseline and default |
| Avandar Night | `avandar-night` | Deep navy `#0c2136` with a sky-blue default accent |
| Paper | `folio` | Ground `#f5f5f1` with a `0.30` corner multiplier |
| Charcoal | `soundings` | Graphite ground with a light foreground |
| Copper | `meridian` | Warm metallic accent |

### 4.1 Night uses citron on selected animations while its shared accent stays blue

Night uses the same `#f0ec7c` citron swatch on 23 of the 170 stock animations<sup> G10</sup>. The later approval supersedes the three-animation limit by adding exactly 20 to the original Metric Counter, Word Reveal and Decision Fork treatments. The other 147 keep their prior accent treatments. The shared sky-blue `#75baff` accent and gold `#eac589` highlight remain the theme defaults. Data Pipeline keeps its approved blue treatment [2].

**File: `apps/ava-video-producer/themes/avandar-night.theme.json`**

```json {10}
{
  ...
  "overrides": {
    ...
    "metric-counter": {
      "other": {
        "video": {
          "semantic": {
            "color": {
              "highlight": "$atomic.swatch.citron",
              ...
            },
            ...
```

Metric Counter's graphic figure reads the local highlight colour. The preset override assigns citron to that highlight. At frame 132, the figure reads **12,480** in citron, and the bars retain blue. Other additions follow the part of the animation that carries meaning. For example, changing the local highlight distinguishes a gate while keeping its surrounding route blue. Night's **Record to relationships** poster was updated for the new treatment. [Night poster](../../apps/ava-video-producer/showcase/assets/atlas/avandar-night/record-to-relationships.jpg), [Daylight poster](../../apps/ava-video-producer/showcase/assets/atlas/avandar-daylight/record-to-relationships.jpg).

The demo-production guidance compares the same preset, content and frame at a compact width and delivery size, so a styling change can be judged independently of timing or composition [2].

> *At frame 132 of Night's Metric Counter, the total 12,480 uses citron and the supporting bars keep their blue progression.*

### 4.2 A new custom theme starts from the bundled theme's shared values

The theme store protects the bundled IDs. For a built-in theme<sup> G2</sup> with a valid draft<sup>G5</sup>, the preview resolves the edits against the distinct draft child<sup> G6</sup> ID `unsaved-draft`. That preview shows the effective styling of the custom child that **Save as new theme** would create. The child inherits Night’s swatches and shared styling and can declare its own item overrides<sup> G7</sup>. Night owns the item overrides it declares, and inheritance passes only the theme-wide values to the child [2].

## 5. The header and editor change the same active theme

The shared gallery provider gives **Atlas<sup>G1</sup> theme** in the header and **Theme** in the editor the same active theme ID and selection action [3]. The browser stores unsaved edits separately for each theme ID, so returning to a theme restores its own draft<sup>G5</sup>. At widths through 800px, the theme picker moves to the second header row. The full default theme name fits at widths such as 521px and 761px.

> *At 761px, the Atlas<sup>G1</sup> theme picker occupies the second header row and shows all five choices, while Showcase navigation stays in the first.*

> *Under Design tokens, the Theme picker shows Avandar Night from the header selection. Save as new theme creates a custom theme<sup> G4</sup> from the edited built-in.*

> *Choose Whole theme to change Accent across the theme. Choose This motion only to apply the edit to the open animation.*

> *Entering a new theme name enables Create theme. Cancel returns to the editor without saving the copy.*

### 5.1 Both pickers use one ordered list of built-ins, custom themes and the selected legacy theme

`makeAtlasThemeChoicesFromThemes` starts from the ordered bundled IDs and canonical labels. It appends the first custom row for each ID, then adds the active legacy built-in only if the initial list omitted it [3]. Given the active ID `classic` and two server rows for `warm`, both pickers list the five built-ins, one Warm row and a final **Classic (legacy)**. Selecting Paper sets `folio`, and Classic disappears from both menus.

### 5.2 The address and the visible choice can differ while a custom theme loads

On page load, an available URL theme wins. Otherwise, the Atlas<sup>G1</sup> uses a remembered custom theme<sup> G4</sup> or one of its five built-ins when available, then Daylight. An explicit legacy ID can open a legacy theme. A remembered legacy ID alone does not win on a bare URL.

```mermaid
stateDiagram-v2
    state "Show available URL theme or remembered theme, then Daylight" as Initial
    state "Show requested custom theme" as Discovered
    state "Keep the deliberate page selection" as Picked
    [*] --> Initial: Open the page
    Initial --> Discovered: Requested custom theme becomes available
    Initial --> Picked: Producer chooses a theme
    Discovered --> Picked: Producer chooses a theme
    Picked --> Picked: Browser Back reapplies the theme to the address
```
> *Discovery<sup>G12</sup> can change the theme before the producer picks one. A deliberate choice takes precedence over a pending custom URL.*

On `/motion.html?theme=warm`, if discovery<sup>G12</sup> has yet to supply Warm and Paper is remembered, the picker initially shows Paper. Links still carry `theme=warm`. When discovery supplies Warm, the open page adopts it. Reselecting Paper counts as a deliberate choice even though Paper was already visible, so the page keeps Paper when Warm arrives. On selection, `useActiveThemeId` pins Paper for that page, remembers `folio` in browser storage, and writes `theme=folio` into the current history entry [4].

### 5.3 Navigation preserves the theme value the producer can share

`atlasThemeHref` passes only the address's explicit value to the destination. **Motions**, **Compositions**, **Sample films**, **Helpers**, the Atlas<sup>G1</sup> home link and the source-film link carry that value with their individual selectors. Opening or leaving a detail preserves it while changing the motion hash, the film selector or the helper selector. A bare address leaves links bare even if local memory supplied the active theme. On browser Back from a motion preview, the selection hook reapplies the most recent deliberate choice. If the host refuses a history write, the active picker and browser memory can still update while links continue reading the earlier address [4].

> *Motions, Compositions, Sample films and Helpers keep their destination selectors and copy an explicit theme from the current address.*

> *Shared-object handoff links to Ask before moving data. With Night selected explicitly, the link carries `film=qetl-motion` and `theme=avandar-night`.*

## 6. Old film snapshots preserve embedded documents under the five promoted IDs

A producer can replay a film carrying an authored `folio` document from before Paper became bundled. The theme store uses canonical documents for built-in IDs, but replay needs the original document's styling. The stored snapshot<sup>G9</sup> format still contains the theme ID, dependency documents and patches [5].

**File: `apps/ava-video-producer/src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.ts`**

```typescript {11,12}
function _toSource({
  snapshot,
  overrideIds,
}: Readonly<{
  snapshot: VideoThemeSnapshot | undefined;
  overrideIds: readonly string[];
}>): VideoThemeSource {
  ...
  const acceptedDocuments = value.documents.filter((document) => {
    return (
      !BUILT_IN_VIDEO_THEMES.has(document.id) ||
      PROMOTED_ATLAS_IDS.has(document.id)
    );
  });
  ...
}
```

The replay source starts with the canonical library and adds the accepted embedded documents afterwards. Custom documents and the five promoted IDs can therefore supply their authored values. Embedded documents under older protected IDs such as `classic` still use the canonical entry. The replay library records the accepted documents from the old snapshot<sup>G9</sup> that use a promoted ID and differ from the bundled document object. A new snapshot retains those historical documents in its theme’s dependency chain, while an ordinary selection of bundled Paper omits the canonical document.

```mermaid
flowchart TD
    input["Theme document embedded in an old film"]
    rule{"Does the document use a protected built-in ID?"}
    promoted{"Is it one of the five promoted Atlas IDs?"}
    authored["Use the embedded document"]
    canonical["Use the canonical built-in document"]
    input --> rule
    rule -->|Custom ID| authored
    rule -->|Built-in ID| promoted
    promoted -->|Promoted Atlas ID| authored
    promoted -->|Other protected ID| canonical
```
> *An embedded document under a promoted Atlas<sup>G1</sup> ID can take precedence during film replay. Ordinary theme store lookups still protect that ID.*

```mermaid
stateDiagram-v2
    state "Snapshot with author's old Paper document" as Historical
    state "Replay using the author's Paper ground" as Replayed
    state "Normal Paper snapshot with canonical bundled values" as Canonical
    Historical --> Replayed: Restore the embedded folio document
    Replayed --> Historical: Save another snapshot of the restored source
    Canonical --> Canonical: Resolve and save without an embedded canonical document
```
> *Taking another snapshot<sup>G9</sup> of the restored source preserves the historical document. An ordinary selection of bundled Paper omits the canonical copy.*

The replay regression uses an authored `folio` and an authored child that extends it. In Shared-object handoff, replaying the authored theme resolves its item-specific `#111111`. The child inherits the theme-wide `#201510`, because the item-specific override belongs to the parent. The round trip retains the same documents and resolves the same values after JSON transport [5]. An absent snapshot<sup>G9</sup> still resolves Classic, and direct catalog scene<sup>G8</sup> loads without theme options still start in Classic [6].

## 7. Downloads use the live preview's theme and wait for it to be ready

Stock motions and catalog films use the gallery selection and valid drafts<sup>G5</sup> through different preview paths. A catalog card's still comes from a theme-specific image file. Opening it starts a live player with its own theme input.

### 7.1 Stock preview and download resolve the same item with the same live edits

A stock preview resolves the active theme and valid draft<sup>G5</sup> for the stock preset<sup> G10</sup>, using the matching scoped overrides<sup> G7</sup> of the effective theme. An edited built-in resolves as the temporary child described in §4.2. `usePreviewDownload` sends the `stock-<preset-id>` film ID, `schemaVersion: 1`, the current validated input, the selected theme ID and any theme patch<sup> G14</sup> to the stock film loader. The download is available when the draft is valid and the preview’s text fit<sup> G11</sup> and fonts are ready [7]. The unedited Night Metric Counter view in §4.1 shows why the stock item ID matters. The number's citron uses the override for that item.

### 7.2 The chosen card still is independent of the live film

The composition and sample-film cards request `assets/atlas/<theme-id>/<catalog-id>.jpg`. Each of the five new themes supplies 35 card stills. The [poster regression](../../apps/ava-video-producer/tests/e2e/pipeline/catalog-posters-stay-current.test.ts) checks the five new sets and the existing Classic and Avandar sets. When the selected image is missing, the label **Preview in classic theme** describes only the fallback image. If Classic misses too, the card displays **NO POSTER YET**. The live player opened from that card still receives the selected theme. [Night card still](../../apps/ava-video-producer/showcase/assets/atlas/avandar-night/brand-lockup.jpg), [Classic card still](../../apps/ava-video-producer/showcase/assets/atlas/classic/brand-lockup.jpg).

> *Brand lockup and call to action requests the Night card image when Night is active.*

> *When the Night JPEG is unavailable, the Brand lockup card shows the Classic still and labels it Preview in classic theme. Opening the scene<sup>G8</sup> still uses Night.*

> *When both the Night and Classic JPEG requests fail, the card displays NO POSTER YET.*

### 7.3 A film export requires the active preview revision and supported player options

A scene<sup>G8</sup> and a continuity composition<sup> G3</sup> both use the selected theme and inherit the same theme-readiness protocol. Scene shots can supply their own colours and keep their authored timing. Continuity compositions also expose appearance settings for camera motion, motion blur and annotations [8].

> *Shared-object handoff offers Camera motion, Motion blur and Annotations next to its Captions checkbox and Download MP4.*

#### Step 1. `useCompositionDraftTheme` produces preview theme data and export theme options

`ThemeDrafts.toSnapshot` produces the theme data sent to the preview. `ThemeDrafts.toExportTheme` produces the theme ID and patch sent to the server. Both use the selected item, theme library<sup> G13</sup> and valid draft<sup>G5</sup> [9].

In the Brand lockup and call to action example, `brand-lockup` uses Avandar Daylight with an unsaved ground of `#123456`. The preview snapshot<sup>G9</sup> names `unsaved-draft` and carries the ground change in `patches`. The download options carry the saved ID `avandar-daylight` as `theme.id` and the same ground value under `theme.patch.other.video.atomic.swatch.ground`. Sending the saved ID alone would drop the draft<sup>G5</sup> ground.

#### Step 2. `useCompositionTheme` sends the snapshot and checks the reply

In the film iframe, `useFilmControl` accepts the theme message for continuity entries and registered catalog scenes<sup>G8</sup>. The gallery checks that the player's reply has the current request key and expected resolved theme hash, and that the current text fits<sup> G11</sup> and required fonts are ready. A reply with the correct hash and an earlier request key cannot enable the button. A revision can change even when the hash is the same, such as when a retry resends the theme [9].

| Gallery request | Player reply |
| --- | --- |
| `useCompositionTheme` sends the item ID, snapshot<sup>G9</sup> and current request key. The key includes the revision, expected theme hash and retry attempt. A continuity appearance change advances the revision. | The player reports the request key and resolved hash, with text fit<sup> G11</sup> and font readiness or a refusal for that request. |

In a browser run with the same ground draft<sup>G5</sup>, the gallery sent `brand-lockup:r1:06408c5034192e01b7ce28a7802d:0`. The player’s `film-theme` reply echoed that key and hash `06408c5034192e01b7ce28a7802d`, with `fitOk: true` and `fontsReady: true`.

#### Step 3. `DownloadButton` checks readiness and `ShowcaseFilms.load` uses the export settings

`DownloadButton` requires a ready theme reply and export options acknowledged by the active item. A scene<sup>G8</sup> request carries the acknowledged captions flag and the theme. The scene panel offers playback controls, and the captions flag is supplied by the player. A continuity composition<sup> G3</sup> also needs an acknowledgement matching its current appearance settings, including camera motion, motion blur and annotations. In the browser example, `film-options` acknowledged `captions: true`, and the intercepted export request included that setting, `theme.id` and the ground patch. `ShowcaseFilms.load` resolves the ID and applies the patch for the item before delivery [6] [9].

```mermaid
stateDiagram-v2
    direction TB
    state "Waiting for player reply" as Pending
    state "Current theme ready" as Ready
    state "Preview theme refused" as Refused
    [*] --> Pending: Open preview
    Pending --> Ready: Reply passes
    Pending --> Refused: Issue reported
    Ready --> Pending: Valid edit
    Ready --> Refused: Invalid draft
    Refused --> Pending: Fresh request
```
> *A new preview revision requires its own reply. Download also requires the current player options.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Reply passes** | The current request key and expected theme hash match, text fits<sup> G11</sup> and the required fonts are ready. |
> | **Issue reported** | The current player refuses the theme or the active draft<sup>G5</sup> has issues. |
> | **Valid edit** | The edit changes the current preview revision. |
> | **Invalid draft<sup>G5</sup>** | The active draft<sup>G5</sup> becomes invalid. |
> | **Fresh request** | Send a new valid theme request, or restore required fonts and reopen the preview to remount the player. |

```mermaid
stateDiagram-v2
    direction TB
    state "Waiting for player reply" as Pending
    state "Player reply timed out" as TimedOut
    state "Current theme ready" as Ready
    state "Preview theme refused" as Refused
    Pending --> TimedOut: No reply in time
    TimedOut --> Ready: Late reply passes
    TimedOut --> Refused: Late refusal
    TimedOut --> Pending: Try again
```
> *The timeout leaves the current request active, so the player can still answer it. Try again starts a fresh request.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Late reply passes** | The late reply still has the current request key, the expected theme hash and passing text fit<sup> G11</sup> and font checks. |
> | **Late refusal** | The late reply reports a refusal for the current request. |
> | **Try again** | The retry sends the theme with a new request key. |

> *Brand lockup and call to action explains that authored colours take precedence and enables Download MP4 when the current preview is ready.*

> *When required local fonts fail, Download MP4 stays disabled and the notice says to check the Showcase terminal, then close and reopen the preview. Restoring font requests and reopening lets the player acknowledge a fresh request.*

> *When the player does not reply in time, the preview reports the timeout and offers Try again. That action sends a fresh theme request.*

#### Current theme values reach both the preview and delivery

The Node loader test for this ground edit calls `FilmThemeMessages.makeAcknowledgementFromTheme` directly with request key `edited`. It resolves both the returned snapshot<sup>G9</sup> and the loaded delivery film to `#123456`, verifies that the reply hash equals the delivery theme hash, and checks `themeDraft: true`. Across 13 scenes<sup>G8</sup> and five bundled themes<sup> G2</sup>, the loader tests compare the acknowledged and delivery hashes and verify the original frame count and authored shot plan [6].

#### Download waits for the current preview and its render options

After an edit, Step 2 requires a reply for the current item and request key, the expected theme hash, and both `fitOk: true` and `fontsReady: true`. Step 3 also waits for the active player's captions acknowledgement for a scene<sup>G8</sup>, or for appearance options that match the current continuity settings. A matching hash from an earlier request cannot pass Step 2. A valid theme reply alone leaves Download MP4 disabled while Step 3 is still waiting for options [9].

The checked-in scene<sup>G8</sup> browser tests hold back the current reply, confirm that a stale reply with the expected hash leaves Download MP4 disabled, then release the current reply and intercept the export request for the saved theme. The browser and loader checks stop before MP4 encoding and pixel comparison [6] [9].

## 8. Interface changes

The header lets a producer set the look before opening a preview. The editor reflects the same choice and allows a bundled theme<sup> G2</sup> to be saved as a custom theme<sup> G4</sup>. Section links carry the explicit ID, themed cards show their requested still or labelled Classic fallback, and scene<sup>G8</sup> previews explain why a download is waiting or refused.

## 9. Decisions

- **The Atlas<sup>G1</sup> starts in Avandar Daylight and keeps the five themes' saved IDs.** Making all five looks custom store documents would make the initial choices depend on server discovery<sup>G12</sup> and put their definitions in editable files. Bundling the approved documents gives the browser and Showcase the same canonical definitions immediately and lets the store protect those IDs while producers save editable copies under new IDs. Changing the saved IDs along with their labels would break existing links. A revised default would need new visual approval and checks for existing URLs and old film defaults [1] [2] [5].
- **Night applies citron only to the chosen animations.** A shared citron accent would recolour the remaining stock items, including the already-approved blue Data Pipeline. A broader treatment calls for approval of its rendered states and local contrast at delivery size [2].
- **Shared links inherit only the address's deliberate theme value.** Inserting the remembered value into every link would turn a personal choice into an explicit instruction for the recipient. Changing that behavior would require new link semantics and coverage for bare addresses and delayed discovery<sup>G12</sup> [4].
- **The theme store protects built-in IDs while replay preserves historical embedded themes.** Using ordinary file lookup rules for replay would replace the authored theme. A different policy would need to show the same results for historical snapshots<sup>G9</sup>, including a custom theme<sup> G4</sup> whose parent was promoted [5].
- **Scene<sup>G8</sup> downloads wait for the same current theme checks as continuity previews.** Falling back to a scene's preexisting theme would allow the selected preview and download to diverge. Additional scene controls would need explicit request fields and matching acknowledgements [6] [9].

## 10. Deliberately not handled

- If theme discovery<sup> G12</sup> finishes after a save using a list that omits the new theme, it replaces the in-page theme collection and removes the newly saved custom theme<sup> G4</sup> document from that collection. The page keeps the selected ID, and the gallery can throw an `Unknown theme` error when it looks up that ID [10].
- Racing pair's light shot and shots 4–6 of Shot vocabulary retain authored light backgrounds. Night, Charcoal and Copper accents can be hard to distinguish there. The earlier visual checks measured respective contrast ratios of 1.96:1, 1.26:1 and 1.48:1 against those fills. Theme fit<sup> G11</sup> and font readiness do not measure those local color combinations.
- The gallery fit count includes 647 synthetic stress examples. Prior checks found 646 fit under Daylight, Night, Paper and Copper, and 645 under Charcoal. The default stock content passed, and the open preview checks its own content for download.
- When a history write is refused, links still use the existing URL. The in-page choice and browser memory remain available.
- An invalid active draft<sup>G5</sup> can block a scene<sup>G8</sup> download even when the invalid override belongs to another item. The scene notice directs the producer to choose another theme or open **Design tokens** in a continuity composition<sup> G3</sup> to fix the draft.
- Focused runs on the reviewed tree passed 156 Node checks, 29 navigation browser cases and six selected scene<sup>G8</sup> browser cases. The Producer build and type check and the workspace type check completed. The lint run reached React Doctor, which reported two JSON transport warnings in snapshot<sup>G9</sup> tests and an incomplete maintainability scan.
- The earlier full Producer run reported 25,500 passes and four failures, including two parent failures. Running the two failing Showcase invocations on a free port reached the expected license guard. The older W16 JetBrains Mono fit case failed at the `data-catalog-fit-report` locator and was outside the focused reruns.

## 11. Open questions

There are no open questions for the reviewer.

## 12. Sources

[1] [Built-in theme registry](../../apps/ava-video-producer/src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments.ts) and [original visual direction](../archive/2026-12-30-motion-atlas-art-direction.md#acceptance).

[2] [Current theme and poster guidance](../../apps/ava-video-producer/docs/video-theme.md#citron-in-avandar-night), [approved Night theme values](../../apps/ava-video-producer/themes/avandar-night.theme.json), [Night treatment regressions](../../apps/ava-video-producer/src/__tests__/atlasPresetThemes.integration.test.ts), [built-in draft targeting](../../apps/ava-video-producer/src/videoTheme/makeDraftThemeTargetFromLibrary/makeDraftThemeTargetFromLibrary.ts), [theme editing and inheritance](../../apps/ava-video-producer/docs/video-theme.md#making-a-theme-in-the-atlas), and [visual direction for explainers and demos](../../apps/ava-video-producer/.claude/skills/product-demo/references/visual-direction.md).

[3] [Shared gallery theme provider](../../apps/ava-video-producer/src/gallery/GalleryVideoTheme/GalleryVideoTheme.tsx), [choice construction](../../apps/ava-video-producer/src/videoThemeEditor/makeAtlasThemeChoicesFromThemes/makeAtlasThemeChoicesFromThemes.ts), [per-theme draft storage](../../apps/ava-video-producer/src/videoThemeEditor/useVideoThemeDraft/useStoredDraft.ts), and [header layout](../../apps/ava-video-producer/showcase/motion.css).

[4] [Active theme hook](../../apps/ava-video-producer/src/videoThemeEditor/useVideoThemeDraft/useActiveThemeId.ts), [explicit theme links](../../apps/ava-video-producer/src/gallery/atlasThemeHref.ts), [vocabulary study source-film links](../../apps/ava-video-producer/src/continuity/gallery/CompositionViewer/VocabularyGuide/VocabularyGuide.tsx), and [theme navigation coverage](../../apps/ava-video-producer/tests/e2e/registerMotionThemeNavigationTests.ts).

[5] [Snapshot replay](../../apps/ava-video-producer/src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.ts), [snapshot transport regressions](../../apps/ava-video-producer/src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.test.ts), and [theme store protection](../../apps/ava-video-producer/scripts/showcase/createThemeStore/createThemeStore.ts).

[6] [Scene loader parity and actual unsaved ground](../../apps/ava-video-producer/scripts/showcase/ShowcaseFilms/__tests__/catalogSceneThemes.integration.test.ts) and [Showcase film loader](../../apps/ava-video-producer/scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts).

[7] [Stock preview fit state](../../apps/ava-video-producer/src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts) and [stock download construction](../../apps/ava-video-producer/src/gallery/MotionGallery/PreviewDialog/usePreviewDownload.ts).

[8] [Continuity compositions and authored scene constraints](../../apps/ava-video-producer/docs/continuity-compositions.md).

[9] [Composition settings](../../apps/ava-video-producer/src/continuity/gallery/CompositionViewer/CompositionSettings/CompositionSettings.tsx), [request timeout and retry](../../apps/ava-video-producer/src/continuity/gallery/CompositionViewer/useCompositionTheme/useCompositionTheme.ts), [player reply handling](../../apps/ava-video-producer/src/continuity/gallery/CompositionViewer/useCompositionTheme/receiveCompositionPlayerReply.ts), [theme export state](../../apps/ava-video-producer/src/continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState.ts), [player theme messages](../../apps/ava-video-producer/src/showcase/FilmThemeMessages/FilmThemeMessages.ts), and [scene browser checks](../../apps/ava-video-producer/tests/e2e/composition-appearance.spec.ts).

[10] [Theme API list and document loads](../../apps/ava-video-producer/src/videoThemeEditor/ThemeApi/ThemeApi.ts), [in-page theme collection](../../apps/ava-video-producer/src/videoThemeEditor/useVideoThemeDraft/useThemeLibrary.ts), [new theme save and selection](../../apps/ava-video-producer/src/videoThemeEditor/useVideoThemeDraft/useThemeSaving/useThemeSaving.ts), and [theme resolver](../../apps/ava-video-producer/src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.ts).

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Use a disposable checkout and follow the Producer license setup in the [Producer README](../../apps/ava-video-producer/README.md#license-keys). Install dependencies from the repository root. The standalone Showcase runs without a database or Avandar sign-in.

   ```sh
   pnpm install --frozen-lockfile
   ```

   From `apps/ava-video-producer`, install the headless browser.

   ```sh
   pnpm exec playwright install chromium --only-shell
   ```

   With port 4183 free, start Showcase from the same directory. The Playwright commands below expect this port.

   ```sh
   pnpm showcase --port 4183
   ```

2. In a fresh browser profile, open `/motion.html` at the address printed by Showcase and open **Atlas<sup>G1</sup> theme**. Expect five choices in order, **Avandar Daylight (built-in)**, **Avandar Night (built-in)**, **Paper (built-in)**, **Charcoal (built-in)** and **Copper (built-in)**. Daylight is selected and the URL is bare. Use device emulation at 521px, 761px, and 800px. Expect a second row with the complete label and selected name. Block `GET /api/themes` and reload to confirm the same five built-ins still work, then unblock it.
3. Choose **Avandar Night (built-in)** in **Atlas<sup>G1</sup> theme**, click **Explore Metric landing**, and open **Design tokens**. **Theme** shows Night. Choose **Paper (built-in)** in the editor and click **Close preview**. **Atlas theme** shows Paper, and the address has `theme=folio`. Go through **Compositions**, **Sample films**, **Helpers**, and **Avandar Motion Atlas home**. Check their addresses and paste a copied section address into a fresh profile.
4. Open `/motion.html?theme=classic`, open **Atlas<sup>G1</sup> theme**, and check that **Classic (legacy)** is available as the selected legacy choice. Open **Explore Metric landing**, choose **Paper (built-in)** in **Design tokens**, and use browser Back. Expect no preview, `/motion.html?theme=folio`, and Paper in the header. Reopen either picker and check that Classic has disappeared.
5. Open `/motion.html?section=compositions&theme=avandar-night`. Inspect the Night card for **Brand lockup and call to action**. Block `/assets/atlas/avandar-night/brand-lockup.jpg`, reload, and check that the card reads **Preview in classic theme**. Click **Explore Brand lockup and call to action** and expect the live player still uses Night. Unblock the poster request.
6. Open `/motion.html?section=compositions&film=brand-lockup&theme=avandar-night`. Read the note about authored shot colours and watch the **Download MP4** action. Use the intercepted checks below to inspect download requests.
   - **Before this change,** the scene<sup>G8</sup> played and exported in Classic even with Night selected. The scene export skipped the theme readiness check.
   - **Now,** playback and export use Night with the authored shot colours taking precedence. **Download MP4** becomes enabled after the player acknowledges the current theme and options.

   Compare with `/motion.html?section=compositions&film=shared-object-handoff&theme=avandar-night`, which also offers **Design tokens** and appearance controls.
7. Block `/fonts/` requests in a fresh browser context and reopen the Brand lockup address. **Download MP4** is disabled and the message directs the producer to check the Showcase terminal and close and reopen the preview. Unblock the requests, close with Escape, and click **Explore Brand lockup and call to action**. Verify that **Download MP4** becomes enabled.
8. In this disposable checkout, select a built-in theme<sup> G2</sup> before opening **Explore Metric landing**. Click **Design tokens**, keep **Whole theme** selected, and change **Accent** under **Look and feel**. Click **Save as new theme**, enter the name below in **New theme name**, then click **Create theme**. The custom entry follows the five bundled themes. Reload the explicit address, then return to a bare `/motion.html` in the same profile and confirm both pick the saved theme.

   > Atlas<sup>G1</sup> Review Warm

9. Open `/motion.html?theme=avandar-night#metric-counter` and move the frame slider until it shows **FRAME 132**. The number is citron and its bars are blue. Compare with `/motion.html?theme=avandar-night#data-pipeline`, whose approved treatment keeps blue. Inspect the Night card for **Record to relationships** at `/motion.html?section=compositions&theme=avandar-night`. Compare its poster with the Daylight card.
10. With Showcase on port 4183, run the navigation and appearance specs separately from `apps/ava-video-producer`. The first exercises shared choices, layout, Back and delayed discovery<sup>G12</sup>. The second checks font recovery, stale replies and the exact scene<sup>G8</sup> export options while intercepting the request before an encode.

    ```sh
    pnpm exec playwright test --config playwright.motion.config.ts motion-navigation.spec.ts
    ```

    ```sh
    pnpm exec playwright test --config playwright.motion.config.ts composition-appearance.spec.ts
    ```

11. Run the focused tests for choice construction, protected themes, historical snapshot<sup>G9</sup> replay, actual unsaved scene<sup>G8</sup> ground and all seven poster sets from the Producer directory.

    ```sh
    node --import tsx --import ./scripts/yaml/registerYaml.ts --test --test-concurrency=3 \
      src/__tests__/atlasPresetThemes.integration.test.ts \
      src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.test.ts \
      src/videoThemeEditor/makeAtlasThemeChoicesFromThemes/makeAtlasThemeChoicesFromThemes.test.ts \
      scripts/showcase/createThemeStore/createThemeStore.test.ts \
      scripts/showcase/ShowcaseFilms/__tests__/catalogSceneThemes.integration.test.ts \
      tests/e2e/pipeline/catalog-posters-stay-current.test.ts
    ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Atlas | The gallery where a producer browses stock animations<sup> G10</sup>, compositions and sample films, previews them and downloads videos. |
| **G2** Built-in theme (bundled theme, bundled themes) | A theme shipped with the application, available before custom themes<sup> G4</sup> are discovered. Its ID is protected in the theme store. |
| **G3** Continuity composition (continuity compositions) | A catalog film assembled from a continuity plan, with controls for appearance choices such as camera motion, motion blur and annotations. |
| **G4** Custom theme (custom themes) | A theme saved by a producer, rather than one shipped with the application. It can extend a built-in theme<sup> G2</sup>. |
| **G5** Draft | Unsaved theme edits retained in the browser and applied to the preview and eligible downloads. |
| **G6** Draft child (unsaved-draft) | The temporary theme the Atlas<sup>G1</sup> uses to preview what saving edits to a built-in theme<sup> G2</sup> would produce. It starts with the built-in’s shared settings. |
| **G7** Item override (item overrides, scoped overrides) | Theme values assigned to one Atlas<sup>G1</sup> animation or composition rather than the whole theme. An override belongs to the theme that declares it and is not inherited by a child theme. |
| **G8** Scene (scenes) | A catalog study built from storyboard scenes or shot transitions. It uses the selected theme beneath colours authored in its plan or shots. |
| **G9** Snapshot (snapshots) | Saved theme inputs, including a theme ID, dependency documents and patches, used to reproduce a film's appearance. |
| **G10** Stock animation (stock animations, stock preset) | A reusable individual animation in the Atlas<sup>G1</sup>, such as Metric Counter, with its own content and theme settings. |
| **G11** Text fit (fit check, theme fit) | The check that text in the current preview fits in its allowed space. A failed check can prevent downloading that item. |
| **G12** Theme discovery (discovery) | Loading custom themes<sup> G4</sup> so they become available to the Atlas<sup>G1</sup> picker after the bundled choices are already present. |
| **G13** Theme library | The collection used by the application to find theme documents and resolve their styling values. |
| **G14** Theme patch | The unsaved theme values sent alongside a saved theme ID so a download can reproduce the preview. |

</small>
