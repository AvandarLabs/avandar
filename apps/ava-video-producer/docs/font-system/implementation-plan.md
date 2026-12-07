# Video Producer Font System Implementation Plan

> **For agentic workers:** Use the Superpowers executing-plans or subagent-driven-development skill for implementation, with super-wrapper routing and GPT agents only. Checkboxes track future work.

**Goal:** Let a producer select Figtree, Inter or JetBrains Mono in a video theme and rely on the same text layout during authoring, playback and export.

**Architecture:** Generate immutable metrics from the exact bundled font bytes. A pure TypeScript library measures a run and fits text into a slot. Renderers and content validation consume the same layout. A separate browser service loads font assets, and the film identifies the fonts required by each nested theme scope.

**Tech stack:** TypeScript, React, Zod, Remotion, Node's test runner, pinned fontTools with WOFF2 support, headless Chrome.

**Spec:** [Generic fonts and text metrics](spec.md), revision of 2026-11-22. Paths and commands below start in `apps/ava-video-producer/` unless explicitly marked repository root.

## Global constraints

- Preserve classic pixel comparisons and byte-identical markup, including existing baseline transformations. Capture before changing any rendering or font loading. Keep reference and comparison environments identical.
- Retain the current system-font prerequisites for legacy roles. Give curated assets separate identities. Keep real product UI inside the reenactment theme boundary.
- Admit Figtree first, then Inter and JetBrains Mono. Bundle normal weights 400, 500, 600 and 700. Fix Inter optical size at 14. Keep all font loading local.
- Fixed stock sizes, copy, cue times and reading holds are authored content. Stage fitting may use its existing size ladder. Preserve stable geometry across frames.
- Use the producer licence guard for executable commands. Keep builds and tests serial within the worktree. Use headless browsers, render concurrency 1 and individual E2E tests with a local maximum of 45 seconds.
- New code follows the repository TypeScript and testing rules. Keep generated artifacts reproducible, code documented, and ignored reference frames, intermediate renders and private projects out of commits.

## Review focus

| Condition | Expected behavior | Task |
| --- | --- | --- |
| A saved pre-theme film or color-only edit resolves legacy Figtree | Original face, old geometry and identical markup | 1, 4 |
| A decomposed Latin character crosses a word or highlight boundary | Correct normalized width, original UTF-16 range and complete grapheme | 3, 6 |
| A font asset finishes loading after the user has picked another font | Only the current valid revision can acknowledge or enable download | 9, 11 |
| A nested stock override selects a different weight while the film-level theme is identical | Selected bytes get staged and the delivery signature changes | 8, 9 |
| A caption appears over a constrained product stage | Validation and drawing agree on the tallest cue and the available stage height | 7 |

## File and dependency map

| Owner | Main files | Dependency |
| --- | --- | --- |
| Compatibility | Existing stock width/wrap and stage layout utilities, new `src/textMetrics/compatibility/` | Capture first |
| Font assets | New `scripts/fonts/`, `src/textMetrics/data/`, existing `public/fonts/` | Exact emitted bytes feed measurement and loading |
| Layout | New `src/textMetrics/`, existing registry, theme resolver and token catalog | Shared by both TypeScript runtimes |
| Consumers | Stock contracts, presets, primitives, scene layout and storyboard validation | All call pure slot functions with resolved roles |
| Hosts | Film construction, snapshot resolution, staging, fonts, player messaging, editor and delivery | Use content revision, theme hash and scoped font signature |
| Admission | Chrome oracle, existing Atlas guards, two new theme documents | Publish picker choices to users only after admission |

Tasks below are ordered for a single worktree. The reviewed spec and this plan currently live in the working tree. Include both documents by explicit path in the first feature-branch handoff commit so a fresh checkout receives both. Each names its principal files and the tests that prove its behavior. Finish each checkbox cycle before moving to the next. Keep asset/role support internal until Task 12 exposes admitted themes and options.

