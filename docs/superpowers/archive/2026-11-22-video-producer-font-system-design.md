# Generic fonts and text metrics

> **Historical record, not current instructions.** This is the video producer font system
> design as proposed on 2026-11-22. One paragraph and one table row were later updated
> for paint-measured text fit, on 2026-12-04 and 2026-12-07. It was moved here from
> `apps/ava-video-producer/docs/font-system/spec.md` on 2026-12-09. The shipped system
> differs: stock presets do not declare text slots, and some names below, such as
> `renderTextFit`, do not exist. For current behaviour read
> [stock text fit](../../../apps/ava-video-producer/docs/font-system/paint-measured-conversion.md),
> [font assets](../../../apps/ava-video-producer/docs/font-system/font-assets.md) and
> [video themes](../../../apps/ava-video-producer/docs/video-theme.md).

Status: self-reviewed design proposal, revised 2026-11-22 after rebase. No implementation or implementation plan is included. Pablo has requested the outcome and delegated sensible technical defaults; the choices below are design recommendations, not recorded approval to build.

## Purpose and scope

The video producer needs typography with more character than Arial and Courier New without sacrificing reproducible layout. A theme-selected face must drive both the pixels and the distances used by stock motions, compositions, scenes, captions, and helpers. Figtree is required; Inter and JetBrains Mono follow in the first curated release. Every Atlas item is in scope, including raw positioned text and measured sentence animations, not only fitted labels.

Success means an author can select a supported face, see useful fit diagnostics before playback or export, and obtain the same layout in the live player and delivered film. Existing classic frames and serialized markup remain unchanged. Font changes must not silently shorten copy, shrink fixed stock sizes, move cue times, or introduce network-dependent rendering.

Dynamic fonts, uploads, arbitrary axes, full non-Latin shaping, emoji typography, italic styles, and automatic art direction are later work. Product reenactments retain actual product typography inside their existing boundary. Video-owned captions and surrounding graphics remain themed. This does not add arbitrary brand controls to product films.

## Evidence and present architecture

Short source paths are relative to `apps/ava-video-producer/`. The supplied `font-support-investigation/findings.md` and `architecture/video-producer-architecture.md` in the earlier Downloads evidence package are the primary investigation; its experiments were not repeated. Current source inspection confirms these relevant contracts:

| Source | Consequence |
| --- | --- |
| `apps/ava-video-producer/src/stock/text/getConservativeWidthFromText.ts` | Arial ASCII advances and a Courier rule are shared by layout and many tests. The investigation reproduced all 95 Arial entries from regular/bold font files. |
| `apps/ava-video-producer/src/stock/primitives/FitText/` | FitText draws the data role's weight and tracking but wraps with Arial estimates plus character-class floors. Reproducing just the table is insufficient for parity. |
| `apps/ava-video-producer/src/scenes/layout/textLayout.ts` | Stage sizing uses independent `textUnits` and fixed line-height estimates. It cannot merely become a call to the new width function without changing classic. |
| `apps/ava-video-producer/src/scenes/layout/captionLayout.ts` | Caption reservation runs without a theme today. Drawing and reservation must receive the same resolved style and border. |
| `apps/ava-video-producer/src/videoTheme/` | Atomic font ids resolve into semantic roles and CSS stacks. A boolean `measured` rule limits graphics. Canonical resolved content determines the preview/export hash. |
| `apps/ava-video-producer/src/fonts.ts` | Bundled loading is currently reached through incidental composition imports. Stock does not load fonts; product-film Figtree loading is unverified. |
| `apps/ava-video-producer/docs/video-theme.md` and `docs/theme-coverage/` | Existing sentinel, literal, reader, tempo, stylesheet, and pixel parity guards are mandatory. Theme overrides and unsaved drafts already travel to exports. |

Investigation counts are a scope baseline, not newly measured totals: 170 stock motions, 36 compositions/sample films, 70 helper previews, 366 FitText uses, 318 LabelSlots uses, 53 schema budgets, two measured sentence layouts, and roughly 22 direct test consumers. The corpus includes unsupported scripts and emoji in stress tests. The measured Figtree digits averaged about 15% wider than Arial digits at weight 400. Include fixed-width counter fixtures with separators and signs in the first admission. The current 1.1 em fallback is an estimate, not a universal font bound.

