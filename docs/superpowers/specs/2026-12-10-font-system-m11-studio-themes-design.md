# Font System M11: Studio Themes State Only What Differs from Classic (Design)

- **Roadmap:** `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, milestone M11.
- **Source:** review finding 7 of the roadmap (component 3, finding 5 of the 2026-12-07 review of PR 338): "The studio themes restate 166 of 240 role fields that equal Classic".
- **Branch:** `feat/fs-m11-studio-themes`, cut from `718834cc8` on `feat/video-producer-font-system` (the integrated head after M1, M10, M2, M3 and M4).
- **Kickoff decisions applied:** none. Neither Kickoff table has an M11 row.
- **Coordinator decisions applied:** D24 (M11 runs alongside M5; M5 owns the storyboard refinement, stage preflight and scene layouts, M11 owns the theme schema, the two Studio themes and the editor theme writer; M11's end-to-end server uses port 4193).

Paths are relative to `apps/ava-video-producer` unless they start with `docs/roadmaps`, `docs/superpowers` or name the repository root.

## Intent

Let a theme that extends another state one field of a text role, or of any other composite token, and trim `figtree-studio` and `inter-studio` (including `inter-studio`'s four item overrides) to `family` plus the fields that really differ from what they extend. Nothing a user sees, renders or exports changes: every built-in theme, and every item override scope of every built-in theme, resolves to the same values and the same hash before and after. The one behaviour change is the intended one: a sparse theme, item override or draft may now leave out a composite token's required fields, and a merged theme that still lacks one is refused when it is resolved, naming each missing field.

## Live state at the start revision

Every fact below was re-checked at `718834cc8`.

### Why every role restates four fields

| Step | Code | What it does today |
| --- | --- | --- |
| Required list | `COMPOSITE_TOKEN_FIELDS` in `src/videoTheme/tokenCatalog/TokenDefinitions.ts:69-146` | `typeStyle.required` is `family`, `size`, `weight`, `color`. Five other kinds have required lists: `paint` (color, alpha), `elevation` (shadow, color), `sketchProfile` (roughness, bowing, seed, randomness), `cameraPreset` (speed, shutter, easing), `range` (min, max). `box` and `motionStep` have none |
| Schema | `_compositeSchema` in `src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.ts:84-104` | Takes only `kind` and `tier`, and marks every field in the required list as required, whatever the theme |
| Threading | `_nodeSchema` (`:154-184`) receives `isComplete` but calls `_leafSchema` (`:105-138`) without it, for a token and for a scale entry, and `_leafSchema` calls `_compositeSchema` without it | `isComplete` reaches whole tokens (`_shape`, `:185-207`) but never a composite's fields |
| Patch schema | `videoThemePatchSchema = z.strictObject(_themeShape(false))` (`:254`) | Item overrides and drafts also require the four fields, which is why `inter-studio`'s overrides restate them |
| Document schemas | `SPARSE_DOCUMENT_SCHEMA` and `COMPLETE_DOCUMENT_SCHEMA` (`:278-279`); `parseVideoThemeDocument` (`:306-312`) and `videoThemeDocumentSchema` (`:285-299`) parse the sparse schema, then the complete one when there is no `extends` | The root rule (a theme without `extends` stands alone) is enforced only by the complete schema |
| Merge | `mergeVideoThemePatches` (`src/videoTheme/mergeVideoThemeLayers/mergeVideoThemePatches/mergeVideoThemePatches.ts`) | Merges plain objects field by field; any other value, such as a reference, is replaced whole. So a role already merges per field |

### What the Studio themes state (recomputed against the live files)

Each Studio theme states all 49 text roles (`text.graphic.*` and `text.stage.*`), 240 fields in all. Compared with the raw value `classic` gives the same field:

| Field | Equal to `classic` | Different | Notes |
| --- | ---: | ---: | --- |
| `family` | 0 | 49 | `classic` names `arial`, `courier`, `figtree` or `systemMono`; the Studio themes name `$atomic.fontFamily.primary` or `.code` |
| `size` | 49 | 0 | |
| `weight` | 49 | 0 | |
| `color` | 49 | 0 | |
| `letterSpacing` | 9 | 0 | |
| `lineHeight` | 8 | 17 | 9 roles state none, as in `classic` |
| `numeric` | 0 | 8 | `tabular-nums`; `classic` states none |
| `alpha` | 2 | 0 | |
| **Total** | **166** | **74** | The same for both themes |

The finding's counts hold exactly. Every other leaf the Studio themes set differs from `classic`: `fontFamily`, `fontFamilyMonospace`, `headings.fontFamily`, `atomic.fontFamily.primary` and `.code` (plus `.compact` and `atomic.letterSpacing.wordReveal` in `inter-studio`) and `components.DecisionFork.defaultProps.lineGap` (6 against 4). No `classic` text role is a reference, so every Studio role merges onto an object.

`inter-studio`'s four item overrides state 22 fields. Compared with the layers below an override (`classic` then `inter-studio`), 18 are equal and 4 differ: `word-reveal` `text.graphic.title.letterSpacing`, `status-cycle` `text.graphic.secondary.letterSpacing`, `sealed-handoff` `text.graphic.data.letterSpacing`, and `publication-snapshot-slice` `text.graphic.data.family` (`$atomic.fontFamily.compact`). `classic`'s 26 overrides touch no text role.

### The post-merge check that keeps a merged theme complete

`_buildCompositeFromFields` (`src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedTokenTiersFromMergedTheme/makeResolvedTokenTiersFromMergedTheme.ts:150-191`) pushes `{ path: "<role>.<field>", message: "Missing" }` for each required field absent from the merged composite, for every composite kind. `makeResolvedVideoThemeFromLibrary` throws `VideoThemeError(tiers.issues)` when any issue exists (`makeResolvedVideoThemeFromLibrary.ts:234-237`). The finishers that run before that throw tolerate missing fields: `finishTypeStyleFromFields` returns `undefined` without a family and copies the rest as given, and `ResolvedShadowScaling.finishElevation` returns `undefined` without a shadow or colour. So a merged theme with a missing field is reported, not crashed on.

Today that check cannot be reached from parsed input: the schemas require the fields in every composite object, and `classic` is complete. After the change it is the live check, and it is reached in exactly one way: a sparse composite placed over a parent value that is not an object (a reference such as `"$text.graphic.heading"`) replaces the reference, so the merged composite holds only the sparse fields. A prototype of the schema change confirmed it: a child theme stating `text.graphic.body: { lineHeight }` over a parent whose `text.graphic.body` is `"$text.graphic.heading"` parses, and resolving it throws `VideoThemeError` with four issues, `Missing` at `text.graphic.body.family`, `.size`, `.weight` and `.color`.

Every path that turns a theme into pixels resolves first: the theme store's `_assertResolves` (the theme and each of its overrides, `scripts/showcase/createThemeStore/createThemeStore.ts:115-151`), `loadVideoThemeSnapshot` (every server render entry point), `DraftThemeResolution` (the editor) and the film player for posted themes. Built-in themes are parsed at module load (`makeVideoThemeLibraryFromDocuments.ts:27-35`) and resolved by the Studio admission and contrast tests.

### Every writer and reader of a theme file or patch

| Writer or reader | Schema it applies | Behaviour with sparse roles after the change |
| --- | --- | --- |
| Editor: **Save**, **Save as new theme**, **Copy JSON** (`ThemeDrafts.toSavedDocument`, `ThemeDrafts.makeNewDocumentFromBase`, `makeThemeJsonFromDraft`, sent to the store by `ThemeBar`) | The store's `parseVideoThemeDocument`, then `_assertResolves` | See "The editor's theme writer" below: an edited role is written whole, an untouched role is written as the file states it. Both are accepted |
| Editor field edits: `CompositeField` (`src/videoThemeEditor/controls/CompositeControl/CompositeField/CompositeField.tsx:31-33`) and one-click fixes (`setCompositeFieldOnRolesInDraft`, `proposedFitFixDraftHelpers.ts:130-165`) | Draft patches through `videoThemePatchSchema` in `DraftThemeResolution` | Both compose the field onto the merged role (`row.value`, read from `context.merged` in `TokenRows.ts:115-118`), so a draft always holds a complete role |
| Editor composite control (`CompositeControl.tsx`) | None | Reads `COMPOSITE_TOKEN_FIELDS[kind].fields` (not `required`) and the merged value, so it shows every field of a sparse role with its inherited value. No change |
| Theme store `create` and `save` (`createThemeStore.ts`) | `parseVideoThemeDocument`, then `_assertResolves` | A one-field role is accepted; a merged role missing a field is refused with 400 "The theme has token errors" and the field paths |
| Draft storage (`ThemeDraftStorage.ts`, `useStoredDraft.ts`) | `videoThemePatchSchema` | Accepts sparse roles. A stored draft records the hash of the theme file text it was made against, built-in files included (`ThemeApi.loadAll` reads every theme the showcase serves). Trimming changes both Studio files' text, so a viewer holding an unsaved Studio draft sees the existing changed-on-disk notice once (`StoredDraftRecords.isRecordChangedOnDisk`). The draft still parses and previews the same, because the resolved theme does not change |
| Theme API client (`ThemeApiResponseParsers.ts`) | `parseVideoThemeDocument` | Accepts what the store accepts |
| Film player messages (`filmThemeMessageSchemas.ts`) | `videoThemeDocumentSchema`, `videoThemePatchSchema` | Same rule; the player resolves and reports a refusal as it does for a broken reference |
| Server snapshots (`loadVideoThemeSnapshot.ts`), showcase film options (`ShowcaseFilmOptions.ts`) | `videoThemePatchSchema` | Same rule; the snapshot is resolved once before rendering |
| `scripts/videoTheme/syncAvandarTheme` | None (writes `avandar.theme.json`) | Writes no text role. No change |
| `scripts/adoptTheme` | None | Writes `src/theme.css` and the motion module, never a theme file. No change |
| Plan fingerprint (`scripts/lib/planHelpers/fingerprintFontAssetHelpers.ts`, `fingerprintPlan.ts`) | None | Hashes the bytes of every built-in theme file, so trimming invalidates local storyboard previews like any source edit. Nothing committed checks a fingerprint |

### Other interactions

- **M4's reason code.** Schema issues and the tier resolver's `Missing` issues carry no `reason`. `_getCapabilityKind` (`src/videoThemeEditor/FontFitStatus/capabilityIssues/capabilityIssueGuidance.ts:56-69`) classifies an issue with no reason by its path: `.weight` gives the weight card, anything else the other card. Before the change a draft role missing a field failed the patch schema with one union error at the role path (`text.graphic.body`, "Invalid input"), which got the other card. After it, the same draft passes the schema and the resolver reports `Missing` per field: a missing weight gets the weight card, whose three fixes write the role whole with a supported weight and pass verification, and a missing family or size gets the other card. That is M4's path rule working as its walkthrough describes for other non-capability issues that sit on a weight field (W23). The schema edit touches nothing M4 added.
- **Generated JSON Schema.** `makeJsonSchema` serialises the sparse document schema, served at `GET /api/themes/schema.json` for theme generators. The change drops every composite `required` list from it: 142 lists, six distinct ones (one per kind with a required list). No snapshot, doc or test pins them; the one JSON Schema test checks token descriptions. The served schema already could not express the root rule (a theme without `extends` must define every token), and it still cannot.
- **Font gates.** `fonts:verify`, `fonts:test` and `fonts:oracle` read no theme file: an `esbuild --bundle --metafile` trace of their six entry files (the three oracle test files, the generation test, `generateFontAssetsCli.ts`, `runFontOracleCommand.ts`) contains no `themes/` file, no `VideoThemeSchemas` and no theme library module. They import only the token catalog, `CuratedFontInstances` and text metrics. M11 changes no font asset, metric record, manifest or generator. The three commands still run once at the final head as confirmation (M11-D7).

## Design

### 1. One rule: a composite's required fields bind a complete theme only

Thread `isComplete` from `_nodeSchema` through `_leafSchema` into `_compositeSchema`, for a token and for a scale entry alike, and mark a field required only when `isComplete && required.has(name)`. The rule covers every composite kind (`typeStyle`, `paint`, `elevation`, `sketchProfile`, `cameraPreset`, `range`; `box` and `motionStep` have no required fields), because the merge is per field for all of them and the post-merge check covers all of them. One rule is simpler to state and to document than a `typeStyle` exception.

Nothing else in the schema changes. The complete schema still requires every field, so a theme without `extends` must state each composite in full, through `parseVideoThemeDocument` and through `videoThemeDocumentSchema` alike. `COMPOSITE_TOKEN_FIELDS` is token catalog code and does not change; the resolver keeps reading its `required` list.

Docstrings to update in `VideoThemeSchemas.ts`, describing the code as it is: `videoThemePatchSchema` (a composite in a fragment may state any of its fields), `videoThemeDocumentSchema` and `parseVideoThemeDocument` (a theme with `extends` may be sparse down to one field of a composite; a theme without it must define every token and every required composite field; resolution refuses a merged composite that lacks a required field), and `_makeJsonSchema` (it describes the sparse document, so composite fields are optional there).

An empty composite (`{}`) becomes valid in a sparse theme. It merges as nothing, so it is accepted rather than refused.

### 2. The merged theme stays complete

No new code. Section "The post-merge check" above shows the existing check reports every missing required field at its path and that no finisher crashes first. M11 adds the tests the roadmap asks for (tests 3, 4 and 6 below).

### 3. Trim rule and the trimmed Studio themes

A field of a composite token is dropped from a theme layer only when its raw value deep-equals the raw value of the same field in the merge of the layers below it, and the lower composite is an object (so the merge is per field):

- For a theme's own composites, the layers below are `classic` and the theme's `extends` chain (here `classic` alone).
- For an item override, the layers below are `classic`, the chain and the theme itself, untrimmed or trimmed (the merge is the same either way), never `classic` alone.
- Comparison is on raw values (references as written), not resolved values. Equal raw values give an identical merged patch, and resolution reads only the merged patch, the document label and the Mantine theme built from the merged patch, so equal merged patches give an identical resolved theme and hash.
- A role left with no field would be dropped whole; none is. Leaves outside composites are kept: all of them differ.
- Key order of the remaining fields and of the document is preserved. Files are written as `JSON.stringify(document, null, 2)` plus a trailing newline, the format both files use today.

`family` is not special-cased: it is kept because it differs in all 49 roles. The trim is done once with a throwaway script outside the repository; no script is committed.

The expected result, identical in both themes' `text` sections:

| Roles | Fields kept |
| --- | --- |
| `graphic`: eyebrow, heading, body, label, caption, display, title, panelTitle, cardTitle, itemLabel, choice, secondary, note, smallCaption, mark. `stage`: subtitle, evidence, sharedObject, thesisEmphasis, floatingLabel, kicker, caption, sceneBody, cardTitle, windowHeadline, barLabel, appTitle, appBody, wordmark | `family: "$atomic.fontFamily.primary"` |
| `graphic`: question. `stage`: heading, thesis, title, sceneHeading, badge | `family` primary, `lineHeight: "$lineHeights.122"` |
| `stage`: figure, heroFigure | `family` primary, `lineHeight: "$lineHeights.sm"`, `numeric: "tabular-nums"` |
| `graphic`: data, figure, value | `family` primary, `numeric: "tabular-nums"` |
| `graphic`: detail, meta, field, code. `stage`: command, windowSubtitle | `family: "$atomic.fontFamily.code"`, `lineHeight: "$lineHeights.lg"` |
| `graphic`: pill, footnote, lineNumber | `family` code, `lineHeight: "$lineHeights.lg"`, `numeric: "tabular-nums"` |

`inter-studio`'s overrides become one field each: `word-reveal` `text.graphic.title: { letterSpacing: "$atomic.letterSpacing.wordReveal" }`, `status-cycle` `text.graphic.secondary: { letterSpacing: "$atomic.letterSpacing.slight" }`, `sealed-handoff` `text.graphic.data: { letterSpacing: "$atomic.letterSpacing.headline" }`, `publication-snapshot-slice` `text.graphic.data: { family: "$atomic.fontFamily.compact" }`.

Simulated on the live files: `figtree-studio.theme.json` goes from 374 to 208 lines and `inter-studio.theme.json` from 458 to 274, 350 lines removed (166 theme fields per file, plus 18 override fields). Resolving a library of the trimmed documents reproduced all 35 recorded scopes (below) deep-equal with equal hashes.

### 4. The editor's theme writer with sparse roles

This answers the roadmap's deferred question from the live code, and M11 changes none of it (M11-D4):

- **An edited role is saved whole.** The editor's field controls and one-click fixes compose the change onto the merged role, so a draft holds every field the preview resolved, inherited ones included. Saving sets each drafted token whole (`applyPatchToTheme`, pinned by the existing test "saving replaces a composite token instead of merging its fields"). The saved role is complete and passes either schema, and it no longer follows its parent for that role.
- **An untouched role is saved as the file states it.** `toSavedDocument` and the custom-theme branch of `makeNewDocumentFromBase` start from the document and overwrite only drafted tokens, so a one-field role the draft does not touch stays one field. **Save as new theme** from a built-in writes only the draft's tokens and inherits everything else through `extends`.
- **Either way the result parses and resolves to what the preview showed**, because the preview resolves the same merged layers the saved file produces. Tests 7 to 9 pin this.

### 5. Proof that nothing resolves differently

The M11 controller recorded the resolved theme and hash of every scope at `718834cc8` before any edit: `baseline.json` (sha256 `6885e559b558c2ff465505e2f369f4299c88cc36af1f5ed975b54df2fef71f71`) written by `capture.mts` (sha256 `25511bd35cebc2e8fa7c1080c2c01dd623a119e5e7b99c22fc3a29744e2f1cee`). It holds 35 scopes: `avandar`, `starter`, `figtree-studio`, `inter-studio` and each of its 4 overrides, and `classic` with each of its 26 overrides. Recorded hashes include `classic` `1ea33c3c0e01f50cbd6d98622839`, `figtree-studio` `0ed39ae9e429cd1f1aa01919648e`, `inter-studio` `1463821c8a77df0b83753e004c19`, and the four `inter-studio` overrides `1f85695b6669ec12e472666b97a6` (`word-reveal`), `010d2c348c225616bf0d8986dcb0` (`status-cycle`), `11a58281223a28070301534dfb8e` (`sealed-handoff`) and `0d92fbb76c31721254cc10062d6e` (`publication-snapshot-slice`).

The acceptance proof reruns the capture after the schema change and again after the trim and compares every scope deep-equal, hash included (commands under Verification). It is a one-off proof recorded in the walkthrough, not a committed test (M11-D6). The durable guard is test 10: both Studio themes follow a change to `classic`'s sizes, weights and colours, which is the property the trim exists for and the one a restated field would break.

## Answers to the two review risks

1. **"The resolver must still reject a merged theme with a missing field."** It does, for every composite kind: `_buildCompositeFromFields` reports `Missing` at each absent required field's path and `makeResolvedVideoThemeFromLibrary` throws `VideoThemeError` with all of them. `classic` has no `extends`, so the complete schema keeps it whole, and a merged theme can lack a field only when a sparse composite replaces a parent's reference. Tests 3 and 4 cover the resolver, test 6 the theme store, and tests 1d and 1e keep the root rule (a theme without `extends` with a one-field role is still refused by `parseVideoThemeDocument` and by `videoThemeDocumentSchema`).
2. **"The editor's Save as new theme writer was not read."** Read in full (design 4). It writes an edited role whole, which either schema accepts, and an untouched role as the file states it, which can be sparse only under the relaxed schema and is accepted by it. The saved theme resolves to the previewed one. No writer changes.

## Docs to update in this milestone

| File | Edit |
| --- | --- |
| `docs/video-theme.md:75` | Replace the sparse rule: a theme that names `extends` may be sparse down to one field of a composite token (a text role may state only `lineHeight`), and item overrides and drafts follow the same rule. A theme without `extends` must define every token and every required field of each composite (`family`, `size`, `weight`, `color` for a text role). A merged theme must still give each composite its required fields: a sparse role over a parent's reference replaces it, fails to resolve, and each missing field is reported at its path, such as `text.graphic.body.size` |
| `docs/video-theme.md:80` | Restate the Studio themes: each text role states only what differs from `classic` (its `family`, a supported `lineHeight` where needed, `numeric: "tabular-nums"` on numeric and counter roles), so sizes, weights and colours follow `classic`. List all four `inter-studio` overrides as one-field overrides, adding the missing `publication-snapshot-slice` one (its `text.graphic.data` uses `atomic.fontFamily.compact`, Figtree Studio). Keep the line-height facts the paragraph gives today |
| `docs/video-theme.md`, editor save notes (beside `:125` or `:154`) | One sentence: editing one field of a text role saves the whole role as the preview resolved it, inherited fields included; roles the draft does not touch are saved as the file states them |
| `docs/video-theme.md:159` (`/impeccable` step 2) | A composite token may state only the fields that differ. The JSON Schema marks composite fields optional and cannot express that a theme without `extends` states each role in full |
| `docs/video-theme.md`, Checks table (`:174` area) | Add the new guard, test 10 |
| `docs/theme-coverage/README.md`, "How the guards work" table | Add test 10's row: a Studio theme that restates a `classic` text role's size, weight or colour |
| `docs/theme-coverage/README.md:26`, "How to add a token" step 3 | A new text role also needs its `family` (and any field a curated face needs, such as a `lineHeight`) in `figtree-studio` and `inter-studio`; the Studio admission test fails until both route it to a curated face |

`apps/ava-video-producer/AGENTS.md` and `docs/video-producer-nomenclature.md` describe neither the required-field rule nor the Studio themes' contents, so they do not change.

## Test strategy (red/green)

Run each file from `apps/ava-video-producer` with Node 24: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test <file>`. "Red before" means red at `718834cc8` with the test added, for the reason given.