**Focused test command.** The producer's `pnpm test` builds product components and appends all discovered files to the Node runner. For a single named test file use this shell function from the app after `pnpm component:build` with the workspace dependencies installed. This preserves the licence check and the YAML loader. In each task, run its indicated test with `focus` first after adding the regression, then after the implementation. A missing new module is an acceptable first failure. Record the behavior that failed before counting a passing rerun.

```sh
focus() {
  node --import tsx scripts/requireLicense.ts &&
    node --import tsx --import ./scripts/yaml/registerYaml.ts --test "$@"
}
```

For each implementation task, stage its explicit paths on the feature branch and use the listed commit subject after passing the required checks. Run the producer test suite, typecheck and repository lint per project workflow. Keep individual E2E and full Atlas comparisons in the designated gates. Retain the baseline when resuming after interruption.

## Task 1. Establish the classic reference and isolate compatibility formulas

**Files.** Change `src/stock/text/getConservativeWidthFromText.ts`, `src/stock/primitives/FitText/wrapTextToLines.ts` and `src/scenes/layout/textLayout.ts`. Create `src/textMetrics/compatibility/ClassicTextMetrics.ts` and its adjacent test. Keep the public functions as delegates.

- [ ] Before edits run `pnpm theme:parity capture --theme classic --all` and `pnpm theme:parity compare --theme classic --all`. Run `focus src/stock/__tests__/legacy-authored-contracts-preserve-rendering.integration.test.ts`. Record baseline revision, browser binary/version, OS, local Arial/Courier identities and results under ignored output. Preserve any prior reference directory before capture.
- [ ] Probe stock, product, main and showcase entry points in the same browser used for comparisons. Record painted font identity on representative glyphs, including arrows, via Chrome platform-font inspection and screenshots. Distinguish the producer caption from the product DOM. A missing classic product face is a host-specific baseline to preserve. Diagnose discrepancies on this checkout before relying on its frames.
- [ ] Add and run `focus src/textMetrics/compatibility/ClassicTextMetrics.test.ts`. For existing single-object arguments assert `width({text:"→", mono:true, fontSize:16}) === 10` and `width({text:"界", fontSize:16}) === 18`. Compare all 95 ASCII entries to the pre-change reference. Exercise legacy class floors, grapheme splits, empty paragraphs, fixed step validation and the stage 1.22 line-height rule.
- [ ] Move calculations intact. Keep separate compatibility methods for conservative width, stock wrap and stage units. Preserve the existing typed wrappers, CSS/SVG shape, coordinate rounding and throws. Keep frozen classic positions for other consumers until their migration.
- [ ] Rerun the focused, existing FitText wrapping and markup tests. Compare the 17 base classic parity targets with `pnpm theme:parity compare --theme classic` for a fast feedback cycle. Commit `refactor(video): isolate classic text measurement`.

## Task 2. Produce reproducible assets and metric records

**Files.** Create `scripts/fonts/generateMetrics.py`, `scripts/fonts/sources.json`, a pinned generator dependency lock, `scripts/fonts/generateFontAssets.ts`, `scripts/fonts/generateFontAssets.test.ts`, per-family files under `public/fonts/`, and `src/textMetrics/data/<fontId>/<instanceId>.json`. Wire guarded maintenance commands through `package.json` and `scripts/runProducerCommand/`.