## Approaches and recommendation

| Approach | Benefits | Costs and limits |
| --- | --- | --- |
| A. A maximum-width table across all allowed fonts | Theme-independent schemas and little caller plumbing. | Wastes room in narrow faces, widens existing layouts, and makes adding a font invalidate unrelated content. Investigation: five-face envelope grows digit budgets about 21%. It cannot provide accurate sentence positions. |
| B. Generated per-font metrics with theme-aware validation | Pure Node/browser calculations, versioned assets, exact instance selection, useful diagnostics, and no font network at render time. | Requires shared layout validation and migration of all consumers. Simple tables require a deliberately restricted text-rendering contract. |
| C. Pinned runtime shaping engine and local font binaries | A route to advanced typography, arbitrary fonts, and complex scripts. | More runtime weight, shaping integration, and testing than the curated Latin requirement needs. Still needs loading and content validation. |

Recommend B. Use an optional envelope operation for authors who explicitly target a set of themes, never a global worst-case envelope as the default. Reserve a future shaper behind the same run/layout API. Do not implement C's infrastructure now.

## Architecture and ownership

Create one DOM-free subsystem at `apps/ava-video-producer/src/textMetrics/`. It owns metrics selection, segmentation policy, advances, bounds, wraps, vertical geometry, and compatibility algorithms. No renderer or schema owns a glyph-width table or duplicates character-class estimates.

Keep the family registry at `src/videoTheme/videoFontRegistry/` within the app. It owns display labels, family ids, supported instances, CSS descriptors, asset references, licences, and metrics references. The textMetrics package consumes immutable metric records without importing React, Remotion, theme providers, filesystem APIs, or browser APIs. A theme adapter converts resolved roles to text styles. A separate host loader handles font readiness.

Proposed storage:

| App-relative location | Content |
| --- | --- |
| `src/textMetrics/data/<font-id>/<instance-id>.json` | Generated metrics for exactly one emitted font instance. |
| `src/textMetrics/compatibility/` | Frozen legacy Arial/Courier widths, FitText floors, stage estimates, and existing rounding policies. These are explicitly compatibility behavior. |
| `public/fonts/<font-id>/` | Pinned emitted WOFF2 assets, OFL text, and source/version notices. Preserve existing Figtree asset for compatibility. |
| `scripts/fonts/` | Generator and verification entry points plus pinned generation inputs/tool versions. |
| `docs/font-system/` | Design and eventual author-facing coverage/compatibility documentation. |

The source font input manifest records upstream revision, source digest, emitted file digest, licence identity, subset code points, weight, fixed axes, and generator version. Upstream downloads are a deliberate maintenance operation, never a render operation. Prefer fontTools, already used in the investigation, as an offline build-time dependency with pinned versions. Its Python environment is separate from the TypeScript runtime. The producer's executable entry point must retain its Remotion licence guard.

Generation instantiates variable fonts at explicit weights, fixes all other axes, subsets without removing required cmap entries, emits WOFF2, then extracts metrics from that emitted asset. It verifies coverage and feature support before writing canonical sorted JSON. Repeating generation from identical inputs must produce identical committed metrics; verification compares output rather than updating it. Never manually edit generated files. Keep source binaries out of runtime bundles; preserve reproducible source provenance and licence notices.

## Metric record and runtime API

All values in records are integer font units unless explicitly named otherwise. Runtime geometry is pixels; no rounding occurs implicitly in a consumer.

| Record field | Contract |
| --- | --- |
| `schemaVersion`, `algorithmVersion`, `fontId`, `instanceId` | Explicit compatibility and identity. Unknown versions fail. |
| `assetSha256`, `sourceSha256`, `generatorVersion` | Bind metrics to exact emitted bytes and reproducible provenance. |
| `weight`, `style`, `axes`, `features` | Exact instantiated normal weight; fixed axis coordinates; supported numeric variants. |
| `unitsPerEm`, `ascender`, `descender`, `lineGap`, `capHeight`, `xHeight` | Descent is stored as a positive distance. Record OS/2 typographic and hhea values. Select OS/2 when USE_TYPO_METRICS is set, otherwise hhea. Use OS/2 cap/x heights when available and derive them from the H/x outlines otherwise. Scale by size divided by unitsPerEm. |
| `glyphs` | Code point to glyph id, advance, and ink bounds; no inferred coverage from a Unicode range alone. |
| `numericVariants` | Normal and tabular digit mappings/advances where supported. |
| `coverage`, `license`, `provenance` | Supported code points, explicit exclusions, and asset/source identity. |