### New tests

| # | File | Test name | Red before? |
| --- | --- | --- | --- |
| 1a | `src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts` | a theme that extends another may state one field of a text role (`text.graphic.body: { lineHeight: "$lineHeights.lg" }`) | Yes: refused at `other.video.semantic.text.graphic.body` |
| 1b | same | an item override may state one field of a text role (an `overrides` entry with `text.graphic.title: { letterSpacing }`) | Yes: the patch schema refuses it |
| 1c | same | a theme that extends another may state one field of a camera preset (`camera.presets.brisk: { speed: "$atomic.cameraSpeed.whip" }`), so the rule covers every composite kind | Yes |
| 1d | same | a theme without extends still needs every required field of a text role (a copy of `classic` without `overrides` whose `text.graphic.body` is `{ family }`; the issue path is `other.video.semantic.text.graphic.body`) | No. Guard: fails if the relaxation leaks into the complete schema |
| 1e | same | the composed document schema refuses that same theme (`videoThemeDocumentSchema.safeParse`, as film messages use it) | No. Guard, as 1d |
| 2 | `src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts` | a theme that states one field of a text role resolves to its parent's role with that field changed (parse the theme with `parseVideoThemeDocument`, resolve it, and compare `text.graphic.body` with `classic`'s resolved role plus `lineHeight` 1.35) | Yes: parsing throws |
| 3 | same | a one-field text role over a parent's reference is refused at resolve time, naming each missing field (parent `text.graphic.body: "$text.graphic.heading"`, child `{ lineHeight }`, both parsed; `VideoThemeError` issues are exactly `Missing` at `text.graphic.body.family`, `.size`, `.weight`, `.color`) | Yes: parsing the child throws a `ZodError` |
| 4 | same | a one-field camera preset over a parent's reference is refused at resolve time, naming each missing field (parent `camera.presets.brisk: "$camera.presets.whip"`, child `{ speed: "$atomic.cameraSpeed.gentle" }`; issues are exactly `Missing` at `camera.presets.brisk.shutter` and `.easing`) | Yes, as 3. Covers a second composite kind; prototyped |
| 5 | `scripts/showcase/createThemeStore/createThemeStore.test.ts` | a theme that states one field of a text role is created | Yes: 400 "does not match the theme schema" |
| 6 | same | a one-field text role over a parent's reference is refused with each missing field's token path (create the parent, then the child; 400 "The theme has token errors" with issues at `text.graphic.body.family`, `.size`, `.weight`, `.color`) | Yes: today's 400 names `other.video.semantic.text.graphic.body` |
| 7 | `src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts` | saving a custom theme keeps a one-field text role the draft does not touch (draft edits `color.accent` only; the saved role is still `{ lineHeight }` and the saved document parses) | Yes: the saved document fails to parse |
| 8 | same | a one-field edit to a sparse text role saves the whole role the preview resolved (draft built with `setCompositeFieldOnRolesInDraft` over `DraftThemeResolution`'s merged theme, the same composition `CompositeField` uses; the saved role equals the merged role plus the edit, and resolving the saved document gives the previewed role) | No. Pins the writer behaviour of design 4 |
| 9 | same | Save as new theme from inter-studio after a one-field text role edit writes a theme that parses and resolves to the previewed role (`makeNewDocumentFromBase` with the built-in library) | No before the trim; runs against the trimmed `inter-studio` after it. Proves the roadmap's save criterion on a Studio base |
| 10 | `src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts` (new) | both Studio themes take every text role's size, weight and colour from classic (a library whose `classic` moves every text role's `size`, `weight` and `color` to another valid reference; each Studio role's resolved `fontSize`, `fontWeight` and `color` equal the moved `classic` role's) | Yes, until the trim: a prototype found 146 of 147 fields per theme frozen before the trim and 0 after |