- [ ] Add a fixture-driven generation test and run `focus scripts/fonts/generateFontAssets.test.ts`. Assert equality of both SHA-256 outputs from two clean builds. Flip one emitted byte and expect verification to fail. Drop U+2192 from a required subset and expect a named asset/code-point failure.
- [ ] Pin the exact upstream revision, original digest and licence for each family before generating. Store the curated repertoire as a versioned list derived from the specified Latin/symbol set and supported catalog text. Distinguish legacy-only Unicode stress inputs. Preserve copyright notices and reserved-name obligations with each emitted asset. Read source font inputs locally for regeneration and document how to obtain those exact inputs separately.
- [ ] Generate Figtree, Inter and JetBrains Mono, four static instances apiece. Fix non-weight axes, timestamps, compression environment and glyph order. Inspect the emitted WOFF2 for cmap, glyph id, advance, outline bounds, units per em, OS/2 and hhea metrics, numeric substitutions, coverage, instance metadata and digests. Prefer OS/2 when USE_TYPO_METRICS is set. Derive missing cap/x heights from H/x. Reject incomplete records. Record file and canonical metric digests in a separate manifest to avoid a self-hash.
- [ ] Verify `pnpm fonts:generate` writes deterministic output and `pnpm fonts:verify` exits nonzero on drift without updating files. Run focused tests and compare two generations. If a required symbol is missing from the source, evaluate the spec's pinned symbol fallback before admitting the family. Commit `feat(video): generate curated font assets and metrics`.

## Task 3. Build the pure text-measurement and wrapping API

**Files.** Create `src/textMetrics/textMetrics.types.ts`, `getTextRunFromText.ts`, `getTextBoundsFromRun.ts`, `getTextLayoutFromText.ts`, `getFittedTextLayoutFromText.ts` and `textMetrics.test.ts` in that directory. Use readonly object arguments. Keep font record lookup separate from calculations.

**Interfaces.** `getTextRunFromText({text,style}): Result<TextRun>`, `getTextBoundsFromRun({run,anchor,baseline}): TextBounds`, `getTextLayoutFromText({text,style,constraints}): Result<TextLayout>`, `getFittedTextLayoutFromText({text,style,constraints,sizes}): Result<TextLayout>`. Use a discriminated success value or list of issues. A style identifies the profile, instance, size, line height, tracking in pixels and figure mode. Each grapheme carries original start/end, x, advance and ink bounds. Layout holds the chosen size, original ranges, lines, baselines and block bounds.

- [ ] Write and run `focus src/textMetrics/textMetrics.test.ts`. With an invented 1000-unit face where A advances 600, at 20 px with 2 px tracking assert `advance("AA") === 26`. Give A a negative left bearing and assert its start-anchored ink extends left of zero. For ascent 15, descent 5 and line height 24 assert first baseline 17. For decomposed é assert original range [0,2] and the precomposed width.
- [ ] Calculate advances and signed ink unions, apply anchor translation and tracking between graphemes, round conservative bounds outward once to 1/64 px. Treat space-only and empty runs explicitly. Normalize generic Latin text to NFC with original offsets. Reject unsupported glyphs, unresolved marks, bidi/complex sequences and unadmitted features with structured diagnostics. Test negative tracking and both digit modes.
- [ ] Implement word wrapping, explicit newlines, normalization and whole-grapheme oversized-token splits. Expand code tabs to four-space stops in line coordinates and recompute at wrapped line starts. Generic fit uses width and height including ink and maximum lines, reports overlap, and tries allowed sizes largest first. Keep the existing fixed-size set and line limits at the stock adapter. Test exactly-on-boundary and just-over cases and nonfinite/invalid dimensions.
- [ ] Add `getTextEnvelopeFromStyles({text,styles,constraints})` returning worst required bounds and per-style failures across only the supplied styles. Cache successful deterministic calculations with bounded eviction keyed by full inputs, asset/metric identity and algorithm version. Assert an altered style or wrap policy produces its own result. Rerun focused test. Commit `feat(video): measure and fit deterministic text runs`.

## Task 4. Resolve theme font roles and render the selected instance

**Files.** Extend `src/videoTheme/videoFontRegistry/VideoFonts.ts`, its registry JSON, `src/videoTheme/tokenCatalog/TokenDefinitions.ts`, `src/videoTheme/videoTheme.types.ts`, `finishTypeStyleFromFields.ts` under the existing token-tier resolver, and `makeResolvedVideoThemeFromLibrary.ts`. Create `src/textMetrics/theme/getTextStyleFromTypeStyle.ts` and its test. Preserve public registry helpers for current callers.