Proposed public operations, with names finalized under repository naming rules during planning:

| Operation | Input and result |
| --- | --- |
| `getTextStyleFromTypeStyle` | Resolved role plus actual drawn size -> font instance, size px, tracking px, numeric variant, rendering policy, line-height px, compatibility profile. |
| `getTextRunFromText` | Text and style -> advances, per-grapheme positions, original UTF-16 ranges, ink bounds, total advance, coverage issues, metric identity. |
| `getTextBoundsFromRun` | Run and anchor/baseline -> advance and painted bounding rectangles. Stroke/shadow expansion remains an explicit consumer input. |
| `getTextLayoutFromText` | Text, style, width, optional height, maxLines, whitespace and long-word policies -> lines with ranges, baselines, widths, block bounds, or structured issues. |
| `getFittedTextLayoutFromText` | Same inputs plus allowed sizes -> largest fitting allowed size and layout. Stock FitText passes exactly its authored size; stage can pass its existing size ladder. |
| `getRenderedTextFitReport`    | Stock request, resolved scoped theme, content revision, frame coverage -> layout results and issues for every text run the graphic paints on the rendered frames.   |
| `getTextEnvelopeFromStyles` | Explicit supported styles and content -> maximum required bounds and per-style failures. Advisory portability check only. |

Issues name item, field/slot, token path, font instance, code point or offending word, available and required width/height/line count, and reason. Reasons include missing glyph, unsupported instance/feature, word overflow, line overflow, height overflow, and missing asset. No API silently returns guessed geometry for an unsupported generic run. Empty strings return zero bounds; callers retain semantic rules about whether empty content is legal. Reject nonfinite sizes, tracking, widths and heights; widths/sizes must be positive and maxLines a positive bounded integer.

Cache only pure results keyed by text, complete style, layout constraints, metrics digest and algorithm version. Caches are bounded and disposable. No DOM measurement determines runtime layout.

## Rendering contract: widths, features, and vertical geometry

For the first curated release, new generic text uses kerning off, standard/discretionary/contextual ligatures off, optical sizing off, and synthetic style/weight off in both SVG and CSS. This is a deliberate simplification: glyph advance sums then describe the emitted Latin runs rather than pretending a small empirical margin proves arbitrary shaping is safe. Code roles also disable code ligatures. Classic attributes remain unchanged.

Normal and tabular figures are semantic type-style choices with default normal. Numeric/counter roles in new themes use tabular figures only when the selected instance proves support. Unsupported tabular requests fail theme validation, never silently degrade. Generate the selected digit substitutions and their bounds; verify the actual browser feature result. Do not assume a feature exists from a family name or a partial lookup survey. This closes the investigation's uncertainty for DM Sans and similar later faces.

New run advance is the sum of emitted glyph advances scaled by size plus tracking between adjacent graphemes. Rendering must match that spacing convention. Where native CSS/SVG trailing spacing or anchor behavior differs, the shared text adapter compensates or positions runs explicitly; admission tests must prove the same advance and anchor geometry. Never add an untested blanket percentage margin. Painted bounds union glyph ink rectangles at their positioned offsets, including overhangs, not just advance widths. The conservative layout rectangle includes both advance and ink bounds, rounded outward once to 1/64 px. Classic retains its per-glyph whole-pixel rounding.