Test 10 derives its expected values by resolving the moved `classic`, never by hard-coding pixels. Moves that keep every role valid: size between `$fontSizes.md` and `$fontSizes.lg`, weight between `$atomic.fontWeight.medium` and `.semibold`, colour between `$color.accent` and `$color.highlight` (whichever differs from the current value). The prototype resolved the moved `classic` and both Studio themes without issues. `lineHeight`, `numeric` and `family` are left out on purpose: the Studio themes set them.

### Guards that must stay green

`VideoThemeSchemas.test.ts` (existing cases, including the JSON Schema description test), `studioFontAdmission.integration.test.ts`, `TextContrast.test.ts`, `builtInVideoThemes.test.ts`, `mergeVideoThemeLayers` tests, `ThemeDrafts` tests (including "saving replaces a composite token instead of merging its fields"), `DraftThemeResolution.test.ts`, `buildThemeJsonFromDraft.test.ts`, `capabilityGuidanceIgnoresWording.integration.test.ts`, `getTextStyleFromTypeStyle.themes.test.ts`, `every-token-has-a-reader.integration.test.tsx`, `createThemeStore.test.ts` and `handleThemeRequest.test.ts`. A search found no test that expects a sparse composite to be refused.

## Verification

| Check | Command or method | Pass condition |
| --- | --- | --- |
| Evidence copy | Before any edit, copy the M11 controller's `baseline.json` and `capture.mts` into the run's M11 evidence folder (`font-system-roadmap-run/m11-evidence/` in the Downloads folder) and check both sha256 values above. The originals sit in a session scratch folder a reboot can clear | Both digests match |
| Capture at the start | From `apps/ava-video-producer`: `node --import tsx "$EVIDENCE/capture.mts" "$EVIDENCE/start.json"`, then the comparison below against `start.json` | `35 cases 0 differ` (the host reproduces the recording) |
| Focused tests | The command above, per file | Red before each implementation step that has a red test, green after |
| Capture after the schema change, and after the trim | `node --import tsx "$EVIDENCE/capture.mts" "$EVIDENCE/after-schema.json"`, later `after-trim.json`, each compared with `baseline.json` | `35 cases 0 differ`, hashes included |
| Trim result | Read both trimmed files against the table in design 3 | Roles and overrides state exactly the listed fields |
| Producer type check | `pnpm type-check:video-producer` from the repository root | Exit 0. The root `pnpm type-check` is not needed: no file outside the app changes |
| Strict lint | `pnpm lint` from the repository root, plus the formatter check on changed files | Exit 0 |
| Full producer suite | `pnpm --filter @avandar/ava-video-producer test`, alone in the worktree | Every test passes. If a spawned script needs more than 10 seconds to start, time `node --import tsx -e "1"` and clear `/tmp/tsx-501` when slow |
| Design-token end-to-end specs | A showcase from this worktree on port 4193 (`pnpm showcase --port 4193`; never 4273 or 4183, which M5 uses), and a temporary Playwright config outside the repository that reuses the committed one and changes only `use.baseURL`. Then each spec file alone, headless, 45 second timeout | `design-tokens.editing.spec.ts` and `design-tokens.fit.spec.ts` pass, including "save as new theme writes a theme file, and saving it in place then editing shows no changed-on-disk notice". A failure that is only W16's stale `data-catalog-fit-report` lines is reported as known |
| Line change | `git diff --shortstat 718834cc8..HEAD`, split into code, tests, theme JSON and docs | Reported |