- [ ] Run the new adapter test red. Assert an old Figtree stage role with an edited size still uses classic geometry. For a graphic role with `figtreeStudio` and 600 assert it resolves the 600 asset; a 650 request yields an issue at the role token path. Assert one scoped override changes only its intended role. Test an undefined snapshot and persisted legacy stacks.
- [ ] Implement `getTextStyleFromTypeStyle({role,sizePx,defaultLineHeight}): Result<TextStyle>`. Preserve old ids, stack round-trips and surface eligibility. Curated ids are `figtreeStudio`, `inter`, `jetbrainsMono`. Resolve the actual drawn size, optional numeric variant and em tracking at that size. Add named atomic primary/code entries for studio themes. Emit curated aliases/features through one presentation adapter shared by HTML and SVG; disable kerning, contextual/standard ligatures, synthesis and optical sizing. Keep classic output exact.
- [ ] Derive schema choices and capability checks from registry instances; reject unsupported weight/style/figure mode on measured stage and graphic roles with actionable errors. For mono digits prove inherent equal advances; require an admitted tabular substitution otherwise. Keep product sync stack mapping valid. Exercise token JSON schema and atom/role override precedence, including save/load of custom documents.
- [ ] Run `focus src/textMetrics/theme/getTextStyleFromTypeStyle.test.ts` and existing resolver/snapshot suites. Commit `feat(video): resolve measured typography from theme roles`.

## Task 5. Verify the measured instances independently in Chrome

**Files.** Create `scripts/fonts/fontOracle.integration.test.ts` and browser fixture under `scripts/fonts/fixtures/`. Use the actual local assets, browser version and headless rendering settings from Task 1.

- [ ] Run `focus scripts/fonts/fontOracle.integration.test.ts` with an intentionally wrong test-only digit advance and a substituted font. Require a failure identifying the string, instance, feature, size, expected geometry and browser observation. Remove the injected defect for the passing run. Use independent browser measurements as expected values.
- [ ] Verify actual platform font for each sample. Compare Canvas measureText and actualBoundingBox edges, SVG getComputedTextLength, HTML/SVG anchors and baselines. Use raster ink extents for features Canvas cannot express. Cover the repertoire, all 12 instances, normal/tabular digits, long runs, known kerning/ligature pairs, punctuation, signed tracking, fixture strings and captions, at label and large display sizes. Include unsupported inputs with expected pre-paint failures.
- [ ] Assert zero-tracking advance error ≤ max(0.1 px, 0.001 × measured width), fractional ink-edge tolerance 1/64 px and at most one device pixel for raster antialiasing after outward rounding. Check full tracked runs, anchored endpoints and baseline placement against the contract. Adjust emitted presentation or placement for trailing spacing and native line-box differences. Investigate failures per family before enabling it. Commit `test(video): verify text geometry against Chrome`.

## Task 6. Make stock slots and preflight share layout

**Files.** Migrate `src/stock/primitives/FitText/`, `LabelSlots/` beside it, `src/stock/presets/legacy/createLabelSchema.ts`, `legacyTextRules.ts`, special-case schemas, `src/stock/contracts/{parseStockInput,stockRequestSchema}/`, `src/stock/registry/stockContracts.ts` and preset-local layout functions. Add `src/stock/contracts/stockTextLayout.test.ts`.

- [ ] Write and run `focus src/stock/contracts/stockTextLayout.test.ts`. Supply a boundary string that passes in one real curated style and fails in another at identical width. Assert structural parse succeeds for both and preflight and drawing identify the same slot or draw identical lines. Omitted input expands to the independent default; malformed, partial and overlength supplied input still fails structurally.

> Superseded: presets no longer declare slots. See [Stock text fit](paint-measured-conversion.md).