Normal Latin strings are normalized to NFC for measuring and drawing while retaining a map back to original UTF-16 offsets. The supported repertoire includes precomposed Latin characters actually present in the asset. Unresolved combining sequences, bidi controls, complex scripts, emoji sequences, and unmapped characters produce coverage errors for generic layout. Graphemes are never split. Explicit newlines create paragraph boundaries; whitespace normalization and oversized-word splitting remain opt-in with current FitText semantics. Tabs in literal code have an explicit four-space tab-stop policy, while plain-label normalization turns them into spaces. The same normalized run drives rendering and accessibility text retains authored content.

The first curated subset includes basic Latin, Latin-1, supported extended Latin, typographic quotes/dashes, currency, mathematical comparison symbols, arrows, and the entire accepted current Latin/symbol fixture corpus. Check the actual cmap. If an asset lacks a required symbol, do not claim a wider subset fixes it: reject admission or add an explicitly bundled and separately measured symbol fallback. There is no implicit OS fallback in generic measured text. A future fallback run resolver may select from pinned assets; it is not required to ship the first trio if their assets pass coverage. Legacy stress tests for CJK/emoji continue to exercise compatibility behavior and gain generic rejection assertions.

In a generic line box of height L, place the alphabetic baseline at (L - ascent - descent) / 2 + ascent from the top, with both distances positive in pixels. Use role line height times actual size for L, or the adapter’s explicit component default where the role omits it. CSS and SVG must place the same baseline, including when a line contains only spaces. Baseline spacing uses it; ink ascent/descent must also fit the slot. Report overlap/clipping if line height is too small, rather than secretly increasing it. Cap-centered pills use capHeight/2 for baseline offset; text with descenders uses ink-centered alignment when the component requests it. Authored baseline positions remain valid inputs, while components that promise centering derive offsets from metrics. New glyph placements and phrase widths use real advances, not conservative rounded budgets. Animation endpoints, masks, underlines, carets, pills and connectors consume the resulting geometry once, outside frame-dependent code.

Counters reserve the maximum over all formatted states they can show, including sign, separators, decimal precision and changing digit counts. Checking only start/end values is insufficient for proportional figures. Prefer tabular figures and derive a safe formatted-state envelope without enumerating every animation frame.

## Theme flow and validation

Keep registry ids as `fontFamily` token values and registered CSS stacks for Mantine `fontStack` values. Do not accept arbitrary CSS strings or URLs. Add optional numeric-variant metadata to type styles with a backward-compatible default. Replace `measured: boolean` with instance/coverage capability lookup. Validate every measured graphic and stage role against its weight, features, and style, not only graphic roles. Legacy system fonts remain explicitly compatibility-only; `systemMono` is not advertised as a deterministic generic font.

Font selection follows: atomic family reference -> semantic text role -> scoped resolved theme -> resolved text style -> layout and emitted SVG/CSS. Define primary and code as named entries on the existing atomic font-family scale. In studio themes, semantic text roles reference `$atomic.fontFamily.primary` or `$atomic.fontFamily.code`. The editor writes those atomic values at the selected scope. Role-specific family overrides keep their usual precedence. Existing classic references stay intact. The editor shows linked primary/code font rows for new themes and existing individual role overrides; changing a single atomic entry never falsely promises to change roles pointing elsewhere. Generate picker options, the agent-facing theme JSON Schema and stack-to-id mappings from the same registry. Keep legacy stack strings round-trippable through product theme sync. Label the original Figtree row by its actual scope.

Separate structural validation from geometric validation. Zod keeps lengths, shape, enums, newline restrictions, and content semantics. Move the 53 fixed-width schema refinements to the drawing sites that paint the text, as Classic reference widths on the text primitive. Do not leave an Arial gate before theme-aware validation, since it would wrongly reject text that fits a narrower face. Check text where it is painted: each shared text primitive measures the run it is about to draw with the resolved font, against the width and line budget the drawing site already authors, the box the preset draws for that label when it has one, and the canvas. A drawing site states that box with a local hint and gives each checked run a stable field identity. Preflight renders the graphic in Node at sampled frames, without Remotion or a browser, and collects those measurements. Drawing refuses the same input when no preflight ran. Include the 53 schema checks, the renderer-only traversal check, and fitted text beyond the legacy contracts. Collisions between a label and neighbouring shapes are not checked. Cover conditional text by input and animated text by its full reveal or formatted-state envelope. Keep all dimensions in the graphic's authored viewBox or the stage's canvas until final display scaling. Require a failing boundary fixture to name the same field in editor and CLI, and a passing fixture to draw the lines that preflight measured. While presets are being converted, a preset may still supply a declared slot producer. A contract marked `renderTextFit` has none.