Comparison command, from any folder:

```sh
node -e 'const {isDeepStrictEqual}=require("node:util");const a=require(process.argv[1]),b=require(process.argv[2]);const keys=new Set([...Object.keys(a),...Object.keys(b)]);const bad=[...keys].filter((k)=>!isDeepStrictEqual(a[k],b[k])||a[k]?.hash!==b[k]?.hash);console.log(keys.size,"cases",bad.length,"differ",bad.join(" "))' "$EVIDENCE/baseline.json" "$EVIDENCE/after-trim.json"
```

Temporary Playwright config, saved as `playwright.m11.config.mts` in a scratch folder (the `.mts` extension is required; a `.ts` file there loads as CommonJS and fails), with `$APP` the absolute path of this worktree's `apps/ava-video-producer`:

```ts
import base from "$APP/playwright.motion.config.ts";

export default {
  ...base,
  testDir: "$APP/tests/e2e",
  use: { ...base.use, baseURL: "http://127.0.0.1:4193" },
};
```

Run from `apps/ava-video-producer`: `pnpm exec playwright test -c <scratch>/playwright.m11.config.mts tests/e2e/design-tokens/design-tokens.editing.spec.ts`, then the same for `design-tokens.fit.spec.ts`. While writing this spec, `--list` with this config listed the seven fit tests.