- [ ] Give each preset a pure slot producer `getSlots({input,theme,canvas}): readonly TextSlot[]` keyed by stable item/field/slot ids. Each slot specifies text, resolved role, actual size, wrap policy and local bounds. Extract existing authored geometry expressions into preset-local functions used by preflight and drawing, including repeated rows and conditional branches. Use the 960 × 600 stock viewBox. Keep maxima for reveals, with frame-local positions derived from the stored layout. Represent text-free items explicitly.
- [ ] Move all 53 geometric schema checks to these contracts as a coordinated cutover with the combined validator. Include WordReveal, MetricCounter, CodeFocus and the traversal renderer check. Preserve classic thresholds and rule-description precision. Keep `tests/fixtures/legacyTextBudgets.json` as the compatibility reference. Expose structural-only parsing internally; preserve existing public standalone validation behavior by resolving the default classic scope when none is supplied. Theme-aware callers enter through the combined API with the effective theme.
- [ ] Implement `getTextFitReportFromContent({item,theme,revision}): TextFitReport` with layouts keyed by slot and issues carrying item, field, role, font, required/available bounds or coverage failure. Feed already-computed layouts to FitText and LabelSlots or call the identical pure function. Preserve LabelSlots normalization and splitting, line count, size and aria text. Migrate direct wraps, decision fork labels, grid cells, citation underlines and traversal summaries.
- [ ] Complete preset batches by existing families (original/legacy, geospatial, then the remaining registered families). For each batch exercise all default and non-default fixtures, with supported, invalid and legacy-only cases classified in the test; fix one family at a time. Audit every direct and indirect FitText/LabelSlots use and raw positioned text against its declared boundary. Require runtime and registry coverage for each migrated family before removing its old geometry refinement. Do not remove a preset’s old public classic check until standalone callers use the combined validator. Pass the new structural parse directly to themed callers, so no implicit classic check runs before their own fit. Keep the registry usable from Node without importing React renderers.
- [ ] Migrate ProseMeasurementLedger glyph positions and UtteranceToModelDraft phrase offsets from the full run, preserving original UTF-16 ranges, fragment order and fixed authored sizes. In `src/stock/graphics-code/TerminalType/TerminalPrompt.tsx` measure the visible prefix; use painted/anchored geometry for highlights, carets, pills, connectors and masks. Test prefix widths and highlights over spaces and normalized characters. Preserve baseline offsets in compatibility mode.
- [ ] Update `tests/helpers/SvgPaintAssertions/SvgTextWidth/SvgTextWidth.ts` and direct test consumers to use each element’s resolved style. Keep Task 5 independent. Run the focused stock, legacy markup and migrated-family tests; compare classic frames after each batch. Commit independently green families with `refactor(video): migrate <family> text slots` and the combined contract with `feat(video): validate stock text in its scoped theme`.

## Task 7. Use theme-aware geometry for stage scenes and captions

**Files.** Migrate `src/scenes/layout/{textLayout,captionLayout,graphLayout}.ts`, `src/scenes/CaptionOverlay.tsx`, stage scene call sites, `src/storyboard/StoryFilm/StoryFilmShared/StoryFilmShared.ts` and validators in `src/storyboard/schema/storyboardSchema/validateStoryboard/`. Add `src/scenes/layout/themedCaptionGeometry.test.ts`.