Every public validate/preview/render path calls a combined structural-plus-layout validator; direct schema parsing is explicitly not a renderability guarantee. No ambient global theme inside schemas.

The editor validates the current item immediately after a font or geometry-affecting edit. It displays a pending state, then either applies a valid layout or shows an error panel naming the affected field. Keep the last valid image only with a clear stale-preview label. Download remains blocked until the current revision is valid, assets are ready, and the player acknowledges its hash. Stale validation and loading responses cannot unblock a newer edit.

A background catalog report checks shipped defaults and declared fixtures with effective per-item overrides. Report checked/pending/failed counts; do not imply arbitrary user content has been tested. Save requires valid token references, role capabilities and weights. Content-fit failures are warnings on theme save, including for the open item, and block preview/export of that input. Export validates its actual content and scope again server-side. Catalog admission of built-in demonstration themes requires every supported fixture to pass or an explicit item override that passes. Never shorten default copy or modify classic slots to make a new face pass.

Optional portability validation takes an explicit theme set and computes a content-specific envelope. It is useful for template authors, but should not restrict every editor selection. This avoids wasted room and prevents a newly registered display face from invalidating all saved content.

## Font loading, identity, and delivery

Use one idempotent font readiness service per browser document, keyed by emitted asset digest and instance. Load only dependencies required by the resolved theme/content closure, including nested stock graphics and caption roles. Register exact weights and unique CSS family aliases for new assets. Wait for actual FontFace loading, not just a successful network request or a permissive `document.fonts.check`. Missing files, digest mismatch, or loading rejection is a named failure, not fallback.

| Render host | Required integration |
| --- | --- |
| Stock `src/stock-entry.tsx` | Explicit bootstrap and Remotion delay/continue/cancel lifecycle before any first frame. No dependency on importing a fixed composition. |
| Product `src/avandar-entry.tsx` | Same bootstrap for video-owned stage/graphic roles; await product component CSS/font readiness separately. `Figtree Variable` and producer Figtree are not assumed to be aliases. |
| Main/showcase renders, live player, helper players, thumbnails and exports | Shared registry-generated CSS and loader. Browser previews show loading until ready; exports stage the same assets and gate frames. Refresh only after a successful rebuild. |

The rebased code has three Figtree-only asset lists. Derive `SHOWCASE_PUBLIC_FILES` font entries in `scripts/showcase/showcaseVitePluginHelpers.ts` from the registry, retaining an exact list of public URLs. In `scripts/video/stageAssets.ts`, copy the selected closure from the producer-owned asset root and reserve those destinations against collisions with storyboard media. In `scripts/lib/planHelpers/fingerprintPlan.ts`, hash each selected asset’s actual bytes and cover the selected built-in theme documents. Acceptance includes serving every admitted public font URL, rejecting an unregistered path, rendering from an isolated staged directory, and invalidating a cached render when a selected font changes.

Extend canonical resolved theme content with a typography dependency signature for the scoped roles: used font ids/instances, asset and metric SHA-256 digests, algorithm version, features and compatibility policy. The existing theme hash algorithm can remain, but its input includes that signature. Hashes may change for classic without pixels changing; do not confuse image parity with identity parity. New requests carry the expected signature for comparison on replay. Existing snapshots without that field still resolve through their registered legacy ids. A stale signature on a new request yields a reload diagnostic. Do not send font binaries inside theme patches.

Keep three identities distinct. The saved theme file hash still guards concurrent edits. The theme hash identifies the scoped resolved theme, independent of the current text. For a film, traverse the same ordered composition and preset override scopes as the renderer, including nested stock. Form a sorted, deduplicated manifest of instances across those scopes and hash the canonical list of scope-to-instance bindings as well as asset and metric digests. Compare this film font signature alongside the existing theme acknowledgement and request revision. A nested-only font change must change this signature even when the top-level resolved theme is identical. This also gives the loader and staging code the same dependency set.