**Not run, with reason:** the font gates (no font input changes, and their import closures hold no theme file or theme module); the conversion gate and the theme parity tool (nothing drawn changes, because every resolved theme scope, `classic` and its 26 overrides included, is identical, and resolved themes are the only theme input drawing reads).

### Acceptance mapping

| Roadmap item | Proof |
| --- | --- |
| A theme that extends Classic can state one field of a text role | Tests 1a, 1b, 2, 5 |
| The two Studio themes carry `family` plus what really differs, and follow a later change to a Classic role | Trim result check against design 3; test 10 |
| Resolved `figtree-studio` and `inter-studio` deep-equal before and after, hashes unchanged | Capture comparison after the trim, 35 scopes including the four `inter-studio` overrides, recorded in the walkthrough |
| The editor's save path still writes a theme the schema accepts | Tests 7, 8, 9; the design-token save spec on port 4193 |
| A merged theme with a missing field is still rejected (in scope) | Tests 3, 4, 6; root rule tests 1d, 1e |
| Theme schema and resolution tests, Studio admission test, design-token specs run individually (readiness) | Focused tests, the guard list, the end-to-end row |

## Staged order

1. Copy the evidence and run the start capture.
2. Add tests 1a to 1e and 2 to 9. The red ones fail for the reasons in the table; 1d, 1e, 8 and 9 pass.
3. Thread `isComplete` and update the docstrings (design 1). Every test from step 2 passes. Capture after the schema change: `0 differ`.
4. Add test 10: red.
5. Trim both Studio files with the rule of design 3. Test 10 passes. Capture after the trim: `0 differ`. Check the trim table.
6. Docs.
7. Verification table, then the reviews the controller brief requires.