- [ ] Write and run `focus src/scenes/layout/themedCaptionGeometry.test.ts`. Assert zero cues reserve 0; otherwise band equals max(160, all required cue bands). Put a long cue after a short one and change tracking, scale, border and bottom override. Assert the Node validator, StoryFilm safe area and overlay use exactly the same tallest band, box heights and explicit lines. Exercise product and continuity shots and captions-off behavior.
- [ ] Pass resolved caption style, effective size/bottom, canvas dimensions, scaled border and options to a single geometry function at both reservation and drawing. Use the role baseline/ink calculations and current allowed size ladder for generic text. Thread the same context into storyboard dimension and shot validators after resolving scoped theme and render options. Split any earlier theme-blind geometric refinement from structural storyboard parsing while maintaining classic validation for callers that omit a theme.
- [ ] Replace stage width/height estimates for media/graph pills, flow/graph node text, headings, typography, bar columns, lockup wordmark and metric stacks with the shared API. Inspect all callers of TextLayout, including private helpers. Size counters for the full formatted range, signs, separators, units, decimal precision and intermediate digit widths. Test a proportional intermediate wider than both endpoints and cap-centered pills versus descender-inclusive text.
- [ ] Use the same stage adapter for video-owned CSS roles in fixed compositions, title cards, helper players and scene shells. Keep authored cue/reveal timing and the reenactment boundary. Run focused stage layout and storyboard suites and compare classic parity. Commit `feat(video): fit stage text and reserve themed captions`.

## Task 8. Derive film dependencies from nested theme scopes

**Files.** Extend `src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.ts`, `VideoThemeHashes/VideoThemeHashes.ts` under the theme directory, `src/showcase/showcase.types.ts` and `scripts/showcase/getDeliveryThemeFromFilm/getDeliveryThemeFromFilm.ts`. Create `src/showcase/fontDependencies/getFontDependenciesFromFilm.ts` and its test.

- [ ] Run the new test red. Two films use identical top-level tokens. Change only a nested preset's font weight and assert the item theme hash still matches while the film font signature and selected asset change. Reverse registry insertion order and assert a stable signature. Change a scoped role binding while preserving the same set of files and assert a different signature.
- [ ] Implement `getFontDependenciesFromFilm(film: Film): FontDependencies` using the same effective ordered override ids as drawing, nested stock requests, themed continuity plan, caption choices, fixed films and helper roles. Return a deduplicated sorted asset list plus ordered scope/role-to-instance bindings. Include metric/asset digests, rendering features, profile and algorithm version. Reuse canonical JSON and the existing synchronous theme content hash; retain SHA-256 for file identity.
- [ ] Hash scoped role dependencies into resolved theme content. Compare an expected signature on new requests; allow older snapshots to resolve their legacy ids and undefined snapshots to resolve classic. Keep the saved document hash used for If-Match independent. Expand the delivery helper beyond `Pick<Film, "id" | "theme">` to consume the effective film. Write themeId, themeHash, optional themeDraft, film font signature and instance digests.
- [ ] Run `focus src/showcase/fontDependencies/getFontDependenciesFromFilm.test.ts` and existing snapshot/hash/delivery tests. Commit `feat(video): identify scoped font dependencies in film delivery`.

## Task 9. Deliver and load the same assets on each host

**Files.** Change `src/fonts.ts`, `src/stock-entry.tsx`, `src/avandar-entry.tsx`, `src/index.ts`, `src/showcase/render-entry.tsx`, `src/showcase/LiveFilmPlayer.tsx` and their composition roots. Update `scripts/video/stageAssets.ts`, `scripts/lib/planHelpers/fingerprintPlan.ts`, `scripts/showcase/showcaseVitePluginHelpers.ts`, `makeFontFaceCssFromRegistry/`, `bundleShowcaseFilms.ts` and `renderFilm.ts` under showcase. Add `src/textMetrics/loading/fontReadiness.test.ts`.

