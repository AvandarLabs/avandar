# Font System M3: Load Every Curated Font, Delete the Per-Film Closure and Signature (Design)

- **Roadmap:** `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, milestone M3.
- **Sources:** Linear `AVA-782`; review finding 1 of component 1 (font pipeline) and finding F1 of component 2 (editor, gallery, showcase), both from the 2026-12-07 review of PR 338.
- **Branch:** `feat/fs-m3-load-all-fonts`, cut from `1284906ff` on `feat/video-producer-font-system` (the integrated head after M1 and M10).
- **Kickoff decisions applied:** C2 (delivery metadata records one font-set digest, not a per-film font list). The two M3 defaults of the second table are kept: loading every curated font stays the rule as families are added, to be revisited past about 1 MB (today 15 files, 211,636 bytes), and a missing or corrupt font file stops every film with a named error. D10 applies to docs: M3 owns the closure, signature and identity passages, M2 edits the rest of the same files in parallel.

Paths are relative to `apps/ava-video-producer` unless they start with `docs/roadmaps`, `docs/superpowers` or name the repository root.

## Intent

Every Remotion entry and every browser preview registers all curated font instances, each verified against its manifest digest, once per document and before the first frame. Nothing computes which fonts a film needs. The per-film font closure (`src/showcase/fontDependencies`) and the film font signature it hashes disappear from source, scripts, tests and docs, together with everything that only existed to carry or cache them. A scene or preset can then no longer paint a curated face that was never loaded, and `video render`, preview and the gallery stop rendering stock graphics just to learn which fonts to load.

## Live state at the start revision

Read at `1284906ff`. No test or build was run while writing this spec.

| Fact | Where |
| --- | --- |
| The closure is 8 files, 1,476 lines: 1,007 production, 469 test. Fixed compositions and helpers read hand-kept role lists (`FIXED_ROLES_BY_KIND`, `_getDerivedAppBodyVariants`), storyboard stage shots read `getStaticStageRolesFromShot`, and stock requests render the graphic at sampled frames through `getStockFitFromParsedRequest` to collect the roles it paints. | `src/showcase/fontDependencies/` |
| `filmFontSignature` occurs 158 times in 48 files: 94 in non-test source, the rest in 13 test files, `tests/e2e/design-tokens/DesignTokenDownloads.ts` and one sentence of `docs/video-theme.md`. | `rg -c filmFontSignature` over `src scripts tests docs` |
| The font set is 15 WOFF2 files, 211,636 bytes: 14 curated instances (four weights each of Figtree Studio, Inter and JetBrains Mono, plus the two symbol fallback faces) listed by the runtime manifest, and the bundled legacy `figtree-latin.woff2` pinned in `BUNDLED_FONT_ASSET_SHA256`. | `public/fonts/`, `src/textMetrics/data/manifest.json`, `src/videoTheme/videoFontRegistry/CuratedFontInstances.ts`, `src/videoTheme/VideoThemeHashes/typographyAssetHelpers.ts` |
| `ensureFontAssets` fetches, digest-checks and registers faces once per document and instance (`fontCacheHelpers` keys a `WeakMap` by document). `FontReadinessGate` and `useDocumentFontReadiness` take `assets` and a `requestKey` and hold Remotion capture with `delayRender`. | `src/textMetrics/loading/` |
| Host policies: `loadBundledLegacyFonts` is false only on the product entry (`src/avandar-entry.tsx`), which keeps legacy Figtree unloaded for Classic parity. `waitForProductFonts` is true on the product entry, the showcase render entry and the live player. | `src/stock-entry.tsx`, `src/avandar-entry.tsx`, `src/index.ts`, `src/showcase/render-entry.tsx`, `src/showcase/LivePlayer.tsx`, `src/gallery/GalleryVideoTheme/GalleryVideoTheme.tsx` |
| Graphic text cannot name legacy `figtree`: graphic roles accept `arial`, `courier` and the curated families only. Classic graphic roles all use `arial` or `courier`. | `docs/video-theme.md` (Text roles), `themes/classic.theme.json` |
| `StockFontReadinessGate` has no importer. | `src/gallery/MotionGallery/StockFontReadinessGate.tsx` |
| Nothing in production reads `FilmTextFitReport.filmFontSignature` or `FilmTextFitReport.revision`. `getCachedStockFontSignature` caches a value for that field only. | Component 2 F1, confirmed by `rg` at the start revision |
| The only production caller of `useCompositionTheme` passes no `expectedFilmFontSignature`, and no production caller sets `expectedTypographySignature`, so both comparisons always short-circuit. Only tests supply them. | `CompositionSettings.tsx`, `ThemeExportState.ts`, `receiveCompositionPlayerReply.ts`, `VideoThemeSnapshots.ts` |
| The composition viewer's `requestKey` carries a revision that advances whenever the JSON of the posted snapshot changes, including a change to a saved per-preset override that leaves the root theme hash unchanged. The player echoes it, and export readiness requires it. | `useCompositionTheme.ts` (`useThemeRequest`), `advanceCompositionRequestRevision.ts`, `ThemeExportState.ts` |
| The stock preview's `requestKey` is `presetId:themeHash:filmFontSignature:request`. The theme hash is resolved at the outer scope `stock-<presetId>`, so a saved override keyed by the preset id does not reach it. Today only the signature makes the key change when such an override changes a font, and the key also indexes `STOCK_FIT_REPORT_CACHE` and the last valid frame. | `useStockPreviewFitState.ts`, `getStockPreviewFitIdentityFromSnapshot.ts` |
| The plan fingerprint hashes only the closure's font files and skips a missing one when the plan has no theme. Staging copies only closure files. The stock fingerprint already hashes all of `public/fonts`. | `scripts/lib/planHelpers/fingerprintFontAssetHelpers.ts`, `scripts/lib/stageSelectedPublicAssets.ts`, `scripts/stock/StockFingerprintModule/StockFingerprintModule.ts` |
| `delivery.json` records `filmFontSignature` and `fontInstanceDigests`. The design-token e2e flow reads `data-acknowledged-font-signature` and compares it with the delivery record. | `scripts/showcase/getDeliveryThemeFromFilm/`, `tests/e2e/design-tokens/runFontDraftFlow.ts`, `DesignTokenDownloads.ts` |
| `playwright.motion.config.ts` lists `design-tokens.spec.ts` in `testMatch`, but the design-token specs are now `design-tokens.fit.spec.ts` and `design-tokens.editing.spec.ts`. | `playwright.motion.config.ts`, `tests/e2e/design-tokens/` |

## Design

### 1. One font set, one list

A new module `src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet.ts` is the only description of which font files the producer ships, loads, stages and hashes:

- `VideoFontSet.assets`: a frozen, sorted `FontAssetDependency[]` with one entry per curated manifest instance (`makeAssetFromCuratedInstance` over `CuratedFontInstances.all`) and one per bundled legacy face (`makeAssetFromBundledFont` over `VideoFonts.listBundledVideoFonts()`). Fifteen entries today.
- `VideoFontSet.getHostAssets({ loadBundledLegacyFonts })`: the entries a host loads. All of them, or the curated ones only when the host policy keeps legacy Figtree unloaded.

It is browser safe and synchronous: every digest it carries is already compiled into the bundle from the manifest and the pinned bundled digest. Adding a family to the manifest adds it to every host with no other change, which is the "loading all stays the rule" default.

### 2. Loading on every host

Loading stays at the existing gate call sites, which still decide whether to wait for product fonts, but none of them computes an asset list or a request key any more. Each gate reads its host's constant list from `FontHostContext`. The per-document cache in `ensureFontAssets` makes every gate after the first in a document a synchronous cache hit, so each document fetches, verifies and registers each face once.

| Host | Document | Policy | Call sites after M3 |
| --- | --- | --- | --- |
| Stock entry (`src/stock-entry.tsx`): `motion` CLI previews and renders | Remotion | bundled on | `StockClip`: `<FontReadinessGate>` with no asset props |
| Product entry (`src/avandar-entry.tsx`) | Remotion | bundled off, product fonts on | `ThemedStoryFilm` (with `needsProductFonts`) |
| Main entry (`src/index.ts`): story films and fixed compositions | Remotion | bundled on | `ThemedStoryFilm`, `TitleStudyClip`, `MotionLabClip`, `DemoClip` |
| Showcase render entry (`src/showcase/render-entry.tsx`): exports, posters, theme parity | Remotion | bundled on, product fonts on | `FilmComposition` |
| Live player (`src/showcase/LivePlayer.tsx`) | browser iframe | bundled on, product fonts on | `useGatedFilmReadiness`, `HelperPlayer` |
| Gallery page (`GalleryVideoTheme`) | browser | bundled on | `HelperCardThumbnail`, `useStockPreviewFitState` (motion cards and the preview dialog) |

Host policies do not change. On every host except the product entry, legacy Figtree is now registered whatever the film's theme, where today it is registered only when a role names `figtree`. That cannot change Classic graphic text, which cannot name `figtree`. For stage text it matches `develop`, where `src/fonts.ts` registered Figtree as a module side effect in every document that bundled a composition. The parity run (Verification) checks it.

Fonts now load whether or not the fit report passes. Today a failing report loads nothing. The acknowledgement still reports the fit failure first, so the gallery sees no difference, and the faces are already there when the draft is fixed.

`StockFontReadinessGate` is deleted. `hasProductShotsInStoryboard` survives the closure's deletion and moves to `src/storyboard/hasProductShotsInStoryboard/hasProductShotsInStoryboard.ts`.

### 3. What remains of font readiness

With a constant list, a host has at most two loads per document: with and without the product-font wait. What exists only to follow a changing asset selection goes.

| Piece | After M3 |
| --- | --- |
| `FontReadinessGate` | Stays. Props: `needsProductFonts?` and `children`. Same browser loading, error and Remotion behaviour. |
| `useDocumentFontReadiness` | Stays, taking only `{ needsProductFonts? }`. Its key becomes `p|v` plus `b|c` (product wait, bundled policy) instead of a caller key. A synchronous cache hit still starts in `ready`. |
| `createFontLoadSequence.ts` and the `FontLoadSequence` type | Deleted. The load effect drops a superseded settlement with an effect-local `isActive` flag cleared in its cleanup, which covers the one remaining switch (`needsProductFonts` toggling). |
| `useLatestFontLoadInputs` | Deleted. It exists because asset arrays changed identity on every render. |
| `getEffectiveHostFontAssets` | Replaced by `VideoFontSet.getHostAssets`. |
| `isHostFontReadinessCached`, `loadHostFontDependencies` (renamed `loadHostFonts`), Remotion handle helpers, `reportHostFontLoadError`, `getCurrentFontReadinessState` | Stay. |
| `ensureFontAssets`, `fontCacheHelpers`, `waitForProductFontReadiness`, `FontHostContext`, `FontHostProvider`, `makeRemotionFontHostConfig` | Unchanged. The browser digest check stays (AVA-783 was dropped). |

Expected size: `useDocumentFontReadiness.ts` from 294 to about 180 lines, `fontReadinessHookHelpers.ts` from 171 to about 150.

### 4. Staging every font file

`stageSelectedPublicAssets` loses its `fontAssets` option and always stages `VideoFontSet.assets` from `fontRoot`, with the existing per-file digest check, the existing named errors (`Missing required font asset <fontId>/<instanceId> (<path>)`, `SHA-256 digest mismatch for required font asset ...`) and the reserved `fonts/` collision guard for media. Its five callers (`scripts/video/stageAssets.ts`, `scripts/showcase/renderFilm.ts`, `scripts/showcase/bundleShowcaseFilms.ts`, `scripts/motion/renderMotionRequests.ts`, `scripts/motion/previewMotionRequests.ts`) stop computing a closure. Tests that need a broken font point `fontRoot` at a temporary copy.

### 5. Plan fingerprint over every font file

`hashSelectedFontAssetsFromPlan` becomes `hashFontSetFromRoot({ root, assertNoSourceSymlinks })`. It hashes the actual bytes of every `VideoFontSet.assets` file under `root/public`, recording `{ path, sha256 }` beside the plan's media in `PlanFingerprint.assets`. A missing file throws the named error for every plan, including one with no theme: the `theme === undefined` tolerance goes. Changing any font file therefore invalidates every cached `video preview`, and fingerprints taken before M3 no longer match, so each storyboard needs one fresh preview after the upgrade.

`fingerprintThemedPlan` returns `PlanFingerprint & { themeHash }`, and the preview manifest no longer stores a signature.

### 6. One font-set digest in delivery metadata

`DeliveryThemeMetadata` becomes `{ themeId, themeHash, themeDraft?, fontSetDigest }`. `filmFontSignature` and `fontInstanceDigests` go. `fontSetDigest` is the lowercase hex SHA-256 of the canonical JSON (`VideoThemeHashes.makeCanonicalJsonFromValue`) of the sorted per-file digests of `VideoFontSet.assets` (`fontId`, `instanceId`, `assetSha256`, `metricsSha256`). It is computed in Node by a new pure `buildFontSetDigestFromAssets(assets)` in `scripts/showcase/buildFontSetDigestFromAssets/`, which `getDeliveryThemeFromFilm` calls with `VideoFontSet.assets`. It is the same for every film and changes when any shipped font or metric record changes. Staging verifies the same digests against the bytes it copies, so the value names the files the render actually used.

`delivery.json` (`renderFilm._writeDeliveryRecord`) gains `fontSetDigest` beside `themeHash` through that spread. The export job key in `scripts/showcase/server/handleApiRequest.ts` drops the signature: the source generation and the film already identify the job, and the font set changes only with source.

### 7. The preview acknowledgement without a signature

**Protocol.** `filmThemeMessageSchemas.ts` drops `filmFontSignature` from both acknowledgement shapes and `expectedTypographySignature` from `snapshotSchema`. `FilmThemeMessages` builders lose the signature argument. A strict ready acknowledgement is `requestKey`, `hash`, `fitOk: true`, `fontsReady: true` and no issues. `ThemeAcknowledgement`, `DraftRevisionIdentity`, `PlayerReplies` equality, `CompositionThemeState.acknowledgedIdentity`, `ThemeExportState` and `useGateAcknowledgement` lose the field. `useCompositionTheme` and `makeCompositionThemeStateFromReplies` lose `expectedFilmFontSignature`. `CompositionSettings` and `PreviewDialogContent` drop `data-acknowledged-font-signature` and keep `data-acknowledged-theme-hash` and `data-acknowledged-request-key`.

**How a nested override that changes a font is still detected.** The signature carried the one fact the root theme hash misses: a font change inside a nested scope, such as a saved override for a stock preset inside a film. After M3 the request key carries it, because each request key changes with the whole snapshot and every check reruns from that snapshot:

- **Composition viewer.** Already true. The trigger key behind the revision includes the snapshot JSON, so a changed nested override advances the revision. The gallery waits for an acknowledgement echoing the new `requestKey`. The player recomputes `getFilmTextFitReport` from the new snapshot, which applies the nested scope, so a nested font change that overflows is refused with `text-fit-failed` for that request. M3 extracts the trigger-key construction in `useThemeRequest` into a pure `buildCompositionTriggerKey` so a test can hold it to this.
- **Stock preview.** The signature is replaced by a digest of the whole fit snapshot. A pure `buildStockPreviewRequestKey({ presetId, themeHash, snapshot, request })` returns `presetId:themeHash:<VideoThemeHashes.fromContent(snapshot)>:<request JSON>`. It feeds `STOCK_FIT_REPORT_CACHE`, font readiness and the last valid frame as the old key did, so a saved per-preset override that changes a font misses the cache and reruns the fit check. Without this a saved override would reuse the fit report cached before the edit. The digest is a synchronous hash of a few kilobytes per card, far cheaper than the 19-frame render the closure ran per card.
- **Live player's last valid frame.** `useGatedFilmReadiness` keys it on `requestKey`, `themeHash`, frames and captions. Every gallery theme change carries a new `requestKey`.

**Helper player.** `HelperPlayer` drops `_buildHelperAcknowledgement` and `useHelperThemeAcknowledgement` and calls the shared `useGateAcknowledgement` with `fitOk: true`, a module-constant empty `fitIssues` and `shouldPostToParent: true`. It posts the same messages: the shared builder's ready and font-error messages are the ones the helper built by hand, minus the signature.

### 8. The preview-to-export flow keeps blocking stale exports

Nothing that blocks a stale export depended on the signature in production, because no caller supplied the expected value. Export stays disabled until the acknowledgement for the current `requestKey` arrives with the expected root `hash`, `fitOk: true` and `fontsReady: true`. A late success for a superseded request is kept only as `lastValidRevision`, and a draft with token issues refuses (`draft-issues`). Section 7 covers a nested-only change. The server export path also re-runs the all-frames fit check on the exported snapshot (`handleApiRequest` and `ShowcaseFilms.load`), so a stale export that slipped past the gallery is still refused.

### 9. The stock fit entry point

`getStockFitFromParsedRequest` stops collecting font roles: the `onSlot` callback, the `fontSlots` map and the `slots` member of its result go, and it returns `{ report }`. It also stops taking `revision` and stamping it on cache hits. The collector's `TextFitReport.revision` stays, defaulting to `"0"` in `getRenderedTextFitReport`, because the editor catalog reads catalog report revisions. The one-entry `LAST_RENDER` cache per theme source and coverage is kept as is, since cache policy is M6's work. `StockFitEvaluation` loses `fontSlots` and `normalizedRequest`. The conversion gate covers this change (Verification).

### 10. Fit report fields nothing reads

`FilmTextFitReport` loses `filmFontSignature` and `revision`. The `revision` option goes from `FilmTextFitOptions`, `StockRequestTextFitOptions`, `StoryboardTextFitOptions`, the evaluate helpers in `src/showcase/textFit/` (`evaluateStockRequestTextFit`, `continuityTextFitHelpers`, `getStoryboardTextFitReport` internals), and from their callers: `scripts/video/validate.ts`, `runVideoCommand.ts`, `preview/preview.ts`, `render/render.ts`, `render/runPictureRender.ts`, `scripts/showcase/renderFilm.ts`, `ShowcaseFilms.ts`, `handleApiRequest.ts`, `StockClip`, `ThemedStoryFilm`, `FilmComposition`, `useGatedFilmReadiness` and `useStockPreviewFitState`. HTTP error bodies still serialize the report. No client reads either field.

### 11. Expected-signature inputs

- **Film:** `expectedFilmFontSignature` goes from `useCompositionTheme`, `makeCompositionThemeStateFromReplies` and `ThemeExportState`.
- **Typography:** `expectedTypographySignature` goes from `VideoThemeSnapshot`, `VideoThemeSnapshots.fromLibrary`, `addPatches` and `toResolvedTheme` (with `_assertExpectedSignature`), `makeSnapshotFromThemeRequest`, `loadVideoThemeSnapshot`, `FilmThemeOption` in `showcase.types.ts`, the strict theme option in `ShowcaseFilmOptions.ts` and `snapshotSchema`. A request that still sends the field now fails schema validation, and no producer code sends it.
- **Kept:** `ResolvedVideoTheme.typographySignature`, which `makeResolvedVideoThemeFromLibrary` hashes into the theme hash, so the theme hash keeps its per-role typography bindings.

### 12. What happens when a font file is missing or corrupt

Every film stops with an error naming the instance:

| Where | Result |
| --- | --- |
| `pnpm test` | M1's manifest digest test fails and names the file. |
| Plan fingerprint (`video preview`, `video render`) | `Missing required font asset <fontId>/<instanceId> (<path>)` for every plan. A changed byte changes the fingerprint, and staging then refuses it. |
| Staging (video, showcase exports, posters, parity, motion CLI) | Missing or digest-mismatch error naming the instance, before bundling. |
| Remotion render | `FontReadinessError` (`fetch-failed`, `digest-mismatch`, `face-load-failed`) names `fontId/instanceId`; `cancelRender` stops the render. |
| Browser player and gallery | The gate shows the named message; the player posts `font-load-failed`, and export is refused. |

The cost the roadmap accepts: a corrupt file in a family no film uses now blocks every film.

### 13. Removal inventory

| Item | Kind | Notes |
| --- | --- | --- |
| `src/showcase/fontDependencies/` (all 8 files, 1,476 lines) | Directory | `hasProductShotsInStoryboard` moves first (Section 2) |
| `src/showcase/__tests__/filmFontDependencies.integration.test.ts` (275) | Test | Deleted |
| `src/showcase/__tests__/filmFontDependencies.fixtures.ts` (288) | Fixtures | The parts `filmTextFit.integration.test.ts` uses (`makeContinuityNestedFilm`, `makeThemePatch`) move into `src/showcase/textFit/__tests__/filmTextFit.fixtures.ts`; the rest is deleted |
| `src/showcase/textFit/getCachedStockFontSignature.ts` (41) and the second test of `catalogRevisionCache.integration.test.ts` | Cache | Font signature cache |
| `src/gallery/MotionGallery/StockFontReadinessGate.tsx` (34) | Component | Unused stock readiness gate |
| `src/textMetrics/loading/createFontLoadSequence.ts` (25), `FontLoadSequence` type | Loading | Section 3 |
| `FontDependencies` type; `makeFontDependenciesFromCollected` | Types, helper | `FontAssetDependency`, `FontRoleBinding`, `FontInstanceDigest` and `TextRenderingFeatures` stay |
| `getFontDependenciesFromTypeStyle` asset half | Helper | Becomes a private binding-only helper of `getRoleDependenciesFromResolvedTiers`; its asset output has no reader left |
| `filmFontSignature` everywhere | Field | Reports, acknowledgements, export state, revisions, data attributes, fingerprint, delivery, job key, e2e |
| `fontInstanceDigests` | Delivery field | Replaced by `fontSetDigest` |
| `expectedFilmFontSignature`, `expectedTypographySignature` | Inputs | Section 11 |
| `FilmTextFitReport.revision` and the film-level `revision` options | Field, inputs | Section 10 |
| Font-role collection in `getStockFitFromParsedRequest`, `StockFitEvaluation.fontSlots` and `.normalizedRequest` | Stock fit | Section 9 |
| `hashSelectedFontAssetsFromPlan` and its theme-less tolerance | Fingerprint | Replaced by `hashFontSetFromRoot` |
| `fontAssets` option of `stageSelectedPublicAssets` | Staging | Section 4 |
| `_buildHelperAcknowledgement`, `useHelperThemeAcknowledgement` | Helper player | Section 7 |
| `useLatestFontLoadInputs`, `getEffectiveHostFontAssets`, `requestKey` and `assets` props of the gate and hook | Loading | Section 3 |

After M3, `rg filmFontSignature` over `src`, `scripts` and `tests` returns nothing, and neither does `rg "fontDependencies/|getFontDependenciesFrom|expectedFilmFontSignature|expectedTypographySignature|getCachedStockFontSignature|StockFontReadinessGate|createFontLoadSequence"`. Historical planning documents under `docs/superpowers` and `docs/code-walkthroughs` keep their mentions as records.

## End-to-end flow update

- `tests/e2e/design-tokens/runFontDraftFlow.ts` stops reading `data-acknowledged-font-signature` and passes only `acknowledgedHash` on.
- `DesignTokenDownloads.assertDeliveryMatchesAcknowledgedDraft` keeps the `themeDraft` and `themeHash` assertions and drops the signature and `fontInstanceDigests` assertions. Its eval script still calls `getDeliveryThemeFromFilm`.
- The flow gains one real-browser check of load-all: once the fitting Figtree Studio draft is acknowledged, the player iframe's `document.fonts` holds a loaded face for each of the 14 curated family and weight pairs, including the Inter (`Avandar Screen`) faces that no role in the draft uses. It reads `[...document.fonts]` filtered by `status === "loaded"`, not `document.fonts.check`, which returns true for a family with no registered face.

## Docs to update

Edits stay inside the passages M3 owns, so they merge with M2's parallel edits.

| File | Change |
| --- | --- |
| `docs/video-theme.md`, "Dedicated product entry caption fallback" bullet | The product entry leaves legacy Figtree unloaded because its host policy does not load bundled legacy fonts (the reference to `src/fonts.ts` is stale). Replace "Generic curated themes always load their declared local WOFF2 faces explicitly" with: every host registers every curated face, verified against its digest, once per document before the first frame. |
| `docs/video-theme.md`, "Author diagnostics and export gating" | The acknowledgement sentence lists `requestKey`, `themeHash`, `fitOk: true` and `fontsReady: true`. |
| `docs/video-theme.md`, step 4 bullet on `delivery.json` | Add `fontSetDigest`: one digest of the shipped font set, the same for every film. |
| `docs/video-pipeline.md`, preview paragraph and fingerprint list | Preview staging copies every font file plus the plan's referenced assets. Fingerprint item 2 covers every font file the producer ships. |
| `docs/shared-scene-library.md`, `fonts.ts` row | `fonts.ts` exports `FACE`, `TYPE` and `MONO` and loads nothing. Fonts load through the host font gate. This row was already stale. It is outside D10's split and is listed for the coordinator. |

`docs/font-system/spec.md` and `docs/font-system/implementation-plan.md` describe the closure and the three identities, but M2 archives the first and deletes the second (C6), so M3 does not edit them.

## Test strategy (red/green)

Each test below is written before the change it covers. "Red first" means it fails at the start revision for the behavioural reason named. "Guard" means it passes at the start revision, must stay green through the removal, and goes red if the signature is removed without its replacement. Producer node tests run with `pnpm test` and focused files through the same runner. DOM suites run on Node 24 per the repository's known Node 26 issue.

### New tests

1. **Red first. A weight used only by a role the old lists do not name is loaded before first paint.** In a JSDOM test under `src/textMetrics/loading/__tests__/`, render a component calling `useGatedFilmReadiness` for a storyboard film whose only shot is a `title` scene (old list: `title`, `kicker`), under a test theme extending `inter-studio` that moves `text.stage.caption` to an Inter weight no listed role uses, with captions off. The plan picks the weight by evaluating the start-revision closure for the film. Assert that once readiness is `ready`, the fake document holds a loaded face for `Avandar Screen` at that weight. At the start revision the closure never requests it. The harness serves the real bytes from `public/` for each URL, so digests are the shipped ones. The browser draws a role's text from the role's family and weight, which existing role-style tests cover and M3 does not touch. The registered face is the only part that can miss, and this test pins it. If, while evaluating the closure, the plan finds a role that a live scene paints but the old lists omit, it uses that film and role instead, so the test covers painted text directly.
2. **Red first. Every host gate registers the whole set once per document.** Two gates in one fake document, one browser host with bundled fonts on and one Remotion host with bundled off: each document registers each `VideoFontSet.getHostAssets` face exactly once (15 and 14 faces), and a second gate in the same document is ready on its first render.
3. **Red first. Staging copies every font file.** `stageAssets` for a Classic plan stages all 15 files. Replaces "stageAssets omits unselected font families from the staged public directory", which asserts the opposite.
4. **Red first. A font file the plan's theme does not use still invalidates the preview.** Copy the app's `public/fonts` into the temporary root of `font-staging-and-fingerprint.integration.test.ts`, fingerprint a Classic plan, flip one byte of `public/fonts/inter/500.woff2`, and the fingerprint differs.
5. **Red first. A missing font file stops a theme-less plan.** `fingerprintPlan` without a theme rejects with `Missing required font asset inter/500 (...)` when that file is absent. `preview-proof-matches-current-plan-assets.integration.test.ts` then copies the font files into its temporary root.
6. **Red first. Delivery records one font-set digest.** `getDeliveryThemeFromFilm` returns the same `fontSetDigest` for a stock film, a storyboard film and a helper film, and no `filmFontSignature` or `fontInstanceDigests`. `buildFontSetDigestFromAssets` returns a different digest when one asset's `assetSha256` changes, and the same one when the input order is reversed.
7. **Guard. A nested preset override that changes a font is detected by the composition viewer.** With the saved custom theme of `stockPreviewDeliveryParity` (a `decision-fork` override setting `text.graphic.choice` to a different weight) and the mixed storyboard fixture that nests a `decision-fork` shot: the root theme hash is equal with and without the override (the premise), `buildCompositionTriggerKey` differs, and `ThemeExportState` stays `pending` for an acknowledgement echoing the earlier `requestKey` and becomes `ready` only for the new one. A second case makes the override overflow: `getFilmTextFitReport` for the overridden film reports `text-fit-failed` on the nested slot, so the player refuses that request.
8. **Guard. A nested preset override that changes a font changes the stock preview key.** For the same two snapshots, `buildStockPreviewRequestKey` returns equal `themeHash` segments and different keys, and a fit report cached for the first key is not returned for the second.
9. **Guard. The shared acknowledgement covers what the helper player posts.** In `useGateAcknowledgement`'s existing test file, a case with `fitOk: true` and empty issues posts the ready message with the echoed `requestKey`, and one with `fontStatus: "error"` posts `font-load-failed`. These are the two messages the helper built by hand. The helper player then calls that hook, which the type check enforces.

### Rewritten tests

- `fontFitStatus`, `fontFitRegressions`, `compositionThemeRegressions` and `fontPickerAndMessages` integration tests under `src/videoThemeEditor/__tests__/`: drop signatures from revisions and acknowledgements. The stale-export cases keep their assertions on `requestKey`, `hash`, `fitOk` and `fontsReady`: A to B to A needs a fresh reply, a late A success does not unblock B, and download stays disabled until everything matches. "ThemeExportState keeps download pending when nested font signature differs" is replaced by new test 7. The tests of `expectedTypographySignature` go.
- `filmTextFit.integration.test.ts`: drop "ShowcaseFilms.load rejects a stale theme.expectedTypographySignature", "getStoryboardTextFitReport hashes filmFontSignature using the supplied overrideIds scope" and the signature half of the omitted-input test (its layout assertion stays).
- `themedTextPreflight.integration.test.ts`: drop "showcase server computes filmFontSignature matching getFontDependenciesFromFilm".
- `stockPreviewDeliveryParity.integration.test.ts`: keep both `themeHash` parity tests inside `withThemesDirectoryCopy` and drop the signature assertions.
- `getDeliveryThemeFromFilm.test.ts`, `ownBoxStockTextFit.integration.test.tsx`, `useGateAcknowledgement.test.tsx`, `getStockFitFromParsedRequest.test.ts` (the revision restamp assertion), `VideoThemeSnapshots.test.ts` (expected-signature cases): drop what the removed fields assert.
- Font readiness tests: the harness renders gates without `assets` or `requestKey` and serves real bytes, with a switch that corrupts one served file. "a late success for a superseded selection cannot unblock a newer one" becomes the `needsProductFonts` toggle case. "Demo fixed composition collects derived appBody semibold and bold weights" is deleted. The digest-mismatch, 404, retry, bundled CSS face, Remotion handle and cold-load cases stay.
- `tests/e2e/design-tokens/`: Section "End-to-end flow update".

### Deleted tests

`shotStageRoleHelpers.test.ts`, `getFontDependenciesFromFilm.test.ts`, `filmFontDependencies.integration.test.ts` and the font signature cache test. Each tests only the closure or the signature.

## Verification

Run serially, never two at once in this worktree.

| Check | Command or evidence | Proves |
| --- | --- | --- |
| Classic parity reference | `pnpm theme:parity capture --theme classic --all` at `1284906ff` before any edit | Baseline |
| Classic parity | `pnpm theme:parity compare --theme classic --all` on the final head: no unexplained pixels | Classic unchanged, including legacy Figtree loading unconditionally (stock films and storyboards share the showcase host) |
| Conversion gate | Copy the recorded baselines to a scratch folder, then from the app run `PRESETS=<every recorded preset id, comma separated> RECORD_DIR=<scratch> node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts`. `PRESETS` is required; the plan builds the list from the baselines folder. All presets, since the stock fit entry point serves them all (about 40 minutes): `"failures":0` for each | Section 9 changes no fit result |
| Focused tests | The new and rewritten files above | Sections 1 to 12 |
| Full suite, type check, strict lint | `pnpm test`, `pnpm typecheck`, the repository's strict lint | No regression |
| Design-token e2e | One test at a time, headless, 45 s limit, showcase on port 4183 (never 4273): the font draft test of `design-tokens.fit.spec.ts`, then "a download waits for the player to acknowledge the theme, then carries it" and "an item override changes only that item, and its reset clears it" of `design-tokens.editing.spec.ts`, then the two motion modal font tests of `design-tokens.fit.spec.ts` | The preview-to-export flow still blocks a stale export and exports the acknowledged draft. Every curated face loads in a real browser |
| Font gates | Not rerun: M3 changes no font asset, metric record, manifest or generator | Cross-cutting constraint |
| Occurrence check | `rg` from Section 13 | No signature remains |
| Line change | `git diff --shortstat 1284906ff..HEAD`, split into code, tests and docs | Reported size |

### Acceptance mapping

| Roadmap criterion | Evidence |
| --- | --- |
| A weight used only in a role the old role lists did not name draws in that weight | New test 1, plus the e2e loaded-face check |
| A Classic parity run across the Atlas shows no change | Parity compare |
| Changing a curated font file invalidates a cached preview, and a wrong digest stops staging and loading with a named error | New tests 4 and 5, the staging digest-mismatch test, the loader digest-mismatch test |
| The preview-to-export flow still blocks a stale export and still exports the acknowledged draft | Rewritten editor tests and the two design-token e2e tests |
| A nested preset override that changes a font is still detected by the preview acknowledgement | New tests 7 and 8 |
| No film font signature remains in source, scripts or tests | Occurrence check |
| The measured line change is reported | `git diff --shortstat` |

## Decisions resolved by default

None needed the coordinator before this spec. Each can be overturned at signoff.

| ID | Decision | Alternatives | Chosen, and why |
| --- | --- | --- | --- |
| M3-D1 | Where loading lives | One gate at each host root / constant-list gates at today's call sites | Call sites. A root gate would hold Remotion composition registration and the whole gallery UI, and the per-film product-font wait already lives at the call sites. The per-document cache makes repeat gates free. |
| M3-D2 | Legacy Figtree under load-all | Load it on every host whose policy allows it / keep it role-driven / also turn it off on the stock entry | Load it wherever the policy allows. Role-driven loading is a closure. Turning the stock entry off changes a host policy the roadmap keeps, and graphic text cannot name Figtree anyway. The parity run checks the showcase host. |
| M3-D3 | What the font set covers | Curated only / curated plus bundled legacy | Both. Staging, fingerprint and the digest then cover every face any host may load, through one list. |
| M3-D4 | Form of the font-set digest | Theme-style synchronous hash in the bundle / SHA-256 in Node | SHA-256 in Node over the per-file SHA-256 digests. Only delivery reads it, and it matches the file digests it summarizes. |
| M3-D5 | What replaces the signature in the stock preview key | Nothing / inner-scope theme hash / digest of the whole snapshot | Snapshot digest. Nothing would serve a stale cached fit report after a saved per-preset override. An inner-scope hash would describe the scopes a second time. |
| M3-D6 | Load fonts when the fit report fails | Keep loading conditional / always load | Always. With a constant set the condition only delays fonts the fixed draft needs, and the fit refusal is still reported first. |
| M3-D7 | Scope of `revision` removal | Film reports only / film reports and the stock fit entry point / also the collector's report | Film reports and the stock fit entry point. Once film reports stop passing it, the entry point's revision has no source. The collector's field stays because catalog reports read their own revision. |
| M3-D8 | Theme-less fingerprint tolerance of missing fonts | Keep / remove | Remove. It contradicts the default that a missing font file stops every film. Only tests relied on it. |
| M3-D9 | `ResolvedVideoTheme.typographySignature` | Remove with the expected input / keep | Keep. It is part of the theme hash. Only the comparison against an expected value goes. |
| M3-D10 | Run the conversion gate on all presets or a sample | Sample / all | All, once at the end, because the changed entry point serves every preset. |
| M3-D11 | `docs/shared-scene-library.md` `fonts.ts` row | Leave for M2 / fix in M3 | Fix in M3, one row, listed as outside D10's split. Otherwise a reader looking for where fonts load is told the wrong module. |

## Out of scope

- The browser digest check and the readiness gate stay (AVA-783 dropped).
- Host policies for legacy Figtree and product fonts.
- The theme hash's per-role typography bindings.
- The gallery's fit report cache (`STOCK_FIT_REPORT_CACHE` in `useStockPreviewFitState`) and the `LAST_RENDER` policy: M6. M3 only changes the key that indexes the gallery cache.
- `scripts/showcase/makeFontFaceCssFromRegistry` still excludes curated faces from CSS. They load through `ensureFontAssets` with the digest check.
- Fixing `playwright.motion.config.ts` beyond what running the two design-token specs requires (see Risks).

## Risks and known unknowns

- **Classic pixels.** Legacy Figtree now registers in documents where the closure left it out. Only text that names the Figtree stack without a role could change, and on `develop` those documents loaded Figtree too. The parity compare decides. If it differs, the change is investigated, not waived.
- **Design-token specs and `testMatch`.** The config names `design-tokens.spec.ts`, which no longer exists, so the plan must first confirm how the two current design-token files run. If they are not discoverable, adding the two file names to `testMatch` is a one-line change outside M3's files, reported with its reason.
- **Preview invalidation.** Every existing `video preview` manifest stops matching once, because its fingerprint now covers all font files.
- **Load per document.** Each gallery iframe and Remotion document fetches and hashes up to 211,636 bytes once. The roadmap accepts this up to about 1 MB.
- **Hook simplification.** Replacing the load sequence with an effect-local flag must keep the Remotion handle balanced when `needsProductFonts` toggles mid-load. The kept Remotion handle tests cover it.
- **M2 overlap.** `docs/video-theme.md`, `docs/video-pipeline.md` and `docs/shared-scene-library.md` also change in M2. Edits stay inside the named passages.

## Size estimate

From reading, not from making the change.

| Area | Removed | Added |
| --- | --- | --- |
| Production (`src`, `scripts`) | about 1,750: the closure 1,007, signature plumbing about 250, the two expected-signature inputs about 45, readiness about 150, `revision` threading about 50, helper acknowledgement about 55, caches and the unused gate 75, typography helper trim about 35, stock fit entry about 20, the rest in staging and fingerprint | about 150: the font set, the digest builder, font-set hashing, the two pure key builders, the moved predicate |
| Tests (including e2e) | about 1,350: closure tests 744, the fixtures file minus the moved parts about 200, signature assertions and tests in about 15 files about 250, expected-signature tests about 85, readiness and cache cases about 70 | about 300: the nine new tests and harness changes |
| Docs (excluding this spec) | about 10 | about 10 |

Net: about 2,650 lines deleted from code and tests, within plus or minus 400. That is inside component 1's estimate of 2,300 to 2,800 net of additions.

## Files expected to change

- **Deleted:** `src/showcase/fontDependencies/**`, `src/showcase/__tests__/filmFontDependencies.integration.test.ts`, `src/showcase/__tests__/filmFontDependencies.fixtures.ts`, `src/showcase/textFit/getCachedStockFontSignature.ts`, `src/gallery/MotionGallery/StockFontReadinessGate.tsx`, `src/textMetrics/loading/createFontLoadSequence.ts`.
- **Added:** `src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet.ts` with its test, `scripts/showcase/buildFontSetDigestFromAssets/buildFontSetDigestFromAssets.ts` with its test, `src/storyboard/hasProductShotsInStoryboard/hasProductShotsInStoryboard.ts`, `src/gallery/MotionGallery/PreviewDialog/buildStockPreviewRequestKey.ts`, `src/continuity/gallery/CompositionViewer/useCompositionTheme/buildCompositionTriggerKey.ts`, the new tests named above.
- **Loading:** `src/textMetrics/loading/{FontReadinessGate.tsx,useDocumentFontReadiness.ts,fontReadinessHookHelpers.ts,fontReadiness.types.ts}` and its `__tests__`.
- **Hosts:** `src/stock/StockClip.tsx`, `src/storyboard/ThemedStoryFilm.tsx`, `src/Root/{TitleStudyClip,MotionLabClip,DemoClip}.tsx`, `src/showcase/FilmComposition/FilmComposition.tsx`, `src/showcase/GatedLiveFilm/useGatedFilmReadiness.ts`, `src/gallery/HelperGallery/HelperPlayer/HelperPlayer.tsx`, `src/gallery/HelperGallery/HelperCard/HelperCardThumbnail/HelperCardThumbnail.tsx`, `src/gallery/MotionGallery/PreviewDialog/{useStockPreviewFitState.ts,getStockPreviewFitIdentityFromSnapshot.ts,PreviewDialogContent/PreviewDialogContent.tsx}`.
- **Protocol and export state:** `src/showcase/FilmThemeMessages/{FilmThemeMessages.ts,filmThemeMessageSchemas.ts}`, `src/showcase/GatedLiveFilm/useGateAcknowledgement/useGateAcknowledgement.ts`, `src/continuity/gallery/CompositionViewer/{ThemeExportState/ThemeExportState.ts,useCompositionTheme/*,CompositionSettings/CompositionSettings.tsx}`.
- **Fit reports and the stock fit entry point:** `src/showcase/textFit/*`, `src/stock/textFit/getStockFitFromParsedRequest.ts`.
- **Theme and types:** `src/videoTheme/{typographyDependencies.types.ts,VideoThemeHashes/typographyDependencyHelpers.ts,VideoThemeSnapshots/VideoThemeSnapshots.ts,makeSnapshotFromThemeRequest.ts}`, `src/showcase/showcase.types.ts`.
- **Scripts:** `scripts/lib/{stageSelectedPublicAssets.ts,planHelpers/fingerprintFontAssetHelpers.ts,planHelpers/fingerprintPlan.ts}`, `scripts/video/{stageAssets.ts,fingerprintThemedPlan.ts,validate.ts,runVideoCommand.ts,preview/preview.ts,render/render.ts,render/runPictureRender.ts}`, `scripts/showcase/{renderFilm.ts,bundleShowcaseFilms.ts,getDeliveryThemeFromFilm/getDeliveryThemeFromFilm.ts,server/handleApiRequest.ts,ShowcaseFilms/ShowcaseFilms.ts,ShowcaseFilms/ShowcaseFilmOptions.ts}`, `scripts/motion/{renderMotionRequests.ts,previewMotionRequests.ts}`, `scripts/videoTheme/loadVideoThemeSnapshot/loadVideoThemeSnapshot.ts`.
- **E2E:** `tests/e2e/design-tokens/{runFontDraftFlow.ts,DesignTokenDownloads.ts}`.
- **Docs:** `docs/video-theme.md`, `docs/video-pipeline.md`, `docs/shared-scene-library.md` (the passages in "Docs to update").

## Checks run while writing this spec

`rg` and `wc` over the start revision for every count and claim above; `git show b27e46b51` for `develop`'s `src/fonts.ts` and entry roots; `stat` over `public/fonts/**/*.woff2` for the set size. No build, test, gate or parity run.