Step 3 must land before step 5: the trimmed files are refused by today's schema, and `BUILT_IN_VIDEO_THEMES` parses them when its module loads, so every test that imports the built-in library would fail.

## Decisions

| ID | Decision | Alternatives | Chosen, and why |
| --- | --- | --- | --- |
| M11-D1 | Which composite kinds the relaxation covers | `typeStyle` only / every kind | Every kind (the spec writer's recommendation, approved by the coordinator). The merge and the post-merge check are already per field for all of them, and one rule is simpler to document. Only `paint`, `elevation`, `sketchProfile`, `cameraPreset` and `range` are affected besides `typeStyle` |
| M11-D2 | Where the rule lives | Thread `isComplete` into `_compositeSchema` / build a second composite schema / change `COMPOSITE_TOKEN_FIELDS` | Thread `isComplete`. It is the flag the schema already uses for whole tokens; the catalog is out of scope |
| M11-D3 | Post-merge completeness | New check / the existing `Missing` issues | Existing. Traced and prototyped; only tests are added |
| M11-D4 | The editor's theme writer | Leave it (edited roles saved whole) / save only changed fields of a composite / prune fields equal to the layers below at save time | Leave it. It is `develop` behaviour pinned by an existing test, it satisfies the roadmap's save criterion, and either alternative changes what **Reset**, override counts and save-replaces-whole mean. Cost: a role edited in the editor stops following its parent for that role. Recorded as a follow-up candidate |
| M11-D5 | Trim comparison | Raw values against the merged layers below / resolved values / Classic alone | Raw against the merged layers below (overrides against the theme layer). Raw equality makes the merged patch identical, which is what resolution reads; resolved equality could drop a field whose reference differs but resolves equal today, and would then stop following its own reference |
| M11-D6 | Durable proof | Committed hash or resolved snapshot test / one-off capture plus a behavioural guard | One-off capture plus test 10. A snapshot would fail on every legitimate theme or resolver change and restates data rather than behaviour (`docs/rules/testing.md`). Test 10 fails exactly when a Studio theme freezes a `classic` size, weight or colour |
| M11-D7 | Font gates | Rerun / do not rerun | Rerun once at the final head as cheap confirmation, as the coordinator decided. The roadmap requires it only when a font asset, metric record, manifest or generator changes, and none does: their import closures contain no theme file or theme module, so a theme edit cannot change their result. Report that no font input changed |
| M11-D8 | A reason code for missing fields | Add `missing-field` and switch on it / none | None. Missing fields are not capability issues, M4's path rule already gives a missing weight the weight card and its verified fixes, and `describeRowIssue` wording (W21) is out of scope |
| M11-D9 | JSON Schema | Keep `required` in the served schema / let it follow the sparse schema | Follow. The served schema is the sparse document schema; keeping `required` would make generators restate fields again. A doc sentence states the root rule it cannot express |
| M11-D10 | Empty composite `{}` | Refuse / accept | Accept. It merges as nothing; refusing it adds code for no reader |
| M11-D11 | New end-to-end test for a Studio text role save | Add one / Node tests plus the existing save spec | Node tests 7 to 9, which call the editor's own draft and save functions, plus the existing save spec on port 4193. No writer code changes, and editing a text role field through the UI has no existing helper |
| M11-D12 | Classic parity | Theme parity tool / capture comparison | Capture comparison: `classic` and its 26 override scopes resolve identically with identical hashes, and nothing drawn reads anything else from a theme |
| M11-D13 | Studio paragraph in `docs/video-theme.md` | Edit only what the trim changes / also add the missing fourth override | Also add it. The paragraph describes the overrides M11 rewrites, and it lists three of four |

## Out of scope

`classic`'s values and overrides; the token catalog, including `COMPOSITE_TOKEN_FIELDS` and its doc comment; `TokenRows.describeRowIssue` wording (W21); the picker's `admittedFontIds` (W22); the storyboard schema refinement, stage preflight and scene layouts (M5); the `avandar` and `starter` themes and the `avandar` generator; making the editor save sparse roles (M11-D4); a reason code for missing fields (M11-D8); the theme store re-checking themes that extend a saved theme.

## Risks and known unknowns

- **Evidence in a scratch folder.** The baseline lives in a session scratch folder. Step 1 copies it before anything else; if it is gone, recreate it with `capture.mts` from a checkout of `718834cc8` and record that.
- **Errors move from parse time to resolve time.** A sparse composite over a parent's reference is now refused when resolved, with one `Missing` issue per field, instead of when parsed, with one union error at the role path. Every entry point resolves before use, and the new messages are more precise.
- **Children of a saved theme.** The store resolves the theme being saved and its overrides, not themes that extend it. A child with a one-field role breaks at its next resolve if its parent later replaces that role with a reference. This already holds for any token a child references, and is not fixed here.
- **Stale local previews.** Storyboard preview fingerprints hash the built-in theme files, so previews made before the trim must be regenerated, as after any source edit.
- **One changed-on-disk notice.** A viewer with an unsaved draft of `figtree-studio` or `inter-studio` in browser storage sees the changed-on-disk notice once after the trim, because the file text changed. Keeping the edits is safe: the theme they apply to resolves exactly as before.
- **Docs merge with M5.** M5 runs in parallel and may edit `docs/video-theme.md`; the edits here touch other paragraphs.
- **W16.** The fit spec's known stale lines may fail one end-to-end test; report it as known, as M4 did.

## Size estimate

From the prototype and the simulated trim.

| Area | Lines |
| --- | --- |
| `VideoThemeSchemas.ts` | about +12 (one parameter threaded through three functions, docstrings) |
| Studio themes | -350 (`figtree-studio` 374 to 208, `inter-studio` 458 to 274) |
| Tests | about +230 (tests 1 to 10, one new file) |
| Docs | about +15 in `docs/video-theme.md` and `docs/theme-coverage/README.md` |

This spec, the plan and the walkthrough are added under the repository's `docs/`. The measured change is reported at the end of the milestone.

## Files expected to change

- **Edited, source:** `src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.ts`.
- **Edited, data:** `themes/figtree-studio.theme.json`, `themes/inter-studio.theme.json`.
- **Edited, tests:** `src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts`, `src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts`, `scripts/showcase/createThemeStore/createThemeStore.test.ts`, `src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts`.
- **Added, tests:** `src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts`.
- **Edited, docs:** `docs/video-theme.md`, `docs/theme-coverage/README.md`.

No file outside `apps/ava-video-producer` changes except this spec and the milestone's plan and walkthrough under the repository's `docs/`.

## Checks run while writing this spec

- Recounted the Studio themes' fields against `classic` and the overrides against the theme layer with a read-only script (tables above).
- Simulated the trim on copies of the files outside the repository and resolved a library of the trimmed documents without the schema: all 35 recorded scopes deep-equal, hashes equal.
- Prototyped design 1 on a copy of `VideoThemeSchemas.ts` outside the repository: today's schema refuses the trimmed files; the prototype accepts them and all five built-in files, refuses a root theme with a one-field text role (through both document schemas) or a one-field camera preset, accepts a one-field patch, and lets the sparse-over-reference child parse and then fail to resolve with four `Missing` issues. The served JSON Schema went from 365 `required` lists to 223.
- Prototyped test 10 against the original and the trimmed files: 146 of 147 checked fields frozen per Studio theme before, 0 after.
- Traced the font gates' import closures with an `esbuild` metafile: no theme file or theme module.
- Listed the design-token fit spec through the port 4193 config override.
- Searched producer tests for any expectation that a sparse composite is refused, and every reader of the raw Studio documents: none found beyond `extends` checks.
- No repository file was edited other than this spec; no suite or end-to-end test was run.