- [ ] Run the new test red. Request one instance twice in the same document and assert one loaded face. Simulate 404, digest mismatch, a late success for a superseded selection and retry after failure. Verify no first accepted frame uses fallback. A second document needs its own registration.
- [ ] Implement `ensureFontAssets({document,assets,urlForAsset}): Promise<void>`. Fetch local bytes, verify digest, instantiate FontFace from those bytes with exact descriptors and add the loaded face. Cache in-flight work by document and digest/instance, evict rejected entries. Retain legacy host behavior documented in Task 1. Separate generic registration from incidental imports of legacy constants. Avoid duplicate CSS and JS registration for the same alias; scope product CSS readiness separately.
- [ ] Gate Remotion through delayRender before first capture, continue on success and cancel on failure. Browser thumbnails, helper/live players and exports wait for their own document's current request. Roots install the loader explicitly; apply per-film dependencies once props and nested scope resolution are available. Exercise stock, product, main and showcase with headless platform-font checks.
- [ ] Derive exact public routes and generated CSS from the registry. Reject unregistered font paths. In isolated public directories copy all selected assets from the producer root, create subdirectories and reject storyboard-media collisions. Verify required bytes and theme files in plan/stock/export fingerprints and source-watch inputs. A changed selected WOFF2 with identical filename invalidates cached delivery. Check that an isolated staged film renders offline, and a missing required instance produces a named failure.
- [ ] Run `focus src/textMetrics/loading/fontReadiness.test.ts`, staging/fingerprint tests and bounded showcase route tests. Commit `feat(video): load verified local fonts across render hosts`.

## Task 10. Enforce the same fit report at public entry points

**Files.** Integrate the stock/stage reports in `scripts/video/validate.ts`, `scripts/video/render/runPictureRender.ts`, `scripts/motion/renderMotionRequests.ts`, `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts`, `scripts/showcase/renderFilm.ts`, `scripts/showcase/makeCaptionFilesFromRequest/makeCaptionFilesFromRequest.ts` and live rendering. Add `scripts/video/themedTextPreflight.test.ts`.

- [ ] Add a mixed fixture with valid transport fields and one overflowing nested text slot. Run `focus scripts/video/themedTextPreflight.test.ts`. Assert CLI validate, preview, export preparation and applicable caption requests report the same item, field and token path before rendering starts. Under a fitting theme each returns the same lines/band for the selected options.
- [ ] Add `getFilmTextFitReport({film,revision}): TextFitReport`. Build from the same themed plan, resolved scopes, slots and canvas as Task 8. Make validation explicit at standalone stock, storyboard and showcase boundaries, including default theme when no snapshot is present. Keep timing tied to the themed plan for SRT/VTT and transcript content tied to authored copy. Preserve unrelated semantic validators.
- [ ] Integrate the report into public request parsing and command orchestration; guard direct rendering with the same slot invariant. Verify the server independently recomputes the report and dependency identity for a supplied draft. Never accept the client's valid flag as render evidence. Rerun the focused test and existing public entry-point request tests. Commit `feat(video): preflight themed text before playback and export`.

## Task 11. Integrate font selection, fit reports and acknowledgement

**Files.** Extend `src/videoThemeEditor/controls/FontValueControl.tsx`, `src/videoThemeEditor/tokenRows/tokenRows.ts`, `src/videoThemeEditor/DraftThemeResolution/`, `src/showcase/FilmThemeMessages/FilmThemeMessages.ts`, `src/showcase/LiveFilm.tsx`, `src/continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState.ts` and associated gallery/editor controls. Add `src/videoThemeEditor/fontFitStatus.test.ts`.