Delivery metadata records the film font signature and font instance digests alongside themeId, themeHash and themeDraft. Existing fingerprints retain their asset coverage. Caption requests and full-film layout use the same snapshot, scoped theme and content revision as the picture; transcript text is unchanged. Assets are local, staged beneath bounded public paths, and never fetched from a CDN during rendering.

## Classic compatibility and migration contract

Classic is a frozen layout policy, not a second public metrics system. Preserve the exact legacy Arial table, Courier 0.601 rule, 1.1 em behavior, FitText floors, stage textUnits, line-height constants, baseline offsets, whitespace handling, serialization and rounding inside compatibility adapters. Existing wrappers delegate to those adapters during migration. Generic paths must not call them.

Keep existing registry ids and stacks stable on disk. Introduce a distinct measured id, `figtreeStudio`, with its own CSS alias. The picker distinguishes the measured face from the existing Figtree entry. Distinct ids make the policy serializable through inheritance, drafts, item overrides, and old snapshots. A film without a snapshot continues to resolve to classic through `VideoThemeSnapshots.toSource`.

Choose layout per resolved role. The existing Arial, Courier, systemMono and original Figtree ids use the legacy algorithms and their existing surface eligibility, including for size, tracking and weight edits that previously worked. Preserve the old graphic-role restriction on legacy Figtree and systemMono. These profiles inherit classic's approximation limits. Selecting a curated id opts that role into generic geometry and its instance checks. Switching back restores the original role behavior. A mixed theme can therefore use a measured graphic label beside a legacy stage caption. The supplied studio themes explicitly reference curated ids throughout. Internal profile selection adds zero markup to legacy rendering.

Preserve classic's existing Figtree file and CSS family. New fuller Figtree assets have a distinct registry instance/alias so expanding coverage cannot silently replace a classic fallback glyph. Arial/Courier are not redistributed: retain the licensed local system prerequisites and validate reference environment identity. Cross-platform classic parity is not promised. Generic bundled themes must work without those system fonts.

Loading a previously missing product-film font could itself change classic pixels. Before migration, capture the actual rendered font identities on each host in the reference environment. If classic currently uses a fallback, retain that effective legacy host behavior in the compatibility boundary while ensuring new generic themes load the intended face. Do not silently relabel fallback output as correctly loaded Figtree, substitute a font in classic, or refresh parity references to hide the difference. Document the effective compatibility face and environment limitation. If it cannot be reproduced, that is a parity blocker to implementation completion, not permission to change classic.

| Consumer | Required migration behavior |
| --- | --- |
| FitText, LabelSlots, direct wrap calls | Pass resolved data-role instance, actual authored size, tracking and line height. Keep fixed size/maxLines and exact classic markup. |
| Legacy schemas, rule descriptions, budget fixtures | Declarative role-aware slot contracts replace hard-coded Arial prose. Retain frozen classic numeric fixtures and separately test generic fit failures. |
| ProseMeasurementLedger, UtteranceToModelDraft | Derive positions from shared runs; preserve source UTF-16 ranges and fragment ordering. Disable cross-fragment shaping under generic policy, preserve classic positions byte-for-byte. |
| ForkLabel, GridLiteralCell, CitationUnderline, TraversalRouteSummary | Consume the same run/layout used by the visible text for lines, highlights, widths and clearance. |
| Terminal caret and raw positioned Text/text | Measure typed prefixes and painted bounds; audit anchors and collisions. No character-count width literals. |
| Stage textUnits, fitTextLines, fitMetricContent, graph/media pills, wordmark, bar labels | Delegate to shared style-aware layouts with explicit fit policies; compatibility adapters preserve current numeric output. |
| Caption geometry, captionBand, storyboard validation and StoryFilm | One resolved caption style and layout result for reserved band and drawn box. Use the effective size and bottom overrides, scaled border, tracking and line height in both passes. Keep the 160 px minimum for a nonempty cue list and zero for an empty list. Propagate the resulting band to dimension, continuity and Avandar-shot validators and the film stage before calculating safe areas. |
| SvgPaintAssertions and direct preset test helpers | Read emitted font/size/feature context or supplied resolved style; use painted bounds. These remain structural tests, not the independent measurement oracle. |
| CSS text, helpers, fixed compositions, product boundary | Emit the same generic feature settings; use calculated line breaks where geometry is contractual. Preserve product CSS inside reenactments. |

## Curated fonts and themes

Ship Figtree first, then Inter and JetBrains Mono as the first curated set. Bundle normal 400, 500, 600 and 700 static instances generated from pinned source fonts. Inter fixes optical size to 14 for this release; automatic optical sizing is off. Additional weights requested by a theme are rejected until generated and admitted. Preserve existing classic variable assets/weight behavior independently. No arbitrary interpolation, nearest-weight selection, or synthetic bold.

| Order | Family and use | Admission notes |
| --- | --- | --- |
| 1 | Figtree: primary, graphic labels, headings, captions and figures | Full declared Latin/symbol coverage; tabular numeric roles; address arrows missing from the current subset. |
| 2 | Inter: primary and dense screen-oriented graphics | Fixed optical axis; tabular numerals; same weights and coverage checks. |
| 3 | JetBrains Mono: code/terminal and mono labels | Same four weights; inherent fixed advance; new vertical alignment instead of assuming Courier cap height. |
| 4-7 | Geist, DM Sans, Manrope, IBM Plex Sans | Subsequent curated expansion in that order. Plex Mono/Serif are separate admissions, not automatic dependencies. |
| 8-9 | Roboto, then Lato | Follow the more distinctive choices. Lato's static weight availability requires its own admitted set rather than synthesized 500/600. |
| Later display | Montserrat, Poppins, then one of Fraunces/Playfair Display | Title/display roles only at initial admission; dense-label portability is not promised. |

The supplied investigation identifies these candidates as OFL distributions. Admission must verify the licence accompanying the exact pinned files, preserve copyright/OFL notices, and handle reserved font names for modified/subset assets. Do not generalize licensing to arbitrary commercial fonts. Arial and Courier remain system prerequisites, not bundled assets.

Add demonstration themes `figtree-studio` and `inter-studio`, both using JetBrains Mono for code. They exercise all graphic and stage roles, fitted labels, counters, captions and sentence layouts. Leave classic/starter unchanged and do not hand-edit generated avandar theme output. A later deliberate sync change may adopt the generic font policy. All catalog defaults/fixtures must have a reported outcome under both demonstration themes; broad coverage is required before advertising them as Atlas-wide.

## Guards and acceptance evidence

| Gate | Required evidence |
| --- | --- |
| Generated assets | Reproducible metrics, matching asset digests, actual cmap coverage, valid instances/features, and bundled notices. Missing/changed bytes fail rather than regenerating implicitly. |
| Numeric layout | Tracking, positive/negative spacing, tabular figures, ink overhang, baseline centering, whitespace, long words, coverage rejection and counter envelopes behave correctly at boundary widths/heights. |
| Independent Chrome oracle | Headless Chrome loads the exact emitted assets. Canvas measureText plus SVG getComputedTextLength/getBBox exercise actual size, weight, tracking and feature settings, separately from production tables. Verify font identity and loading first. Use Canvas actualBoundingBox metrics for ink on supported feature settings. SVG getBBox can include the font cell, so use rasterized glyph extents at a known scale for feature-specific ink checks and account for pixel quantization separately. Compare anchors and line baselines on both HTML and SVG samples. |
| Oracle tolerances | For zero-tracking advance, absolute error no more than max(0.1 px, 0.001 times measured width). Compare each analytical edge with fractional browser ink measurements at 1/64 px numeric tolerance. For raster checks round the prediction outward to device pixels and allow one device pixel for antialiasing. Keep raster tolerance out of layout decisions. A failure blocks admission; do not increase tolerance to pass a face. Include high sizes so pixel rounding cannot hide feature mismatches. |
| Oracle corpus | Every admitted character/weight, digit modes, known kerning and ligature strings, positive and negative tracking, every stock fixture text, and representative captions. Unsupported scripts must fail before painting. Canvas settings unsupported by the pinned browser are checked through SVG instead, not silently skipped. |
| Sentinel | Vary font families as well as weight/tracking. Check fitted and measured sentence geometry even though authored sizes remain exempt. Use an admitted real font with distinguishable advances. Test each role separately where a combined sentinel becomes invalid. |
| Literal and reader guards | Reject duplicated width formulas, literal families/features and unregistered font imports in renderers. New semantic font/numeric tokens must have actual readers. Re-run the existing light/dark text contrast checks on both studio themes and their effective text roles. Existing CSS variable isolation stays. |
| Tempo | Existing slowest-tempo gates remain; font changes cannot change cues or reading holds. Geometry changes must not strand a reveal or caret. |
| Parity | Capture before edits and compare classic across the complete Atlas target set in the same environment. Keep current thresholds and allowed regions; add no font allowances. Byte-identical classic markup fixtures remain exact. |
| End-to-end | Change a font, show an invalid fit, correct it, await current-theme acknowledgement, and export the same draft. Exercise stale responses, missing assets, product-film loading, and caption reservation parity. |