- [ ] Write and run `focus src/videoThemeEditor/fontFitStatus.test.ts`. Draft A succeeds after draft B with overflow. Assert B's diagnostic stays visible, the previous frame is labeled stale, and download stays disabled. Fix B. Require matching request revision, theme hash, film font signature, successful fit and actual font readiness before download enables.
- [ ] Derive picker entries from admitted registry families, exact weights and role features. Label the classic Figtree and measured Figtree distinctly. Primary/code rows edit atomic values at the selected scope. Show scope and use existing row errors for unsupported style combinations. Preserve custom overrides, draft reloading, built-in save-as behavior and local storage file-conflict handling.
- [ ] Show the current item first. Include the offending field, slot, face and required versus available space, or unsupported code point. Keep a background catalog report keyed by draft revision with checked, pending and failed fixture counts. Cancel or ignore superseded work, remove stale jobs and preserve responsive controls. Capability-invalid themes cannot save; content-fit errors warn on save and block affected previews/exports. Test both paths.
- [ ] Exercise a real editor flow selecting a measured face, observing overflow, correcting it and exporting the current unsaved draft, then compare delivery with the acknowledged identity. Use a single headless test in the existing `tests/e2e/design-tokens/design-tokens.spec.ts`. With the showcase serving on port 4183, run `pnpm exec playwright test --config playwright.motion.config.ts design-tokens.spec.ts -g "font draft"` and require one passing test. Use admitted test theme data until Task 12 opens the production picker. Follow the local timeout policy and keep long serial render validation in host integration gates. Commit `feat(video): show font fit issues and gate draft exports`.

## Task 12. Admit the studio themes and verify the Atlas

**Files.** Create `themes/figtree-studio.theme.json` and `themes/inter-studio.theme.json`, register built-ins in `src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments.ts`, and enable the admitted picker choices. Extend `tests/helpers/SentinelVideoTheme/`, `src/__tests__/`, `scripts/videoTheme/themeLiterals/`, the reader audit, `src/videoTheme/TextContrast/TextContrast.test.ts`, the scoped checks in repository-root `eslint/video-theme-restrictions.js`, and `docs/video-theme.md`, `docs/theme-coverage/README.md`, and `public/fonts/README.md`.

- [ ] Add and run `focus src/videoTheme/builtInVideoThemes/studioFontAdmission.test.ts` before registration and again after it. Resolve all graphic and stage roles including fitted/measurement roles, stage helpers, fixed films and nested scopes. Assert primary is the corresponding studio face, code uses JetBrains Mono, numeric roles choose a supported tabular mode, and light/dark text roles meet existing contrast checks.
- [ ] Build sparse studio themes and extend sentinel tests with admitted, distinguishable faces/weights. Exercise raw text, measured sentence positions, fitted slots and vertical geometry. Expand literal and reader guards for duplicate width estimates, hard-coded face/features and unconsumed tokens while retaining authored fixed sizes. Verify the existing slowest-tempo tests at 0.8 and CSS-variable isolation.
- [ ] Generate per-theme fixture outcomes for every registered stock motion, composition/sample film, scene, fixed film and helper. Start with the 170/36/70 inventory and reconcile against current catalogs. For valid content, require a fit and check actual drawing. For deliberately invalid content, require the intended reason. Fix new failures in the applicable studio role, generic geometry or scoped override and rerun that item. Keep classic references and authored default copy intact. Record and visually inspect contact sheets plus full-size risky frames under ignored output.
- [ ] Run `pnpm fonts:verify`, the Chrome oracle, `pnpm typecheck`, `pnpm test`, repository-root `pnpm lint` and `pnpm theme:parity compare --theme classic --all` sequentially in their proper directories. Require zero unexplained classic pixels and exact legacy markup. Verify the inspected editor/export flow and direct stock/product renders, including missing-asset and nested-only draft cases. Record actual byte sizes, fixture counts, render fonts and failures. All release assertions require observed results.
- [ ] Document the generator inputs/commands, supported weights/features/code points, compatibility behavior, author diagnostics, and acceptance results. Commit `feat(video): admit studio typography across the Motion Atlas`. Further curated admissions proceed individually in spec order, starting with Geist. Runtime uploads, arbitrary axes and broader script shaping are subsequent design work.

## Completion evidence

The implementation handoff is complete when each task has its passing behavior test and the final review can trace a selected font from theme token through layout, actual loaded face and delivered file. Keep the original classic capture, comparison output, Chrome measurements, per-fixture report, host font identities, and a representative unsaved-draft delivery together in ignored evidence output. If a gate fails, record its asset, role, item and input, fix the owner task, then rerun the failed gate and the affected integration path.