No global full E2E invocation: run relevant browser tests individually, headless, with local timeouts no longer than 45 seconds. Render concurrency remains one. Save visual contact sheets for every admitted theme/catalog fixture set and inspect representative full-size frames for vertical alignment and collision; numeric tests alone cannot establish visual quality. Implementation requires red/green behavioral tests under repository rules, but this design session runs no product tests or renders.

## Release boundaries, risks, and builder discretion

These are capability boundaries, not an implementation task sequence.

The first release includes the shared module, classic compatibility, closed font loading paths, theme-aware preflight/editor diagnostics, all consumers, the oracle, Figtree/Inter/JetBrains Mono and the two demonstration themes. A Figtree-only preview may be used internally, but cannot be called complete if stage geometry, captions, measured sentences or stock loading still bypass the module.

Further curated families are individually admitted afterward in the stated order. Dynamic font discovery, local cached uploads, arbitrary axes, complex shaping, bidi/non-Latin and deterministic multi-font fallback are explicitly later. The asset identity and run APIs allow those additions without changing consumer geometry contracts.

Builders may choose internal file splitting, cache size, exact subset tooling configuration, worker batching, and fit-report presentation within these contracts. They may not choose a global envelope, weaken parity/oracle thresholds, introduce render-time network fonts, or silently substitute fonts. This design does not authorize implementation or an implementation plan.

Open empirical work for implementation: actual fixture failures under each face, host-specific classic font identities, emitted asset sizes, and browser agreement on tracking/vertical metrics. None was measured in this session. These are admission gates, not claims of successful verification. A newly exposed classic fallback remains documented compatibility debt; its deliberate visual correction requires separate approval.

## Self-review record

Reviewed against the supplied investigation on 2026-11-20 and the rebased producer on 2026-11-22. No independent agent was dispatched, as requested.

| Finding from self-review | Resolution in this design |
| --- | --- |
| A table alone does not account for shaping or positive kerning. | Restrict generic rendering features and test actual browser behavior; runtime shaping remains later. |
| Reproducing Arial advances does not preserve FitText or stage output. | Freeze all legacy policies behind one compatibility boundary, including attributes and rounding. |
| A broader Figtree subset or new loader can change classic output. | Preserve legacy assets and require host font identity evidence; new assets use separate aliases. |
| Theme-aware validation cannot sit behind an old Arial schema gate. | Separate structural schemas and shared geometric contracts, with mandatory combined validation at public entry points. |
| A 1.1 em fallback cannot guarantee arbitrary glyph bounds. | Keep it only for legacy behavior; generic unsupported text fails explicitly. |
| Font readiness alone does not prove preview/export equivalence. | Bind metrics/assets/features to the theme hash and acknowledge only current validated, loaded revisions. |
| Counter endpoints and advance-only rectangles miss overflow. | Reserve formatted-state envelopes and include painted ink bounds. |
| Saving a theme could become coupled to every possible input. | Allow capability-valid theme saves with catalog fit warnings; validate actual content before preview/export. |

Review outcome: no unresolved product decision is needed to hand over this proposal. Empirical admission gates remain explicitly unverified. Stop here pending Pablo's requested next work.
