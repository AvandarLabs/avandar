# Curated offline font system and paint-measured text fitting for video production

<small>Prepared December 20, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>2,143</td><td>Insertions (+)</td><td>98,473</td></tr>
> <tr><td>Added</td><td>748</td><td>Deletions (-)</td><td>15,123</td></tr>
> <tr><td>Deleted</td><td>5</td><td>Net change</td><td>+83,350</td></tr>
> </table>

</small>

## 1. Purpose

Motion graphics could only measure Arial and Courier New via hardcoded character-width tables and minimum per-character estimates, while full-canvas storyboard<sup>G25</sup> stage scenes<sup>G22</sup> ran separate heuristics and never checked whether a typeface stayed inside its frame. Switching fonts broke wrapping, pushed labels out of their boxes or off the canvas without warning, or fell back silently to OS fonts during headless rendering. Authors had no curated local fonts, no deterministic copy-fit check before playback or export, and no way to edit typography in Motion Atlas<sup>G16</sup> without risking clipped or mismatched exports.

This change:

- Bundles three offline static font families and two symbol fallback<sup>G27</sup> faces with canonical glyph metric tables and reproducible verification gates (§4).
- Measures, wraps, and checks text in curated fonts<sup>G6</sup> without a browser DOM while keeping legacy Arial, Courier New, and stage-scene sizing unchanged (§5).
- Adds built-in Studio themes<sup>G26</sup> inheriting from Classic<sup>G4</sup>, binds theme hashes<sup>G29</sup> to font metrics, and preloads all shipped fonts per render host<sup>G19</sup> (§6).
- Validates every stock motion<sup>G24</sup> preset's labels against painted containers and canvas while keeping legacy and curated rendering inside shared text components (§7).
- Reuses the same layout functions between storyboard<sup>G25</sup> stage scenes<sup>G22</sup> and preflight<sup>G18</sup> validation, and runs CLI preflight once per command (§8).
- Surfaces font pickers, live and background fit diagnostics, one-click fixes, changed-on-disk handling, export blocking, and offline product shims in Motion Atlas<sup>G16</sup> (§9).
- Also ships, supporting the app: parallel test isolation, a nine-shard pull-request CI job, static lint guards, and updated producer docs (§10).

## 2. Background technical context

```text
apps/ava-video-producer/
├── public/fonts/         (changed)
├── themes/               (changed)
├── scripts/
│   ├── fonts/            (new)
│   └── showcase/         (changed)
└── src/
    ├── textMetrics/      (new)
    ├── videoTheme/       (changed)
    ├── stock/            (changed)
    ├── scenes/           (changed)
    ├── showcase/         (changed)
    ├── gallery/          (changed)
    └── videoThemeEditor/ (changed)
eslint/                   (changed)
.github/workflows/
└── pr-develop.yaml       (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `public/fonts` | Static WOFF2 font files served to every video render host<sup>G19</sup> (the legacy Figtree font plus 14 new curated faces). Verified by `textMetrics` and copied into isolated render directories. |
| `themes` | Built-in JSON themes (`classic`, `starter`, `avandar`, plus sparse `figtree-studio` and `inter-studio`) setting colors, motion, and typography. Read and merged by `videoTheme`. |
| `scripts/fonts` | Offline Python and TypeScript scripts that subset upstream font binaries and extract glyph metrics into `public/fonts` and `textMetrics`. |
| `scripts/showcase` | Local HTTP server for the Motion Atlas<sup>G16</sup> app, theme file store, MP4 exporter, and caption builder. Serves `gallery` and saves user themes to `themes`. |
| `textMetrics` | DOM-free text measurement, wrapping, Classic<sup>G4</sup> compatibility, browser font loading, and committed glyph metric tables used by `videoTheme`, `stock`, `scenes`, and render hosts<sup>G19</sup>. |
| `videoTheme` | Theme Zod schemas, inheritance merging, typography hashing, and font registries (`VIDEO_FONT_REGISTRY`, `VideoFontSet`). Resolves `themes` JSON into typed tokens and hashes. |
| `stock` | The 170 reusable motion graphics (`presets/`), SVG text primitives (`primitives/`), and paint-measured<sup>G17</sup> text-fit engine (`textFit/`). Renders `<StockGraphic>` in Node during preflight<sup>G18</sup>. |
| `scenes` | Shared `1600 x 1000` storyboard<sup>G25</sup> stage scenes<sup>G22</sup> (`BarComparisonScene`, `TiltedWindowScene`, `MetricScene`) and colocated `*Layout.ts` modules used by playback and preflight<sup>G18</sup>. |
| `src/showcase` | Live Remotion player iframe (`LivePlayer.tsx`), headless render entry point, and storyboard<sup>G25</sup> text-fit evaluator. Reports theme hash<sup>G29</sup>, fit status, and font readiness to the export gate. |
| `gallery` | Motion Atlas<sup>G16</sup> browser UI at `/motion.html`: motion cards, preview dialogs, stale-preview banners, and the catalog errors toolbar driven by `videoThemeEditor`'s Web Worker. |
| `videoThemeEditor` | The **Design tokens<sup>G8</sup>** editor panel in Motion Atlas<sup>G16</sup>: font pickers, capability and fit alerts, one-click fixes, save policy, and the catalog fit Web Worker (`catalogFitReport/`). |
| `eslint` | Custom Oxlint plugins banning external/raw font imports, hardcoded width formulas, and per-preset Classic<sup>G4</sup>-versus-curated branches in `stock/presets/`. |
| `pr-develop.yaml` | Pull-request GitHub Actions workflow adding the nine-shard `test-video-producer` job with isolated Remotion license-key handling. |

</small>

## 3. Shape of the solution

This section gives the end-to-end architecture across all seven strands and shows which parts depend on one another. Every font asset, layout check, preview gate, and export path revolves around one invariant: pure TypeScript in `apps/ava-video-producer/src/textMetrics/` predicts the exact glyph advances, ink rectangles<sup>G12</sup>, and line boxes that headless Chromium paints, because every curated font<sup>G6</sup> is a static WOFF2 subset with OpenType shaping features turned off and metrics extracted from the reopened WOFF2 binary.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 260}}}%%
flowchart TD
  Sources["scripts/fonts/sources.json + generateMetrics.py<br/>builds 14 static WOFF2 files, 14 metric JSONs, and one manifest"]
  Metrics["src/textMetrics/<br/>measures runs, wraps lines, and isolates ClassicTextMetrics"]
  Themes["src/videoTheme/ +<br/>themes/*-studio.theme.json<br/>merges sparse themes, hashes typography, and lists all 15 shipped fonts"]
  Hosts["FontHostProvider + ensureFontAssets + stageSelectedPublicAssets<br/>verifies SHA-256 bytes and loads all shipped fonts on all 6 hosts"]
  Stock["src/stock/textFit/ + Painted* wrappers<br/>renders StockGraphic to static markup and collects every painted label"]
  Stage["Colocated src/scenes/*Layout.ts + CLI pipelines<br/>shares one pure fit function per checked scene and checks once per command"]
  Atlas["Motion Atlas editor + catalogFit.worker.ts + ThemeExportState<br/>shows live/background fit diagnostics and blocks MP4 exports until the preview verifies the theme"]
  CI["Parallel test isolation +<br/>9-shard pr-develop.yaml job + Oxlint guards<br/>independent verification and guardrails shipped in the same branch"]

  Sources -->|"writes public/fonts/ and src/textMetrics/data/manifest.json"| Metrics
  Sources -->|"binds asset and metric SHA-256 digests"| Themes
  Metrics -->|"classifies roles as classic or generic"| Themes
  Themes -->|"provides VideoFontSet and resolved text roles"| Hosts
  Metrics -->|"measures curated runs and bounds"| Stock
  Metrics -->|"measures stage text and counter ranges"| Stage
  Themes -->|"resolves scoped roles and capability issues"| Atlas
  Hosts -->|"reports fontsReady to preview and export gates"| Atlas
  Stock -->|"returns FilmTextFitReport for motions and worker"| Atlas
  Stage -->|"returns FilmTextFitReport for storyboards and captions"| Atlas
  Atlas ~~~ CI
```

> *The seven strands compose vertically from offline font generation to runtime measurement, host loading, paint-measured<sup>G17</sup> stock and stage preflight<sup>G18</sup>, and Motion Atlas<sup>G16</sup> export gating. Strand 10 (parallel test isolation, CI sharding, and Oxlint guards) is independent of runtime typography behavior and ships in the same branch so the suite runs on pull requests.*

Most of the diff's 2,143 changed files sit in `apps/ava-video-producer/src/stock/` (1,558 files, including 1,293 under `src/stock/presets/`). Almost all of those preset edits are a uniform migration: removing schema-level width checks, attaching `TextFitHint` container bounds at each JSX text call site, switching custom text renderers to `Painted*` wrappers that hide the Classic<sup>G4</sup>-versus-curated branch, and registering per-preset tests. Only seven presets changed visual geometry (three approved Classic overrun fixes and four Studio-only container adjustments, detailed in §7.4).

This branch implements the initial font-system design and twelve follow-up milestones tracked in the repository's archived design documents. The walkthrough describes the resulting system as it exists today; reviewers looking for the design history of an individual area can read the archived documents below:

| Area in this walkthrough | Tracked design record in `docs/archive/` |
| --- | --- |
| Overall architecture and roadmap | `2026-11-22-video-producer-font-system-design.md` (historical baseline), `2026-12-08-video-producer-font-system-roadmap.md` |
| Font asset gates and manifest (§4) | `2026-12-08-font-system-m1-font-gates-design.md` |
| Host-wide font loading and `fontSetDigest` (§6) | `2026-12-08-font-system-load-all-fonts-design.md` |
| Sparse Studio themes<sup>G26</sup> (§6) | `2026-12-10-font-system-m11-studio-themes-design.md` |
| Stock diagnostics, preset layouts, and profile split (§7) | `2026-12-14-font-system-stock-fit-diagnostics-design.md`, `2026-12-14-font-system-preset-layouts-design.md`, `2026-12-15-font-system-profile-split-design.md` |
| Shared stage layouts and single-pass preflight<sup>G18</sup> (§8) | `2026-12-10-font-system-m5-stage-preflight-design.md`, `2026-12-10-font-system-preflight-once-design.md` |
| Editor reason codes and dead-code cleanup (§9) | `2026-12-10-font-system-m4-unreached-code-design.md` |
| Docs alignment and CI sharding (§10) | `2026-12-08-font-system-m2-docs-design.md`, `2026-12-08-font-system-m10-suite-ci-design.md` |

## 4. Offline static font subsets and committed glyph metrics

This strand covers how the producer builds, hashes, and verifies its bundled font binaries and glyph metric tables without any runtime network access. Because later strands treat `src/textMetrics/data/` as ground truth for Chromium's rendering, the generation pipeline pins every upstream file, interpreter version, and extraction step, and separates fast digest verification (which runs on every pull request) from Python and Chrome verification gates (which stay manual).

### 4.1 Five renamed local font families ship 14 static weight files covering 228 required code points

The producer ships 14 curated static normal-style WOFF2 files (`191,480` bytes total) alongside the unchanged legacy variable `public/fonts/figtree-latin.woff2` (`20,156` bytes), for a total of 15 shipped font files (`211,636` bytes) and `677,457` bytes of committed metric JSON. Each modified subset renames its internal OpenType `name` table entries so it never reuses upstream reserved font names while retaining its license file (`OFL.txt` or `LICENSE.txt`) and `SOURCE.json` provenance notice beside the WOFF2 files.

| Font ID | Role | Internal CSS family | Static weights | Fixed axes | Requested code points (excluded) | WOFF2 bytes |
| --- | --- | --- | --- | --- | --- | --- |
| `figtreeStudio` | `primary` | `Avandar Grove` | 400, 500, 600, 700 | None | 338 (17) | 41,600 |
| `inter` | `primary` | `Avandar Screen` | 400, 500, 600, 700 | `opsz=14` | 811 (7) | 91,340 |
| `jetbrainsMono` | `primary` | `Avandar Circuit` | 400, 500, 600, 700 | None | 465 (12) | 47,596 |
| `symbols` | `symbolFallback` | `Avandar Symbols` | 400 | Static 400 | 29 (1) | 6,936 |
| `controlSymbols` | `symbolFallback` | `Avandar Control Symbols` | 400 | Static 400 | 14 (0) | 4,008 |

Repertoire<sup>G20</sup> version 1 (`apps/ava-video-producer/scripts/fonts/sources.json`) lists 228 required code points: printable Basic Latin, printable Latin-1 excluding soft hyphen, typographic quotes and dashes, currency and mathematical comparison symbols, arrows, visible whitespace markers, the painted check mark `U+2713`, and the visible terminal caret used by helper animations. Each primary family also retains its supported precomposed extended Latin characters (`U+0100..024F` and `U+1E00..1EFF`); during subsetting, `fontTools` also retains `U+2287` alongside requested `U+2286` in `jetbrainsMono` and `symbols`, so their emitted metric JSONs hold `466` and `30` glyph entries respectively. Thirty non-Latin code points found in existing legacy fixtures (Greek, CJK, combining marks, and emoji/ZWJ sequences) stay listed under `legacyOnlyCodepoints` and fail explicitly on curated roles.

Rather than copying outlines across families or allowing OS fallback, `src/textMetrics/data/manifest.json` records 128 explicit `fallbackBindings` rows mapping every missing required code point on each primary instance (`figtreeStudio`: 15 per weight, `inter`: 6 per weight, `jetbrainsMono`: 11 per weight) to `symbols/400`, except the carriage-return control symbol `U+240D` (decimal 9229), which maps to `controlSymbols/400`. Both fallback faces always run at weight 400 with font synthesis disabled, even when the primary run is weight 500, 600, or 700.

### 4.2 Deterministic offline generation reopens the decoded WOFF2 before extracting metrics

`apps/ava-video-producer/scripts/fonts/generateFontAssets.ts` invokes `scripts/fonts/generateMetrics.py` under a hash-pinned Python environment (`CPython 3.13.13`, `fontTools==4.60.2`, `Brotli==1.2.0` in `scripts/fonts/requirements.lock`). Upstream binaries are never fetched by build, verify, or render commands: they are downloaded once into the gitignored `scripts/fonts/.inputs/` directory and verified against the SHA-256 digests pinned in `scripts/fonts/sources.json`.

For each family and weight, `generateMetrics.py` instantiates every variable axis (`instantiateVariableFont`), subsets to the explicit code-point list while keeping only tabular-digit (`tnum`) glyph substitutions, renames internal family records, pins `OS/2.usWeightClass` and OpenType `head` timestamps (`3406620153`), and writes the WOFF2 binary. It then **reopens the emitted WOFF2** via `TTFont` to verify cmap coverage and extract:

- Integer glyph advances and outward-rounded (`floor`/`ceil`) `ControlBoundsPen` ink boxes<sup>G12</sup> (matching Chromium's fractional glyph rectangles, which bound quadratic off-curve control points and decomposed composites rather than tighter curve extrema).
- `post` table `underline: { position, thickness }` (with `thickness > 0`, where `position` is the top of the underline in upward-positive font units) [1], used to draw and measure literal whitespace underlines.
- Vertical metrics from `OS/2` typographic fields when `USE_TYPO_METRICS` (bit 128) is set, otherwise `hhea`, storing descent as a positive distance.
- `numericVariants.normal` and `numericVariants.tabular` maps, rejecting tabular admission unless all ten emitted digit advances are identical.

Outputs are built in a temporary directory and copied to `public/fonts/`, `src/textMetrics/data/`, and the single manifest `src/textMetrics/data/manifest.json` only after every family succeeds. Narrow formatter exclusions in `.oxfmtignore` and `scripts/format-changed-files/ignore-patterns.txt` protect the canonical sorted compact JSON from byte drift.

### 4.3 Manifest digest checks run in PR CI while byte regeneration and headless Chrome verification stay manual

Four checks divide font verification between Linux pull-request CI and the macOS arm64 reference environment:

| Check | Command / test | Requires | What it proves and what it cannot prove |
| --- | --- | --- | --- |
| Normal-suite digest gate | `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts` (runs in `pnpm test` and PR CI) | Node only | Hashes all 39 files and 323 recorded digest entries across `files`, `instances`, `fallbackBindings`, and `sourcesSha256`. Catches uncoordinated edits or missing files, but cannot distinguish an honest regeneration from editing both a file and its manifest entry. |
| Byte-for-byte regeneration | `pnpm fonts:verify` | CPython 3.13.13 + `.inputs/` | Rebuilds all 14 instances, notices, and `manifest.json` into a temp directory and compares every byte against committed files without modifying them. |
| Generator regression suite | `pnpm fonts:test` | CPython 3.13.13 | Builds a small real TrueType fixture (9 tests) proving repeatable digests, drift refusal without repair, missing required code-point errors, and quadratic/composite control bounds. |
| Headless Chrome oracle<sup>G11</sup> | `pnpm fonts:oracle` | macOS arm64 + Remotion 4.0.516 + Chrome Headless Shell `149.0.7790.0` (SHA-256 pinned in `FontOracleReference.ts`) | Runs 67 tests across `tests/font-oracle/` comparing pure `textMetrics` predictions against real Chrome Canvas/SVG advances, anchors, baselines, literal underlines, and raster ink within 1 device pixel of antialiasing. |

**Admission record<sup>G1</sup> status on `HEAD`:** `apps/ava-video-producer/docs/font-system/font-assets.md` records two clean passes of all three manual gates on macOS 15.1 arm64 (most recently on revision `b7d93143d`: `fonts:verify` 5.2 s, `fonts:test` 9/9 in 7.8 s, `fonts:oracle` 67/67 in 444 s). Non-doc commits have landed since `b7d93143d`, including a small addition to `scripts/fonts/fixtures/FontOracle.ts` and code changes across later milestones. Under `font-assets.md`'s validity rule (only Markdown edits under `docs/` carry a record forward), all three gates must be re-run on `HEAD` and a new admission record appended before merging (tracked in §14).

## 5. DOM-free curated text measurement isolated from legacy Classic sizing

This strand explains how `apps/ava-video-producer/src/textMetrics/` turns a theme text role<sup>G28</sup> and a string into exact pixel geometry without React, Remotion, or a browser DOM, and how legacy Classic<sup>G4</sup> faces stay isolated from curated math.

### 5.1 `getTextStyleFromTypeStyle` routes legacy fonts to frozen Classic sizing and curated fonts to glyph metrics

Every consumer converts a resolved theme text role<sup>G28</sup> (`ResolvedTypeStyle`) through one entry point before measuring or painting.

**File: `apps/ava-video-producer/src/textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle.ts`**

```typescript {18-29}
export function getTextStyleFromTypeStyle({
  role,
  sizePx,
  defaultLineHeight,
}: Readonly<{
  role: Readonly<ResolvedTypeStyle>;
  sizePx: number;
  defaultLineHeight: number;
}>): Result<ThemeTextStyle> {
  const font = VIDEO_FONT_REGISTRY[role.fontId];
  ...
  const dimensions = {
    fontSize: sizePx,
    lineHeight: (role.lineHeight ?? defaultLineHeight) * sizePx,
    tracking: (role.letterSpacing ?? 0) * sizePx,
  };
  ...
  if (font.source !== "curated") {
    return {
      ok: true,
      value: {
        profile: "classic",
        role,
        ...dimensions,
        metrics: ClassicTextMetrics,
      },
    };
  }
  return _getGenericStyle({ role, dimensions });
}
```

When `font.source !== "curated"` (`arial`, `courier`, `figtree`, or `systemMono`), the returned `ThemeTextStyle` carries `profile: "classic"` and `ClassicTextMetrics` (`src/textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics.ts`), which preserves the frozen `develop` Arial ASCII advance table, Courier rule, `FitText` character-class floors<sup>G3</sup>, per-glyph whole-pixel rounding, and stage width heuristics unchanged. When `font.source === "curated"` (`figtreeStudio`, `inter`, or `jetbrainsMono`), `_getGenericStyle` resolves the exact `(fontId, fontWeight, fontStyle ?? "normal")` record from `CuratedFontInstances`, validates `tabular-nums` digit width equality, attaches the instance's pinned `FontMetricFallbackBinding` list, and sets `DISABLED_FEATURES` (`kerning: false`, `ligatures: false`, `contextualAlternates: false`, `opticalSizing: false`, `synthesis: false`).

### 5.2 Text-run measurement normalizes graphemes to NFC and maps missing symbols to pinned fallback fonts

`getTextRunFromText` and `getLiteralTextRunFromText` return a discriminated `Result<TextRun>` (`{ ok: true, value }` or `{ ok: false, issues }`) and never silently substitute an OS font or guess a missing glyph width. Input is bounded by `TEXT_METRICS_LIMITS` (`32,768` UTF-16 code units, `8,192` graphemes, `256` lines) and memoized inside `getCachedTextCalculation` (128-entry `Map` returning `structuredClone` copies, replacing `FontMetricRecord` objects with compact `WeakMap` keys so keys stay small).

1. **Segmentation and transforms (`getSegmentsFromText.ts`):** `Intl.Segmenter("und", { granularity: "grapheme" })` splits text into locale-independent extended grapheme clusters [2] and normalizes each cluster to Unicode NFC [3], preserving original half-open UTF-16 `[start, end)` offsets. `capitalize` detects Latin word starts with a fixed `LATIN_WORDS` regex and uses simple 1-code-point mappings (keeping `ß` intact like CSS `text-transform: capitalize`), while `uppercase` expands multi-code-point sequences (kept indivisible during wrapping and expanded to glyphs sharing the source offset range during run measurement).
2. **Sequence rejection and glyph selection (`getGlyphFromStyle.ts`):** Multi-code-point clusters, combining marks, default-ignorables, regional indicators, emoji modifiers, control characters other than `\t`, and non-Latin letters (except `µ`) fail immediately with `unsupported-sequence`. Every remaining code point checks `numericVariants[figures].glyphs`, then primary `font.glyphs`, and finally exact pinned fallback bindings:

**File: `apps/ava-video-producer/src/textMetrics/getGlyphFromStyle.ts`**

```typescript {15-28}
function _getFallbackGlyph({
  codepoint,
  style,
}: Readonly<{
  codepoint: number;
  style: Readonly<TextStyle>;
}>): Result<SelectedGlyph> {
  const entry = style.fallbacks?.find(({ binding }) => {
    return (
      binding.codepoint === codepoint &&
      binding.fontId === style.font.fontId &&
      binding.instanceId === style.font.instanceId
    );
  });
  if (!entry) {
    return { ok: false, issues: [{ reason: "missing-glyph", codepoint }] };
  }
  const { binding, font } = entry;
  if (
    getIssuesFromTextStyle({ ...style, font, figures: "normal" }).length ||
    !_isMatchingFallback(entry)
  ) {
    return {
      ok: false,
      issues: [{ reason: "unsupported-instance", codepoint }],
    };
  }
  const fallbackGlyph = _getGlyph({ font, codepoint, figures: style.figures });
  ...
}
```

`_isMatchingFallback` verifies `font.role === "symbolFallback"` plus the exact `fontId`, `instanceId`, `weight`, and `assetSha256` recorded in the binding before accepting the fallback glyph.

3. **Worked example with live metric values:** Consider measuring `"✓ 42"` at `16 px` in `figtreeStudio/600` (`unitsPerEm = 1000`, `ascender = 950`, `descender = 250`) with `letterSpacing = 0.02 em` (`tracking = 0.32 px`) and `figures = "tabular"`:
   - `✓` (`U+2713`, decimal `10003`) is absent from `figtreeStudio/600`. `_getFallbackGlyph` binds it to `symbols/400` (`unitsPerEm = 2048`, `ascender = 1901`, `descender = 483`, `glyphId = 33`, `advance = 1716`, ink `{ xMin: 307, xMax: 1367, yMin: 198, yMax: 1290 }`). Scaling by `16 / 2048 = 0.0078125` places `✓` at `x = 0` with `advance = 13.40625 px`, scaled ascender `14.8515625 px`, scaled descender `3.7734375 px`, downward-positive `yMin = -10.078125 px`, `yMax = -1.546875 px`, and `source = { fontId: "symbols", weight: 400 }`.
   - `" "` (`U+0020`, `glyphId = 275`, `advance = 241`, `bounds = null`) starts at `x = 13.40625 + 0.32 = 13.72625 px` with `advance = 3.856 px` in `figtreeStudio/600` (`16 / 1000 = 0.016`).
   - `"4"` (`U+0034`, tabular `glyphId = 256`, `advance = 629` vs `628` proportional) starts at `x = 17.90225 px` with `advance = 10.064 px` and `yMin = -11.2 px`.
   - `"2"` (`U+0032`, tabular `glyphId = 254`, identical `advance = 629`) starts at `x = 28.28625 px` with `advance = 10.064 px` and `yMin = -11.392 px`.
   - The run reports exact `advance = 38.35025 px`, exact `inkBounds = { xMin: 2.3984375, yMin: -11.392, xMax: 37.18225, yMax: 0 }`, `ascender = max(14.8515625, 15.2) = 15.2 px`, `descender = max(3.7734375, 4) = 4 px`, and outward-rounded `1/64 px` conservative `bounds = { xMin: 0, yMin: -11.40625, xMax: 38.359375, yMax: 0, width: 38.359375, height: 11.40625 }`.

4. **Literal data runs<sup>G14</sup> and SVG/HTML parity:** `getLiteralTextRunFromText` (`src/textMetrics/literalDataText/`) keeps `textTransform: "none"`, maps ECMAScript whitespace (`" "`, `\t`, `\n`, `\r`, and other spaces) to visible marker glyphs (`·`, `⇥`, `↵`, `␍`, `␣`, with CRLF mapping two markers to one UTF-16 range), computes underline rectangles from each glyph's selected source `post.underline` (`yMin = -position * scale`, `yMax = (-position + thickness) * scale`), and unions those rectangles into `inkBounds` before bounds validation. `getTextPresentationFromRun` (`src/textMetrics/theme/getTextPresentationFromRun.ts`) emits identical disabled-feature CSS/SVG attributes and positioned `TextPresentationSpan[]` (each grapheme's `fontFamily`, `fontWeight`, `x`, and `letterSpacing: 0` because `x` already includes tracking), so SVG and HTML place every glyph at the exact coordinates the pure engine computed.

### 5.3 Line wrapping and vertical line-box checks reject tight line spacing explicitly

`getTextLayoutFromText` supports standard greedy word wrapping (with opt-in `normalizeWhitespace` and grapheme-level `breakLongWords`) and `preserveTokens` mode (retaining exact whitespace tokens while excluding trailing spaces from line-width budgets, used by literal code and data layouts). Each line `index` places its alphabetic baseline centered in its line box: `baseline = index * lineHeight + (lineHeight - ascender - descender) / 2 + ascender` (or `fixedBaselines` anchored to line 0 in preserved-token mode). `getIssuesFromTextLayout` checks line count (`line-overflow`), line width (`word-overflow`), total block height (`height-overflow`), and per-line vertical ink overlap (`line-overlap` whenever a face's `ascender + descender` or ink span exceeds `lineHeight`, such as `1.3` on JetBrains Mono whose metric minimum is `1.32 em`). Every failure returns structured `requiredWidth`, `requiredHeight`, or `requiredLines` so the Motion Atlas<sup>G16</sup> editor can compute exact fixes.

## 6. Themes inherit curated typography and every render host preloads all shipped fonts

This strand builds on the metric records and manifest from §4 and §5 to wire curated typography into themes, hashes, browser hosts, isolated render staging, and delivery metadata.

### 6.1 Themes that extend a base theme declare only differing token fields while standalone themes stay complete

Before this change, `VideoThemeSchemas` required every composite token<sup>G5</sup> (`typeStyle`, `paint`, `elevation`, `sketchProfile`, `cameraPreset`, `range`) to declare every required field whenever the token appeared. In each Studio theme<sup>G26</sup> that forced 166 of 240 text-role fields to repeat `classic.theme.json`, severing inheritance whenever Classic's<sup>G4</sup> sizes, weights, or colors changed.

`VideoThemeSchemas` (`apps/ava-video-producer/src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.ts`) now builds two strict Zod schemas from `VIDEO_TOKEN_CATALOG`: `SPARSE_DOCUMENT_SCHEMA` (`isComplete = false`, where every composite field is optional) and `COMPLETE_DOCUMENT_SCHEMA` (`isComplete = true`, where every required composite field must be present).

**File: `apps/ava-video-producer/src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.ts`**

```typescript {2-5}
function _parseVideoThemeDocument(value: unknown): VideoThemeDocument {
  const document = SPARSE_DOCUMENT_SCHEMA.parse(value);
  if (document.extends === undefined) {
    COMPLETE_DOCUMENT_SCHEMA.parse(value);
  }
  return document;
}
```

Standalone themes with no `extends` (today only `classic.theme.json`) must pass `COMPLETE_DOCUMENT_SCHEMA`. Extending themes (`figtree-studio.theme.json`, `inter-studio.theme.json`, and user themes created from a built-in), per-item `overrides`, and unsaved editor drafts pass `SPARSE_DOCUMENT_SCHEMA` or `videoThemePatchSchema`. During resolution, `mergeVideoThemeLayers` deep-merges plain objects field-by-field across `classic -> extends chain -> theme -> scope.overrideIds -> scope.patches` (an object over a lower-layer `$token` reference replaces the reference whole), and `makeResolvedTokenTiersFromMergedTheme` verifies that every merged composite holds all required fields, reporting any missing field at its exact path (for example `text.graphic.body.size`).

`themes/figtree-studio.theme.json` (208 lines) and `themes/inter-studio.theme.json` (274 lines) both extend `classic`, set `atomic.fontFamily.primary` (`figtreeStudio` or `inter`) and `atomic.fontFamily.code` (`jetbrainsMono`), and declare only differing fields on each of the 49 graphic and stage roles: `family`, plus `lineHeight` on 17 roles (such as `$lineHeights.lg` / `1.35` for JetBrains Mono and `$lineHeights.122` for primary heading roles) and `numeric: "tabular-nums"` on 8 numeric roles. Both also set `DecisionFork.defaultProps.lineGap: 6`, and `inter-studio` adds four single-field item overrides<sup>G13</sup> (`word-reveal`, `status-cycle`, `sealed-handoff`, and `publication-snapshot-slice`). `src/videoTheme/__tests__/studioThemesFollowClassic.integration.test.ts` proves that mutating every Classic<sup>G4</sup> text role's<sup>G28</sup> size, weight, and color propagates through both Studio themes<sup>G26</sup>.

When resolving text roles<sup>G28</sup>, `_findTypefaceIssues` attaches a machine-readable `reason` to `VideoThemeIssue`: `"unmeasured-graphic-font"` when a graphic role<sup>G10</sup> points at a non-curated unmeasured face (`figtree`, `systemMono`), and `"unsupported-curated-style"` when a curated face<sup>G6</sup> receives an unbundled weight, italic style, or unsupported figure mode.

### 6.2 `ResolvedVideoTheme.hash` includes every text role's font, metric, and fallback digests

`getRoleDependenciesFromResolvedTiers` (`src/videoTheme/VideoThemeHashes/getRoleDependenciesFromResolvedTiers.ts`) walks every `typeStyle` token in canonical path order and emits a `FontRoleBinding`: curated roles record `assetSha256`, `metricsSha256`, `algorithmVersion: "text-layout-v1"`, `fontAlgorithmVersion: "glyph-advances-v1"`, disabled `features`, and sorted fallback digests; Classic<sup>G4</sup> roles record `algorithmVersion: "classic-compatibility-v1"` and the bundled `figtree-latin.woff2` digest when applicable. `VideoThemeHashes.fromContent` includes the resulting `typographySignature` in `ResolvedVideoTheme.hash`, so changing a font binary, metric record, or fallback mapping automatically changes the theme hash<sup>G29</sup> across previews, player acknowledgements, and exports.

### 6.3 Every render host loads all shipped fonts once per document and verifies curated SHA-256 digests

Rather than computing a per-film font closure<sup>G9</sup> by statically traversing scenes and rendering stock presets<sup>G24</sup> to guess which font weights a film needs (a design prototyped earlier on this branch and dropped because a missed role caused silent OS-font fallback and its per-film signature was unused in production), every host preloads the whole shipped font set up front.

`VideoFontSet` (`apps/ava-video-producer/src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet.ts`) freezes one sorted array of all 15 shipped files (`14` curated WOFF2s plus legacy `figtree-latin.woff2`, `211,636` bytes total), and `VideoFontSet.getHostAssets(loadBundledLegacyFonts)` returns either all 15 entries or the 14 curated entries (for `avandar-entry.tsx`, the Remotion entry that renders live Avandar web-app UI screens, which leaves legacy producer Figtree unloaded so it cannot collide with the Avandar app's own `Figtree Variable` UI font).

Six host entry points wrap their React trees in `FontHostProvider`: `src/stock-entry.tsx`, `src/avandar-entry.tsx`, `src/index.ts`, `src/showcase/render-entry.tsx`, `src/showcase/LivePlayer.tsx`, and `src/gallery/GalleryVideoTheme/GalleryVideoTheme.tsx`. Their rendered compositions and preview hooks (`FontReadinessGate` in `StockClip`, `ThemedStoryFilm`, `FilmComposition`, `DemoClip`, `MotionLabClip`, `TitleStudyClip`, and `HelperCardThumbnail`, plus `useDocumentFontReadiness` in `GatedLiveFilm` and `useStockPreviewFitState`) call `ensureFontAssets` (`src/textMetrics/loading/ensureFontAssets.ts`), which caches promises per document in a `WeakMap` keyed by `(cssFamily, weight, style, assetSha256)`.

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 100, 'rankSpacing': 80}}}%%
stateDiagram-v2
  [*] --> idle: FontReadinessGate mounts with host config
  idle --> ready: All host font keys already<br/>in document cache
  idle --> loading: Missing keys exist<br/>(Remotion acquires delayRender)
  loading --> ready: Every fetch, SHA-256 check,<br/>and FontFace.load succeeds<br/>(Remotion calls continueRender)
  loading --> error: fetch-failed, digest-mismatch,<br/>or face-load-failed<br/>(evicts in-flight cache,<br/>Remotion calls cancelRender)
  error --> loading: Next ensureFontAssets<br/>call retries evicted asset
```

> *Per-document font loading lifecycle in `ensureFontAssets` and `useDocumentFontReadiness`. Once a document verifies and registers all 14 or 15 shipped faces, later gates in the same document start synchronously in `ready` without re-fetching.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **idle** | Initial state before the gate checks the document font cache. |
> | **loading** | Fetching local font bytes, verifying SHA-256 digests, and registering `FontFace` objects. |
> | **ready** | All required host font keys are verified and registered in `document.fonts`. |
> | **error** | At least one font failed fetch, digest verification, or `FontFace.load()`; its in-flight cache entry is evicted for retry. |

**File: `apps/ava-video-producer/src/textMetrics/loading/ensureFontAssets.ts`**

```typescript {6-21}
async function _loadAndVerifyAsset<TFace extends FontFaceLike>(
  options: Readonly<LoadAndVerifyAssetOptions<TFace>>,
): Promise<void> {
  ...
  const bytes = await _fetchAssetBytes({ asset, url, fetchImpl });
  const actualSha256 = (await digestSha256(bytes)).toLowerCase();
  const expectedSha256 = asset.assetSha256.toLowerCase();
  if (actualSha256 !== expectedSha256) {
    throw _makeFontReadinessError({
      code: "digest-mismatch",
      fontId: asset.fontId,
      instanceId: asset.instanceId,
      message: `SHA-256 digest mismatch for ${asset.fontId}/${asset.instanceId} (${asset.publicPath}): expected ${expectedSha256}, got ${actualSha256}`,
    });
  }
  await _registerVerifiedFace({
    document: documentHost,
    asset,
    bytes,
    createFontFace,
  });
}
```

All 14 curated assets (`asset.source === "curated"`) always fetch bytes, verify their SHA-256 digest, and register through `face.load()` and `document.fonts.add(face)` (CSS Font Loading [4]) rather than `document.fonts.check`, preventing a race where Chromium paints a fallback glyph before a face finishes decoding. For the one legacy bundled asset (`figtree-latin.woff2`, `asset.source === "bundled"`), `_findExistingCssFace` first checks whether a matching CSS `@font-face` is already in `document.fonts` and awaits `face.load()` directly when present, falling back to the fetch-and-verify path otherwise. On hosts with `waitForProductFonts` and `needsProductFonts` (`avandar-entry`, `render-entry`, `LivePlayer`), `waitForProductFontReadiness` separately awaits product `Figtree Variable`.

On disk, three pipeline functions use the exact same `VideoFontSet.assets` list:
- **Isolated render staging (`scripts/lib/stageSelectedPublicAssets.ts`):** Copies all 15 files from the producer's `public/` root into a fresh temporary `publicDir`, verifying each file's on-disk SHA-256 before `COPYFILE_EXCL`, and rejects any storyboard<sup>G25</sup> media path that collides with `fonts/` or a reserved font path.
- **Plan fingerprinting (`scripts/lib/planHelpers/fingerprintFontAssetHelpers.ts`):** `hashFontSetFromRoot` hashes the actual on-disk bytes of all 15 font files (rejecting symlinks and missing files), and `listBuiltInThemeFilesFromRoot` hashes all `themes/*.theme.json` files into `rendererSha256`. Changing any font or built-in theme invalidates cached `video preview` manifests.
- **Delivery metadata (`scripts/showcase/getDeliveryThemeFromFilm/getDeliveryThemeFromFilm.ts`):** Records `{ themeId, themeHash, themeDraft?, fontSetDigest }` in `delivery.json`, where `fontSetDigest` is a single canonical SHA-256 over all 15 shipped asset and metric digests (`makeFontSetDigestFromAssets`), identical across films.

## 7. Validating stock motion labels where they paint without per-preset Classic branches

This strand covers the largest portion of the diff (1,558 changed files under `apps/ava-video-producer/src/stock/`): how every stock preset<sup>G24</sup> validates its text against its painted container and canvas, why the declared-slot architecture was replaced, how profile dispatch stays out of presets, and which seven presets changed geometry.

### 7.1 How `getRenderedTextFitReport` checks every painted stock label in one static render pass

A reviewer familiar with the earlier design proposal might expect each stock preset<sup>G24</sup> to export a separate slot-producer function that preflight<sup>G18</sup> calls alongside the renderer. **There are no declared slot producers<sup>G7</sup>.** Every stock preset checks its text at the exact JSX site that paints it: preflight renders `<StockGraphic>` to static markup in Node via `react-dom/server` inside a `TextFitCollectorContext`, and every text primitive (`Text`, `FitText`, `LiteralDataText`, `MeasuredSvgText`, `Pill`, `Eyebrow`, `Caption`, `CircleNode`, `StockLabel`, or a direct `measureSlotForPaint` call) reports the `TextSlot` it is about to draw. Because preflight executes the preset's own drawing code, a preset's container coordinates, transforms, and text role<sup>G28</sup> cannot drift out of sync with its fit check.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 500}}}%%
flowchart TD
  S1["Step 1. contract.inputSchema.safeParse<br/>validates structural input and defaults"]
  S2["Step 2. getTextFitFramesFromCoverage<br/>selects 19 sampled frames or all 180 loop frames"]
  S3["Step 3. renderToStaticMarkup + TextFitCollectorContext<br/>executes StockGraphic and collects every painted TextSlot"]
  S4["Step 4. _buildSlotKey per-check memo + withContainer<br/>deduplicates repeated static slots<br/>and applies stroke and corner insets"]
  S5["Step 5. getTextFitInsideOwnBounds + getStockTextLayoutFromSlot<br/>clips to 960x600 canvas and splits Classic from Curated validation"]
  S6["Step 6. createTextFitCollector.toReport + _toFilmIssue<br/>deduplicates issues by slot, reason, and field with input. prefix"]

  S1 --> S2 --> S3 --> S4 --> S5 --> S6
```

> *Paint-measured<sup>G17</sup> stock text fitting runs the preset's live React tree in Node and memoizes identical `TextSlot` payloads across frames within one call.*

#### Step 1. `contract.inputSchema.safeParse`

Validates the stock request's structural Zod schema (field lengths, counts, enums, reference integrity, and arithmetic rules). All 53 legacy Arial/Courier width refinements were removed from `*.schema.ts` and moved to drawing-site `classicReference` hints, so a schema gate never rejects text that fits a narrower curated font<sup>G6</sup>. Structural errors return immediately as `invalid-input` issues at their field path.

#### Step 2. `getTextFitFramesFromCoverage`

Chooses which loop frames<sup>G15</sup> to render. Interactive Motion Atlas<sup>G16</sup> editing passes `frameCoverage: "sampled"` (`DEFAULT_TEXT_FIT_FRAMES`: 19 frames `0, 10, 20, ..., 170, 179`), while CLI validation, preview, render, and MP4 export pass `frameCoverage: "all"` (all 180 loop frames). Skipping `"all"` on export would let a mid-beat overflow slip between sampled frames.

#### Step 3. `renderToStaticMarkup` with `TextFitCollectorContext`

Renders `<VideoThemeProvider><TextFitCollectorContext.Provider value={collector}><StockGraphic ... frame={frame} /></TextFitCollectorContext.Provider></VideoThemeProvider>` for each selected frame. While a collector is mounted, a failing primitive records its `TextSlotIssue`s and returns `null`/`undefined` so rendering continues and collects every failing slot on that frame. During live drawing (no collector mounted), the same primitives throw `buildOwnBoundsIssuesMessage(issues)` instead of painting overflowing curated text. If an unexpected exception throws during static rendering and no fit issues were collected, `_withRenderFailure` converts it into an `invalid-input` issue on `slotId: "render"`.

#### Step 4. `_buildSlotKey` memoization and `withContainer`

Before calling `getTextFitInsideOwnBounds`, `getRenderedTextFitReport` checks a call-scoped `measuredSlots = new Map<string, StockTextLayoutResult>()` keyed by `_buildSlotKey(slot)`.

**File: `apps/ava-video-producer/src/stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport.tsx`**

```typescript {1-10,16-23}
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
...
export function getRenderedTextFitReport(
  options: Readonly<Options>,
): TextFitReport {
  ...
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

Standard `JSON.stringify` collapses `NaN`, `Infinity`, and `-Infinity` to `null` and `-0` to `0`, which would falsely merge distinct invalid inputs in the memo; `_buildSlotKey` tags those values as `{ number: ... }` so slots share a result only when every input to measurement is identical. Prior to memoization, presets that re-measured stationary slots carrying multiple witness<sup>G30</sup> strings (additional candidate states checked inside the same box, such as animated counter values or alternate labels) on every frame took over a second (`LinkedParameterRehearsal` dropped from `1,172.3 ms` to `139.1 ms` on Figtree Studio, and an all-frame pass across all 170 presets dropped from `101.0 s` (`100,953 ms`) to `64.1 s` (`64,081 ms`)).

When a primitive supplies `hint.container` (`{ left, top, width, height, radius, stroke }`), `withContainer` narrows the rectangle by `stroke + getRoundedRectInsetFromTextSlot(...)` (elliptical corner-arc clearance at the text's vertical ink band, rounded outward to `1/64 px`). Moving SVG groups pass canvas-space coordinates or `offset` for measurement and local `position` to painters; groups entering from outside the canvas edge check their settled position against the canvas so entrance animations are not misclassified as overflow.

#### Step 5. `getTextFitInsideOwnBounds` and `getStockTextLayoutFromSlot`

`getTextFitInsideOwnBounds` clips `slot.availableBounds` (defaulting to the `960 x 600` stock viewBox) to `[0..960, 0..600]`, then calls `getStockTextLayoutFromSlot`, which branches on `style.profile`:

| Side | Profile | What is checked | What is deliberately ignored |
| --- | --- | --- | --- |
| Classic<sup>G4</sup> (`getClassicStockTextLayout`) | `"classic"` | Authored `FitText` width/line budgets and `classicReference` (`arial`/`courier` width gates migrated from `develop` schemas) under `classicValidation` (`target` or `unbounded`) | `availableBounds`, `container`, `unsupportedGeometry`, and `envelopeTexts` (preserves Classic<sup>G4</sup> parity; Classic has no positional box check) |
| Curated (`_getGenericLayout`) | `"generic"` | `unsupportedNumericDomain`, `unsupportedGeometry` (rough sketch outlines and overshooting motion curves), canvas/container `availableBounds` (including ink overhangs and half-stroke outset), `line-overlap`, `word-overflow`, `line-overflow`, `height-overflow`, and up to 64 animated `envelopeTexts` | Neighboring shapes and adjacent sibling labels (explicitly out of scope; checked visually) |

#### Step 6. `createTextFitCollector.toReport` and `_toFilmIssue`

`createTextFitCollector` records every failing frame in `issueFrames` (keyed `slotId|reason`), deduplicates reported issues by `slotId|reason|field`, and retains one layout per `slotId`. `_toFilmIssue` in `evaluateStockRequestTextFit.ts` prepends `["input"]` to `issue.fieldPath` so CLI errors and Motion Atlas<sup>G16</sup> diagnostics both name the exact field (for example `input.nodes.0.label`).

#### 7.1.1 Why static-frame memoization cannot miss a frame-specific failure

The memo sits inside `getRenderedTextFitReport` rather than across requests, and its key serializes the full `TextSlot`, including `x`, `y`, `availableBounds`, `text`, and `envelopeTexts`. A stationary label painted identically on frames 0 through 179 hashes to one key and measures once, while `createTextFitCollector` still runs `_createRecorder` on every frame and logs every failing frame index in `issueFrames`. A moving label whose `x`, `y`, or container box changes on frame 40 produces a distinct key and measures freshly at that pose.

#### 7.1.2 Why Classic themes keep exact `develop` admission without a second schema

Every `develop` width refinement was moved from `*.schema.ts` to the drawing site's `classicReference: { fontId, fontSize, width }` and `classicValidation`. Under `profile: "classic"`, `getClassicStockTextLayout` measures against `ClassicTextMetrics` using `classicReference` and ignores `availableBounds` and `container`. Native SVG labels that `develop` never bounded carry `classicValidation: { policy: "unbounded" }`. Both Classic<sup>G4</sup> admission and Classic SVG markup therefore agree with `develop`, while curated themes check the exact same label against its painted container and canvas.

### 7.2 Targeted stock diagnostics handle transparent strokes, overshooting curves, and invalid globe coordinates

Three edge cases surfaced during preset validation required explicit diagnostic rules.

#### 7.2.1 Transparent strokes no longer reduce label box width

##### The Problem

Container primitives with their own stroke-opacity setting (`Pill`, `getPillTextSlot`, `StatusBadge`, `CohortBadge`, `SourceChip`, `RadialHub`, and `RouteSummaryCard`) unconditionally subtracted half their stroke width from their label's inner box even when `strokeOpacity` was `0` or the stroke color carried zero alpha (`#00000000`). A label could fail `word-overflow` against an invisible outline.

##### The Solution

`getStrokeInsetFromPaint` checks both `opacity > 0` and `@mantine/core`'s `toRgba(color).a > 0`:

**File: `apps/ava-video-producer/src/stock/textFit/getStrokeInsetFromPaint/getStrokeInsetFromPaint.ts`**

```typescript {6}
export function getStrokeInsetFromPaint({
  inset,
  opacity,
  color,
}: Readonly<{ inset: number; opacity: number; color: string }>): number {
  return opacity > 0 && toRgba(color).a > 0 ? inset : 0;
}
```

A fully transparent stroke (for example `strokeWidth: 2`, `inset: 1`, `opacity: 1`, `color: "#00000000"`) returns `0`. Any visible stroke, including faint partial alpha (`color: "#9fefca20"`, `a > 0`), insets by its full `inset = 1` because fit checks certify geometry rather than visual contrast. Unreadable color formats default to opaque (`a = 1` in `toRgba`), keeping the conservative inset. Containers without an opacity setting (~15 unconditional-stroke sites) still inset unconditionally.

#### 7.2.2 Overshooting motion curves report `unsupported-geometry` naming the curve

##### The Problem

When a theme sets an overshooting cubic-bezier curve (control points leaving `[0, 1]`), a traveling label in `CoordinateQualityTriage` can swing past the canvas edge between sampled frames or collapse its clipped `availableBounds` to negative width, surfacing a misleading `invalid-input` error on `availableBounds` instead of pointing at the easing curve.

##### The Solution

`TriageRowToken` calls `getUncertifiedMotionEasingFromTheme({ theme, kinds: ["travel"], neighbors: [] })` and sets `unsupportedGeometry: "scale-arrive"` plus `unsupportedGeometryField: "motion.travel.easing"` (or `"motion.easingProfiles.<name>"`). Both `getSingleLineTextLayout` (which handles single-line `<Text>` slots such as `TriageRowToken`, called by `getStockTextLayoutFromSlot`) and `getStockTextLayoutFromSlot` (for wrapped slots) check `unsupportedGeometry` before `getSingleLineBoundsInputIssues`, and `buildMotionCurveMessageFromSlot` formats: `Motion curve <field> can leave the 0 to 1 range, so this moving text cannot be checked. Use a curve that stays between 0 and 1.` Classic<sup>G4</sup> ignores `unsupportedGeometry`. Under curated themes, rough sketch boxes (`sketch.box` or `sketch.shape` with roughness > 0) likewise report `unsupported-geometry`, and `KernelDensitySpread` reports `unsupported-numeric-domain` when an effective radius hull falls outside `[1e-6, 1e21)`.

#### 7.2.3 Out-of-range coordinates in `FictionalConflictGlobe` report a validation issue instead of crashing

##### The Problem

In Zod 4, `too_big` issues are continuable, so `FictionalConflictGlobe.schema.ts`'s `superRefine` still ran `projectGlobePoint` on `|latitude| > 90` and threw an uncaught exception during preflight<sup>G18</sup> instead of returning a field-attributed validation error.

##### The Solution

`FictionalConflictGlobe.schema.ts` moved endpoint projection into a second `.superRefine(..., { when: (payload) => payload.issues.length === 0 })`, keeping duplicate incident-ID and shortest-sweep checks in the first `superRefine`. Out-of-range latitudes now return an ordinary `invalid-input` issue at `input.incidents.N.latitude`.

### 7.3 Shared `Painted*` wrappers and Oxlint rules keep Classic-versus-curated branches out of stock presets

Early preset migrations duplicated `fitted.profile === "classic" ? <ClassicFitText .../> : <GenericFitText .../>` across 85 files (88 branches). Three profile-hiding wrappers now own that dispatch inside the primitive layer:

- `PaintedFitText` (`src/stock/primitives/FitText/PaintedFitText/PaintedFitText.tsx`): accepts `fitted: StockTextLayout | undefined`, optional `position?: { x?: number; y?: number }` for moving SVG groups, and optional `color`; dispatches internally to `ClassicFitText` or `GenericFitText`.
- `PaintedLiteralDataText` (`src/stock/primitives/LiteralDataText/PaintedLiteralDataText/PaintedLiteralDataText.tsx`): same contract for exact literal strings, reading `tokens.color.highlight` only on the curated branch so Classic<sup>G4</sup> text without whitespace markers does not mark `color.highlight` as used.
- `PaintedSvgText` (`src/stock/graphics-common/PaintedSvgText/PaintedSvgText.tsx`): returns its authored native `<text>` `children` untouched under Classic<sup>G4</sup> and renders `GenericText` from explicit curated presentation props under Curated.

**File: `apps/ava-video-producer/src/stock/primitives/FitText/PaintedFitText/PaintedFitText.tsx`**

```typescript {9-23}
export function PaintedFitText({
  fitted,
  position,
  color,
}: Readonly<Props>): ReactNode {
  if (!fitted) {
    return null;
  }
  const slot = {
    ...fitted.slot,
    x: position?.x ?? fitted.slot.x,
    y: position?.y ?? fitted.slot.y,
  };
  const fill = color ?? slot.role.color;
  return fitted.profile === "classic" ? (
    <ClassicFitText fitted={{ ...fitted, slot }} color={fill} />
  ) : (
    <GenericFitText
      fitted={{ ...fitted, slot }}
      color={fill}
      slotId={slot.slotId}
    />
  );
}
```

Two new Oxlint rules in `eslint/video-theme-preset-guards.mjs` (registered in `eslint/video-theme-restrictions.js`) enforce this boundary across all non-test files under `src/stock/presets/`:
- `video-theme/no-preset-painter-imports` forbids importing `ClassicFitText`, `GenericFitText`, `ClassicLiteralDataText`, `GenericLiteralDataText`, or `GenericText`.
- `video-theme/no-preset-profile-branches` forbids comparing `*.profile` with `"classic"`/`"generic"` or `*.source` with `"curated"`.

Seventy-nine `profile ===` checks and 25 no-effect `source === "curated"` checks were folded out. Exactly **22 `no-preset-profile-branches` exemptions across 22 files** under `src/stock/presets/` remain (21 preset-specific files plus `src/stock/presets/legacy/getCounterEnvelopeTexts.ts`), along with **1 `no-preset-painter-imports` exemption** on `DecisionFork/ForkLabel/MeasuredForkLabel.tsx` (for its `GenericText` import), each carrying an explicit `oxlint-disable-next-line` reason documenting the Classic<sup>G4</sup> parity difference it preserves (9 `profile` branches such as frozen monospace route-pill width in `TraversalRouteSummary`, conservative per-character positions in `ProseMeasurementLedger` and `UtteranceToModelDraft`, and frozen underline length in `CitationUnderline`; and 13 `source === "curated"` branches for Studio-only container geometry or Classic-only SVG markup parity). Unused disable comments fail lint.

### 7.4 Seven preset geometry fixes make all 170 default stock inputs pass both Studio themes

Across all 170 stock presets<sup>G24</sup>, seven presets required geometry adjustments so shipped defaults fit both `figtree-studio` and `inter-studio` without shortening copy:

- **Three approved Classic<sup>G4</sup> visual corrections (applied under Classic and Studio alike):**
  1. `SchemaColumnEvolution` (`EvolutionHeader.tsx`): defers painting the added header label until the column header finishes opening (`expansion === 1`, frame 48 at default tempo), then fades it in with `motion.reveal`.
  2. `WorkDecomposition` (`WorkCutLinesAndParentLabel.tsx`): wraps the parent title at `480` (`500 - 20`) instead of `540` so it stays inside the slab's horizontal span (`x 90.5..589.5`).
  3. `NestedDrilldownWindow` (`getDrillRecordLayoutFromInputAndFrame.ts`, `DrillRecord.tsx`): clamps receding non-detail slip heights to their label's measured bottom plus half-stroke (capped at starting height `40`).
- **Four Studio-only shape adjustments (Classic<sup>G4</sup> markup unchanged):**
  1. `PooledDonorAllocation` (`useDonorTokenPresentation.ts`, `DonorRequestOrdinal.tsx`): extends the earmark tag 1 unit lower (`V21`) and grows ordinal bounds from height 9 to 10 under curated roles, eliminating `< 1/64 px` rounding overflow while tokens move.
  2. `ComputeCapacityConsolidation` (`HostBay.tsx`): folds emptied host bays to `Math.min(16, capacityHeight)` instead of `8` under curated roles so 12-unit Studio digits clear the bay top.
  3. `ReleaseRepairObligations` (`getReleaseNotchTipXFromFontId.ts`): deepens the margin notch from `16` to `20` under curated roles (`changed` fixture).
  4. `CapabilityMatrix` (`getCapabilityColumnFocusBox.ts`): raises the focus frame top by 1 unit under curated roles (`changed` fixture under Inter Studio).

With these fixes in place, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts` asserts that all 170 stock defaults pass both `figtree-studio` and `inter-studio` with no overlap allowlist, and no temporary migration comparator script remains on `HEAD`.

## 8. Shared storyboard stage layouts and single-pass CLI validation

This strand covers storyboard<sup>G25</sup> stage scenes<sup>G22</sup> (`1600 x 1000` canvas), caption reservation, and how CLI commands run preflight<sup>G18</sup> without repeating work.

### 8.1 Pure scene layout modules share stage geometry between scenes and preflight without duplicating it in the storyboard schema

Rather than duplicating stage geometry constants inside `storyboardSchema`'s refinement alongside `evaluateStageShotTextFit` (a split prototyped earlier on this branch and then collapsed into one shared pass), `validateStoryboard` enforces only structural and non-text theme rules (unique IDs, safe scene height after caption reservation, 1600x840 `avandar`/`continuity` rules, shot transition timing and wipe stagger under the shot theme's motion, exit frames, and narration/SFX bounds).

All stage, caption, and stock text fitting runs through `getStoryboardTextFitReport`, calling nine pure, hook-free layout modules (seven colocated beside their scene components plus `GraphLayout` and `CaptionLayout` in `src/scenes/layout/`). Every layout function receives `text: ResolvedVideoSemantic["text"]` and reads `text.stage.<role>` directly so scenes (`tokens.text`) and preflight<sup>G18</sup> (`theme.semantic.text`) use the same role mapping and stay visible to the `every-token-has-a-reader` test (which fails if a defined theme token has no reader):

- `SceneHeaderLayout.fitTitle` (`src/scenes/SceneShell/SceneHeader/SceneHeaderLayout.ts`) for the shared heading across `graph`, `flowchart`, `metric`, `typography`, `bar-comparison`, `brand-lockup`, and `stock` shots (`shots.N.props.title`).
- `BarComparisonLayout` (`src/scenes/BarComparisonScene/BarComparisonLayout.ts`) for hero figures (`shots.N.props.panels.M.value`).
- `TiltedWindowLayout` (`src/scenes/TiltedWindowScene/TiltedWindowLayout.ts`) for headlines and racing counters.
- `TypographyLayout.fitLines` (`src/scenes/TypographyScene/TypographyLayout.ts`), `MetricLayout` (`src/scenes/MetricScene/MetricLayout.ts`, attributing overflow to `label` or `detail` at the smallest metric step before falling back to `value`), `MediaLayout` (`src/scenes/MediaScene/MediaLayout.ts`), `GraphLayout` (`src/scenes/layout/GraphLayout.ts`), `BrandLockupLayout` (`src/scenes/BrandLockupScene/BrandLockupLayout.ts`), and `CaptionLayout` (`src/scenes/layout/CaptionLayout.ts`).

`getGenericStageStyleFromRole` returns `undefined` for Classic<sup>G4</sup> roles, keeping `TextLayout`, `MetricStackLayout`, and `StageTheme.getStageTextStyle` on frozen Classic calculations and CSS properties.

### 8.2 Tilted-window counters check worst-case formatted values across their range and refuse overflow under curated themes

#### The Problem

A racing pair counter in `TiltedWindowScene` animates continuously from `from` to `to` with decimal precision and a unit suffix. Previously, when a counter was too wide to fit its window even at its smallest legible size, preflight<sup>G18</sup> accepted the storyboard<sup>G25</sup> and `RaceCounter` drew the counter at its largest target size (`10%` of scene height), overflowing the column.

#### The Solution

`TiltedWindowLayout.fitCounter` shares one sizing rule between `RaceCounter.tsx` and `_evaluateTiltedPairs` in `src/showcase/textFit/evaluateBarOrWindowShot.ts`:

**File: `apps/ava-video-producer/src/scenes/TiltedWindowScene/TiltedWindowLayout.ts`**

```typescript {17-36}
function _fitCounter({
  counter,
  side,
  width,
  height,
  text,
}: Readonly<CounterFitOptions>): {
  fontSize: number;
  isCurated: boolean;
  fits: boolean;
} {
  const role = text.stage.windowHeadline;
  const targetSize = height * RACE_COUNTER_FIT.heightFraction;
  const isCurated = Boolean(
    TextLayout.measureTextRun({ text: "0", fontSize: targetSize, role }),
  );
  if (!isCurated) {
    return { fontSize: targetSize, isCurated: false, fits: true };
  }
  const minFontSize = Math.max(
    RACE_COUNTER_FIT.minFontSize,
    Math.floor(targetSize * RACE_COUNTER_FIT.minSizeFraction),
  );
  const fitted = TextLayout.fitCounterRange({
    from: counter.from ?? 0,
    to: counter.to,
    precision: counter.precision ?? 1,
    unit: counter.unit,
    width: PAIR_BOXES[side].width * width,
    maxFontSize: targetSize,
    minFontSize,
    role,
  });
  return fitted
    ? { fontSize: fitted.fontSize, isCurated: true, fits: true }
    : { fontSize: minFontSize, isCurated: true, fits: false };
}
```

Under Classic<sup>G4</sup> (`!isCurated`), `fitCounter` returns `{ fontSize: targetSize, isCurated: false, fits: true }` unchanged. Under curated roles, `TextLayout.fitCounterRange` calls `getCounterRangeCandidates` (`src/scenes/layout/getCounterRangeCandidates.ts`), which analytically generates worst-case candidate strings across sign, digit counts, grouping separators, decimal precision, and widest proportional digit instead of enumerating animation frames, then searches integer sizes downward from `floor(targetSize)` to `ceil(minFontSize)`.

**Worked example on a `1600 x 1000` canvas in `figtree-studio` (`targetSize = 100 px`, `minFontSize = 50 px`):**
- `{ from: 0, to: 11.7, precision: 1, unit: "s" }` fits at full target size: `{ fontSize: 100, isCurated: true, fits: true }`.
- `{ from: 0, to: 999999.9, precision: 1, unit: " req/s" }` steps down until all candidate strings fit: `{ fontSize: 89, isCurated: true, fits: true }`.
- `{ from: 0, to: 999999999.9, precision: 1, unit: " records/second" }` fails even at `50 px`: `{ fontSize: 50, isCurated: true, fits: false }`. Preflight<sup>G18</sup> refuses the storyboard<sup>G25</sup> at `shots.N.props.pair.0.counter`, and if rendered directly without preflight, `RaceCounter` draws at `50 px` instead of overflowing at `100 px`.

### 8.3 CLI commands load one theme snapshot and run preflight once while keeping benchmarked interactive caches

Previously, `video render`, `video preview`, `motion render`, and `motion preview` each re-loaded `VideoThemeSnapshot` and re-ran full-loop text-fit preflight<sup>G18</sup> inside their inner render helpers after the entry point had already checked the same plan.

`runVideoCommand` (`scripts/video/runVideoCommand.ts`) now loads `VideoThemeSnapshot` once in `_runValidatedCommand`, passes it to `validate({ plan, workspace, theme })` (which runs `assertTextFitReport(getStoryboardTextFitReport({ frameCoverage: "all", ... }))`, then `makeStoryboardSchemaFromOptions`, then asset/media checks), and forwards the same snapshot to `runPictureCommand` -> `preview()` / `render()` / `runPictureRender()` with zero repeat text-fit passes. `runMotionCommand` similarly loads one snapshot and validates every selected request once inside `MotionRequests.fromArgs` (`frameCoverage: "all"`), with no repeat checks in `previewMotionRequests` or `renderMotionRequests`. `ThemedStoryFilm` (`src/storyboard/ThemedStoryFilm.tsx`) keeps its own `useMemo` preflight<sup>G18</sup> for direct Remotion Studio previews.

`makeCaptionFilesFromRequest` (`scripts/showcase/makeCaptionFilesFromRequest/makeCaptionFilesFromRequest.ts`) loads the film with the same theme id and unsaved draft patch that an MP4 export sends, runs `getStoryboardTextFitReport` (returning HTTP `400` with the report on failure), and applies `ContinuityThemePlans.fromVideoThemeSnapshot` before building `.srt` cues so downloaded captions match the themed MP4's camera and beat timing.

Two runtime caches were evaluated with measurements and kept:
- `LAST_RENDER` (`WeakMap<VideoThemeSource, Partial<Record<TextFitFrameCoverage, CacheEntry>>>` in `src/stock/textFit/getStockFitFromParsedRequest.ts`): eliminates a duplicate render when `FilmComposition` checks right after `useGatedFilmReadiness` and when `renderFilm` runs right after `_startExport`.
- `STOCK_FIT_REPORT_CACHE` (256-entry `Map` in `src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts`): eliminates 1 to 2 duplicate renders per Motion Atlas<sup>G16</sup> interaction because `ThemeDrafts.toSnapshot` creates a new `VideoThemeSource` object per hook call, preventing `LAST_RENDER` from hitting across gallery cards, the preview dialog, and A -> B -> A theme switches.

## 9. Live typography editing and export gating in the Motion Atlas

This strand covers how the Motion Atlas<sup>G16</sup> browser app (`src/videoThemeEditor/`, `src/gallery/`, `src/showcase/`, and `scripts/showcase/`) surfaces font capabilities and fit issues live, enforces safe MP4 exports, handles concurrent theme file edits, and keeps product previews offline. Visual captures of every named control appear in §11.

### 9.1 Font pickers read the registry and capability errors classify by reason code

`getFontPickerOptionsFromRegistry` (`src/videoThemeEditor/controls/getFontPickerOptionsFromRegistry.ts`) generates every font dropdown from `VIDEO_FONT_REGISTRY`. Curated faces display their admitted capabilities (`Figtree Studio (Measured · 400/500/600/700 · tabular)`), Classic<sup>G4</sup> measured faces show `(Classic, measured widths)`, and stage-only faces show `(Classic, stage only)`. On graphic text roles<sup>G28</sup> (`text.graphic.*` and `atomic.fontFamily.*` tokens linked to graphic roles<sup>G10</sup>), `requireGraphicMeasured: true` hides stage-only options unless the current draft already holds one.

When a draft fails theme resolution (for example, a stored draft pointing a graphic font token at `figtree`, or a curated role<sup>G6</sup> set to weight `900`), `capabilityIssueGuidance.ts` classifies the error from `VideoThemeIssue.reason` via an exhaustive `ts-pattern` match rather than matching English error text:

**File: `apps/ava-video-producer/src/videoThemeEditor/FontFitStatus/capabilityIssues/capabilityIssueGuidance.ts`**

```typescript {2-13}
function _getCapabilityKind(issue: Readonly<VideoThemeIssue>): CapabilityKind {
  return match(issue.reason)
    .returnType<CapabilityKind>()
    .with("unmeasured-graphic-font", () => {
      return "unmeasured-font";
    })
    .with("unsupported-curated-style", () => {
      return "weight";
    })
    .with(undefined, () => {
      return issue.path.endsWith(".weight") ? "weight" : "other";
    })
    .exhaustive();
}
```

`createProposedCapabilityFixesFromIssues` generates up to three one-click candidate drafts (prioritizing weights `400`, `600`, `700` before font replacements on weight errors) and validates every candidate with `DraftThemeResolution.isThemeDraftValid` before showing its **Apply fix** button. `findLinkedCapabilityIssueForRow` maps errors on `text.graphic.*` roles back to the linked `atomic.fontFamily.*` row in **Look and feel** so the offending picker highlights in red.

### 9.2 Edits run immediate current-item fit checks alongside a background catalog Web Worker

Editing any typography or geometry token triggers two independent fit loops:

1. **Immediate current-item check:**
   - For stock motions, `useStockPreviewFitState` builds a scoped snapshot<sup>G21</sup> (`stock-<presetId>`), runs `getStockRequestTextFitReport` (cached in `STOCK_FIT_REPORT_CACHE`; background cards pass `isDeferred: true` through `useDeferredValue`), and checks `useDocumentFontReadiness()`. When the draft fails capability or text fit, or while fonts are loading, `useStockLastValidFrame` keeps the last valid SVG visible behind a **Stale preview<sup>G23</sup>** banner (`[data-stale-preview="true"]`), and `useProposedFitFixes` computes up to three verified **Apply fix** actions.
   - For compositions and sample films, `GatedLiveFilm` runs `getFilmTextFitReport` and `useDocumentFontReadiness(hasProductShotsInStoryboard)` inside the live player iframe and retains its last valid frame behind the iframe stale banner on failure.
2. **Background Web Worker catalog check (`useCatalogFitReport` in `MotionWorkspace`):**
   - Replaces an earlier unreachable single-item re-check shortcut (which only ran when `Worker` was absent).
   - Keyed by `revision = "${themeId}:${result.theme.hash}:${isBuiltInDraft ? "1" : "0"}:${JSON.stringify(overridesPayload)}"`.

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 100, 'rankSpacing': 80}}}%%
stateDiagram-v2
  [*] --> idle: Capability invalid or draft unresolved
  idle --> debouncing: Valid theme revision arrives<br/>(250 ms timer)
  debouncing --> checking: Timer fires, spawns<br/>catalogFit.worker.ts<br/>(3 fixtures per chunk)
  checking --> debouncing: Draft changes,<br/>worker.terminate()<br/>cancels stale run
  checking --> complete_ok: All 647 non-legacy<br/>fixtures fit
  checking --> complete_errors: One or more fixtures fail,<br/>View all errors opens<br/>async fix verifier
  complete_ok --> debouncing: Draft changes
  complete_errors --> debouncing: Draft changes
```

> *Background catalog fit lifecycle in `useCatalogFitReport`. The worker checks 647 built-in fixtures (`excludeLegacyScriptStressFixtures: true`) in three-fixture chunks, cancelling in-flight runs via `worker.terminate()` whenever the draft changes.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **idle** | Worker is suppressed because the draft is unresolved or has capability errors<sup>G2</sup>. |
> | **debouncing** | Waiting 250 ms after a theme revision change before starting a worker run. |
> | **checking** | `catalogFit.worker.ts` is evaluating built-in fixtures in three-fixture chunks. |
> | **complete_ok** | All 647 non-legacy built-in fixtures fit the current draft. |
> | **complete_errors** | At least one fixture failed; expanding **View all errors** runs async fix verification. |

On `figtree-studio` at `HEAD`, the worker reports `643 of 647 fit · 4 don't fit this theme yet` (the four failures are intentionally dense/stress fixtures such as `pipeline-step-splice:whitespace` and `nested-drilldown-window:dense`, while all 170 default fixtures pass). Expanding **View all errors** runs `startCatalogFixVerification` asynchronously in idle chunks to verify up to three catalog-wide one-click fixes.

### 9.3 Save policy separates invalid themes from overflowing content while `ThemeExportState` gates every MP4

`FontFitStatus.getThemeSavePolicy` distinguishes two failure classes:
- **Capability errors<sup>G2</sup> (`hasCapabilityIssues`):** `canSave: false`. **Save** and **Save as new theme** stay disabled with status **Fix the marked settings before saving.** because the theme document itself is invalid.
- **Content-fit errors only:** `canSave: true` with `hasFitWarning: true`. `FitSaveWarning` tells the author they can save their work-in-progress theme while previewing or exporting that animation stays blocked until the highlighted settings fit.

Export gating is strict on every surface:
- Stock modals compute `canExport = !hasIssues && isFitReady`, disabling **Download MP4** while any capability, fit, or font-readiness check fails.
- Composition modals rely on `ThemeExportState.getThemeExportState` (`src/continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState.ts`), which disables **Download MP4** (showing **Loading preview…** or **Applying design tokens<sup>G8</sup>…**) until the live player iframe posts a `film-theme` message matching `expectedRequestKey`, `expectedHash`, `fitOk === true`, and `fontsReady === true`. Refusals (`text-fit-failed`, `font-load-failed`, `theme-unresolvable`, `theme-issues`, `draft-issues`, `payload-too-large`, `payload-unreadable`, `film-unsupported`) transition immediately to `{ kind: "refused", reason }`. On the server, `_startExport` and `renderFilm` both re-run `getFilmTextFitReport({ frameCoverage: "all" })` before rendering.

```mermaid
%%{init: {'themeVariables': {'fontSize': '14px'}, 'flowchart': {'nodeSpacing': 100, 'rankSpacing': 220, 'wrappingWidth': 500}}}%%
stateDiagram-v2
  direction LR
  [*] --> pending: Draft edited or<br/>film opened
  pending --> ready: Iframe posts film-theme with matching requestKey,<br/>hash, fitOk true, and fontsReady true
  ready --> pending: Author edits theme or switches scope
  pending --> refused: Draft invalid, hash missing,<br/>fitOk false, or film-theme-error
  refused --> pending: Author edits theme to resolve error
  pending --> timed_out: Player does not answer within export timeout
  timed_out --> pending: Author edits theme or reloads preview
```

> *Composition export gate lifecycle in `ThemeExportState.getThemeExportState`. **Download MP4** enables only in `ready`, after the live player iframe confirms matching request identity, theme hash<sup>G29</sup>, text fit, and loaded fonts.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **pending** | Waiting for the iframe's acknowledgement for the current `requestKey` and `expectedHash`. |
> | **ready** | Live player confirmed `fitOk: true` and `fontsReady: true` for the current hash, so **Download MP4** is enabled. |
> | **refused** | Export blocked with a named `ThemeRefusalReason` (`draft-issues`, `text-fit-failed`, `font-load-failed`, or another refusal code). |
> | **timed_out** | Acknowledgement timer expired before the iframe answered the current request. |

### 9.4 Optimistic concurrency guards theme saves and offline shims keep product previews local

`useStoredDraft` persists unsaved edits in `localStorage` under `video-theme-draft:v1:<themeId>` together with `baseHash` (the file's SHA-256 hash when editing started). `handleThemeRequest` (`scripts/showcase/handleThemeRequest/handleThemeRequest.ts`) enforces same-origin checks and returns `428` if `If-Match` is omitted, while `createThemeStore` (`scripts/showcase/createThemeStore/createThemeStore.ts`) enforces the 256 KB limit (`413`), reserved-ID rejection (`unsaved-draft`), `403` on built-in themes, per-theme serialized writes, and optimistic concurrency via `If-Match` (`409` on hash mismatch). When `themes/*.theme.json` changes on disk, `runShowcaseServer.ts` publishes an SSE reload event on `/events`; after reload, `StoredDraftRecords.isRecordChangedOnDisk` detects `record.baseHash !== fileHash`, disables **Save**, and shows `ChangedOnDiskBanner` (**Keep my edits**, **Discard my edits**, or **Reload from file**).

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 170, 'rankSpacing': 100}}}%%
stateDiagram-v2
  [*] --> clean: Loaded theme file matches<br/>empty browser draft
  clean --> dirty: Author edits a token<br/>(stores draft +<br/>baseHash)
  dirty --> clean: Save succeeds<br/>(If-Match matches)<br/>or author clicks Discard
  dirty --> changed_on_disk: Disk edit triggers<br/>SSE reload and<br/>baseHash differs<br/>from fileHash
  changed_on_disk --> dirty: Keep my edits or<br/>Reload from file<br/>rebases baseHash<br/>onto latest file
  changed_on_disk --> clean: Discard my edits<br/>drops draft and<br/>adopts disk file
```

> *Custom theme conflict lifecycle across `useStoredDraft`, `themesWatcher`, and `createThemeStore`. **Save** stays disabled in `changed_on_disk` until the author chooses how to reconcile local edits with the new file hash.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **clean** | No unsaved edits in `localStorage` for this theme. |
> | **dirty** | Unsaved edits exist and their recorded `baseHash` still matches the loaded file on disk. |
> | **changed_on_disk** | File changed externally after edits started (`baseHash !== fileHash`), showing `ChangedOnDiskBanner` and blocking **Save**. |

In the browser showcase build (`makeShowcaseViteConfigFromAppRoot`), `SHOWCASE_PUBLIC_FILES` derives exact served font URLs from `VideoFonts.listBundledVideoFonts()` and `CuratedFontInstances.all` so Vite bundles CSS font references offline without exposing all of `public/`. To keep real product components (`avandar-adapter/AvandarStage/AvandarStage.tsx`) rendering strictly offline during showcase builds, `avandar-adapter/shell-aliases.json` maps the main app's Supabase and Knex imports to `avandar-adapter/shims/AvaSupabase.ts` (an offline no-timer client stub) and `avandar-adapter/shims/knex.ts` (a default export returning the throwing `sqlBuilder` proxy so top-level imports succeed while accidental queries fail loudly).

## 10. Parallel test isolation and pull-request CI for the video producer

This strand is independent of runtime typography behavior and ships in the same branch so the full producer test suite (including the normal-suite font manifest digest test from §4.3) passes reliably in parallel locally and runs on pull requests in CI.

### 10.1 Parallel test isolation eliminates shared filesystem and timeout races

Three root causes previously prevented a single parallel `pnpm test` run from passing cleanly:
- **Shared `themes/` mutation:** `stockPreviewDeliveryParity.integration.test.ts` wrote a temporary theme into the real `themes/` directory, changing `StockFingerprintModule` hashes read by concurrent tests. `scripts/showcase/__tests__/withThemesDirectoryCopy.ts` now copies `themes/` into `os.tmpdir()` and passes the temporary path through `ShowcaseFilms.load`'s new `themesDirectory` option, cleaning up in `finally`.
- **Order-dependent gallery palette:** `scripts/testing/runProducerTestsCommand.ts` now calls `refreshPalette` before enumerating or spawning any test file, so gitignored `src/gallery/theme-colors.json` always exists before `createShowcaseFixture` or `src/gallery/palette.ts` reads it.
- **Tight spawn limits and module reload overhead:** `tests/spawnTimeLimits.constants.ts` centralizes `SPAWN_TIME_LIMITS` (`spawnedScriptMs: 90_000`, `showcaseBuildMs: 360_000`, sized for parallel CPU load). `withStockTestBatches` (`scripts/testing/withStockTestBatches/withStockTestBatches.ts`) batches pure stock tests under `src/stock/presets/` and `src/stock/__tests__/` into 10-file temporary `.mjs` workers so Node reuses stock renderer imports across pure tests. `stock-contract-entrypoints-preserve-authored-copy.test.ts` dropped its redirect into the showcase server output so `LivePlayer.tsx` uses each shard's local product build.

### 10.2 `.github/workflows/pr-develop.yaml` runs a nine-shard producer job with `0600` license-key isolation

Two pull-request jobs run the producer suite on GitHub Actions without blocking `test-quick`:

- **`video-producer-changes` (`ubuntu-latest`, 5 min timeout):** Runs `git diff --name-only --no-renames "$BASE_SHA...$HEAD_SHA"` into a file (so a `git diff` failure fails the step, and `--no-renames` catches files moved out of watched paths) and matches `apps/ava-video-producer/`, `src/`, `shared/`, `packages/`, `public/`, root `package.json`/`pnpm-lock.yaml`/`pnpm-workspace.yaml`/`.npmrc`, `tsconfig*.json`, `lingui.config.ts`, `.env.video-producer.example`, and `.github/workflows/pr-develop.yaml`.
- **`test-video-producer` (`ubuntu-24.04`, 20 min timeout, `matrix.shard: [1..9]`, `fail-fast: false`):** Skips when `check-skip` is true, `video-producer-changes` is false, or the PR comes from a fork (GitHub withholds secrets from fork PRs). Installs `ffmpeg`, sets `NODE_COMPILE_CACHE`, and runs `pnpm test --test-concurrency=3` with `AVA_PRODUCER_TEST_SHARD: <shard>/9`. `enumerateProducerTests` dedicates shard 1 exclusively to `showcase-server-starts-and-serves-bounded-routes.integration.test.ts` (two full showcase builds) and round-robins both the remaining test files and the 170 presets inside `ownBoxPresets.integration.test.tsx` across shards 2 through 9.

To prevent Remotion license keys from leaking into `pnpm install` hooks or spawned test-runner environments, the workflow writes them after `pnpm install` in a dedicated step whose `env:` receives `REMOTION_PUBLIC_KEY` and `REMOTION_PRIVATE_KEY`, validates that neither is empty or contains `'`, `\n`, or `\r` (emitting fixed `::error::` messages without echoing secret bytes), writes `$RUNNER_TEMP/remotion-license.env` under `umask 077` (`0600`), passes only `REMOTION_KEYS_FILE` to the test step, and deletes the file in an `if: always()` step.

### 10.3 Static lint guards and documentation updates

Beyond the preset rules in §7.3, `eslint/video-theme-font-guards.mjs` adds import and syntax rules to `eslint/video-theme-restrictions.js` banning `@fontsource/*`, `@remotion/google-fonts*`, raw font binary imports, literal `fontFamily`/`fontFeatureSettings`/`fontOpticalSizing`/`fontSynthesis` attributes, `* 0.601` width formulas, and `approx*/estimate*/guess*/rough*Width` helper names in renderer globs. `.oxlintrc.json` and `packages/lint/typescript/src/oxlint/__tests__/nativeGuidedDefaultExports.fixtures.ts` allow the required default export on `avandar-adapter/shims/knex.ts`. Producer inventories (`docs/font-system/font-assets.md`, `docs/font-system/paint-measured-conversion.md`, `docs/video-theme.md`, `docs/shared-scene-library.md`, `docs/stock-motion-library.md`, `docs/scene-api.md`, `docs/video-pipeline.md`, and `public/fonts/README.md`) are updated to match the shipped paint-measured<sup>G17</sup> and host-wide font-loading model.

## 11. Interface changes

All user-visible changes live in the Motion Atlas<sup>G16</sup> showcase (`apps/ava-video-producer`, served locally at `http://localhost:4173/motion.html` via `pnpm --filter @avandar/ava-video-producer showcase`). The eight captures below show every changed UI surface on the live app.

### 11.1 Motion Atlas catalog summary and Studio theme previews

![Motion Atlas main grid on Figtree Studio showing the section navigation tabs, the completed background catalog fit summary reporting 643 of 647 built-in examples fitting with a View all errors (4) button, and the first live motion card Connected entities](2026-12-20_video-producer-font-system-assets/01-atlas-catalog-summary.png)

> *Motion Atlas<sup>G16</sup> opened with `?theme=figtree-studio` after the background Web Worker completes its check across 647 non-legacy built-in examples.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Section navigation tabs: **Motions**, **Compositions**, **Sample films**, and **Helpers**. |
> | **B** | Background catalog fit summary toolbar (`CatalogErrorsToolbar`), reporting `643 of 647 fit · 4 don't fit this theme yet` alongside **View all errors (4)**. |
> | **C** | A live motion card (**Connected entities**) rendered in `Avandar Grove` (`figtreeStudio`), with its **Explore** button at the bottom right. |

### 11.2 Registry-driven font picker inside the Design tokens panel

![Design tokens panel for Connected entities on Figtree Studio (built-in) with the Font face primary dropdown open showing Arial and Courier New labeled Classic measured widths alongside Figtree Studio, Inter, and JetBrains Mono labeled Measured 400/500/600/700 tabular](2026-12-20_video-producer-font-system-assets/02-font-picker-and-tokens.png)

> *The **Design tokens<sup>G8</sup>** panel with **Font face · primary** open, filtering out stage-only fonts because this token drives graphic text roles<sup>G28</sup>.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | **Details** and **Design tokens<sup>G8</sup>** modal panel tabs. |
> | **B** | **Theme** selector showing **Figtree Studio (built-in)** above the built-in read-only save notice and **Save as new theme** / **Discard** / **Copy JSON** actions. |
> | **C** | **Whole theme** / **This motion only** edit-scope switch. |
> | **D** | Open **Font face · primary** dropdown populated from `VIDEO_FONT_REGISTRY`, distinguishing `(Classic, measured widths)` from `(Measured · 400/500/600/700 · tabular)`. |

### 11.3 Immediate current-item fit failure, stale preview retention, and inline token guidance

![Connected entities preview dialog after switching Font face primary to JetBrains Mono on Figtree Studio, showing the stage fit diagnostic card with three Apply fix buttons, the yellow stale preview banner over the last working SVG, the Design tokens tab badge showing 8, and the red-highlighted Font face primary row with scope summary and inline How to fix guidance](2026-12-20_video-producer-font-system-assets/03-fit-failure-and-stale-preview.png)

> *Switching **Font face · primary** to **JetBrains Mono** triggers immediate `line-overlap` diagnostics (`needs 18.5 px of line height, only 18.2 px available`) while keeping the previous valid preview visible behind a stale banner.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Stage fit diagnostic alert (`FitDiagnosticAlert`) naming the font, required versus available height, **How to fix** advice, and three verified **Apply fix** actions. |
> | **B** | Yellow **Stale preview<sup>G23</sup>** banner retaining the last working SVG until the fit error clears and fonts finish loading. |
> | **C** | **Design tokens<sup>G8</sup>** tab with its red issue count badge (`8`). |
> | **D** | Highlighted red `atomic.fontFamily.primary` row showing its live scope count (`Linked to 19 graphic roles and 21 stage roles`) and inline **How to fix** guidance. |

### 11.4 Fit-only save warning and Look and feel section inside Design tokens

![Top of the Design tokens panel under the JetBrains Mono fit-failure draft showing Save as new theme still enabled, the yellow FitSaveWarning banner reading You can still save this theme. Adjust the highlighted settings to preview or export this animation., and the Look and feel section heading directly below](2026-12-20_video-producer-font-system-assets/08-fit-save-warning.png)

> *When a draft has only text-fit errors and no capability errors<sup>G2</sup>, **Save as new theme** stays enabled above the yellow `FitSaveWarning` banner, directly above **Look and feel**.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | **Save as new theme** remains enabled because the theme document itself is structurally valid. |
> | **B** | `FitSaveWarning` banner: **You can still save this theme. Adjust the highlighted settings to preview or export this animation.** |
> | **C** | **Look and feel** section heading in **Design tokens<sup>G8</sup>**, where primary and code font pickers live. |

### 11.5 Reason-code capability error blocking theme save

![Connected entities preview dialog on Avandar built-in with a stored draft assigning stage-only Figtree to graphic font token arial, showing This font cannot be used for motion graphics with three Apply fix buttons on the stage and in Design tokens, and Save as new theme disabled above Fix the marked settings before saving.](2026-12-20_video-producer-font-system-assets/04-capability-error-blocked-save.png)

> *When a draft assigns a stage-only font (`figtree`) to a graphic font role (`reason: "unmeasured-graphic-font"`), both the stage and **Design tokens<sup>G8</sup>** show verified one-click font replacements and saving is disabled.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Stage capability alert (`StockPreviewStatus`) driven by `reason: "unmeasured-graphic-font"`, offering verified **Apply fix** buttons for Figtree Studio, Inter, and Arial. |
> | **B** | Disabled **Save as new theme** button and status text **Fix the marked settings before saving.** (unlike fit-only errors, capability errors<sup>G2</sup> block saving). |
> | **C** | Matching capability alert panel inside **Design tokens<sup>G8</sup>** with the same verified fixes. |

### 11.6 Expanded background catalog errors drawer

![Expanded Motion Atlas catalog errors panel under the JetBrains Mono draft reporting 4 of 647 fit and 643 don't fit this theme yet, listing verified catalog-wide Suggested fixes and failing example rows with Open buttons](2026-12-20_video-producer-font-system-assets/05-catalog-errors-drawer.png)

> *Closing the modal after switching to **JetBrains Mono** and clicking **View all errors** expands the background Web Worker report, showing verified catalog-wide fixes above failing preset rows.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Completed catalog summary (`4 of 647 fit · 643 don't fit this theme yet`) with the **Hide errors** toggle. |
> | **B** | First verified catalog-wide **Suggested fixes** card (**Increase line spacing to 1.35** with **Apply fix**), computed asynchronously in idle chunks. |
> | **C** | Individual failing preset fixture row (**Connected entities**) with its diagnostic reason and **Open** jump button. |

### 11.7 Composition live-player export gate

![Shared-object handoff composition dialog after switching Font face primary to JetBrains Mono and returning to Details, showing the iframe caption fit diagnostic and stale preview banner on the left, the Design tokens 40 error badge, and the disabled Download MP4 button with fit refusal explanation on the right](2026-12-20_video-producer-font-system-assets/06-composition-export-gate.png)

> *In a composition modal (`Shared-object handoff`), a failing font edit refuses the live player's theme acknowledgement (`fitOk: false`) and disables **Download MP4** until the draft fits and the iframe acknowledges the updated hash.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Live player iframe fit diagnostic alert (`Captions don't fit cleanly with JetBrains Mono (500)`). |
> | **B** | Live player iframe **Stale preview<sup>G23</sup>** banner keeping the last valid frame visible. |
> | **C** | **Design tokens<sup>G8</sup>** tab displaying its red issue badge (`40`). |
> | **D** | Disabled **Download MP4** button above the refusal notice (`Text overflows or uses unsupported characters in this draft. Fix the fit diagnostic in the Design tokens tab to download.`). |

### 11.8 Changed-on-disk theme conflict banner

![Yellow This theme changed on disk notice offering Keep my edits, Discard my edits, and Reload from file buttons](2026-12-20_video-producer-font-system-assets/07-changed-on-disk-banner.png)

> *The **This theme changed on disk** banner (`ChangedOnDiskBanner`) shown under the theme bar when `themes/<id>.theme.json` changes externally while unsaved browser edits remain in `localStorage`. **Save** stays disabled until the author picks one of the three actions.*

## 12. Decisions

- **Offline-generated static WOFF2 font subsets with OpenType shaping disabled drive pure TypeScript text measurement instead of a runtime shaping engine or a worst-case width margin across fonts.** A worst-case cross-font envelope was rejected because it wastes ~21% of digit budget across families and cannot place exact sentence underlines or carets; bundling HarfBuzz/WASM was rejected for bundle weight and complexity unneeded for curated Latin copy. Evidence that would reverse this: a product requirement for arbitrary user-uploaded fonts or complex non-Latin shaping (Arabic, Devanagari, CJK).
- **Every video render host<sup>G19</sup> preloads all 15 shipped fonts once per document (`VideoFontSet`, 211 KB) and records one `fontSetDigest` instead of computing per-film font lists.** Per-film closures (prototyped earlier on this branch) were rejected because hand-maintained scene role lists caused silent OS-font fallbacks whenever a role was omitted, and the per-film signature was never compared in production. Evidence that would reverse this: the shipped curated font<sup>G6</sup> payload growing past ~1 MB.
- **Stock text fitting measures each preset at the JSX site where its text components paint during a Node `renderToStaticMarkup` pass instead of maintaining separate per-preset slot-listing functions.** Declared slot producers<sup>G7</sup> were rejected because they duplicated every preset's layout math in a second file and drifted from rendered coordinates; once all 170 presets converted cleanly, the temporary migration comparator was retired. Evidence that would reverse this: migrating stock graphics away from React/SVG rendering.
- **Branching between legacy Classic<sup>G4</sup> rendering and curated font<sup>G6</sup> rendering stays inside shared text primitives and three `Painted*` wrappers, enforced by Oxlint rules rather than per-preset conditionals.** A single combined measure-and-paint component was rejected because presets often need the measured `StockTextLayout` before painting (for underlines, carets, or witness<sup>G30</sup> checks). Twenty-two explicit Classic-parity profile/source branches (plus one `GenericText` painter import in `MeasuredForkLabel.tsx`) remain under lint exemptions. Evidence that would reverse this: retiring Classic parity.
- **Shared pure scene layout modules drive stage text fitting inside `getStoryboardTextFitReport` instead of duplicating stage geometry in `storyboardSchema`, and CLI commands run preflight<sup>G18</sup> once while keeping benchmarked interactive and export caches.** Keeping a second geometry walk inside the storyboard<sup>G25</sup> schema (prototyped earlier on this branch) was rejected because it duplicated twelve scene fits and drifted on tilted-window counters; deleting `STOCK_FIT_REPORT_CACHE` or raising the global 128-entry `textMetrics` cache was rejected after profiling showed per-check `_buildSlotKey` memoization solved slow presets (`LinkedParameterRehearsal` 18.6x -> 2.7x median) while `LAST_RENDER` and `STOCK_FIT_REPORT_CACHE` each saved real duplicate renders in interactive and export flows. Evidence that would reverse this: a production caller needing `parseStoryboard` alone to guarantee text fit without calling `validate()`.
- **Extending themes use a sparse Zod schema (`SPARSE_DOCUMENT_SCHEMA`) checked for completeness after layer merging instead of duplicating all Classic<sup>G4</sup> role fields.** Requiring all four fields on every text role<sup>G28</sup> in `figtree-studio` and `inter-studio` was rejected because 166 of 240 fields merely copied Classic and broke inheritance when Classic changed. Standalone themes without `extends` still pass `COMPLETE_DOCUMENT_SCHEMA`. Evidence that would reverse this: removing `classic` as the shared base theme.
- **Three genuine Classic<sup>G4</sup> preset overruns (`SchemaColumnEvolution`, `WorkDecomposition`, `NestedDrilldownWindow`) received approved Classic visual fixes while Classic remains without a positional box check.** Adding positional checks to Classic was rejected because existing Classic compositions and raw SVG text intentionally omit container bounds; `PooledDonorAllocation`, `ComputeCapacityConsolidation`, `ReleaseRepairObligations`, and `CapabilityMatrix` adjusted container shapes under curated themes only so Classic markup stayed identical. Evidence that would reverse this: deprecating Classic themes.
- **The Motion Atlas<sup>G16</sup> classifies invalid-font and unsupported-weight errors from machine-readable `VideoThemeIssue.reason` codes, checks all 647 built-in fixtures in one cancellable Web Worker, and allows saving themes with text-overflow warnings while blocking saves of structurally invalid themes.** Matching English error strings was rejected because copy edits silently broke guidance and fix ordering; keeping the unreachable non-Worker single-item re-check was rejected as dead code; blocking saves on content-fit failures was rejected because it trapped authors mid-edit across multiple tokens. Evidence that would reverse this: catalog fixture counts growing enough to make full-catalog worker passes too slow without incremental indexing.
- **PR CI runs the fast manifest digest check inside a nine-shard Linux job with `0600` `REMOTION_KEYS_FILE` secret isolation while Python and Chrome font gates stay manual on macOS arm64.** Running Chrome and Python font generation on every Linux PR was rejected because Linux uses a different font rasterizer than the pinned macOS arm64 reference environment and adds heavy setup; passing Remotion keys directly in the test step's `env:` was rejected because child processes and install scripts could read them. Evidence that would reverse this: provisioning pinned macOS arm64 CI runners for font admission.

## 13. Deliberately not handled

- **Neighboring-shape and adjacent-label collision checking:** Paint-measured<sup>G17</sup> stock preflight<sup>G18</sup> holds every label to its own container and the canvas, never to sibling shapes or neighboring labels.
- **Classic<sup>G4</sup> positional box checks:** Editing typography on `classic`, `starter`, or `avandar` checks only `develop`'s authored width and line budgets, never container bounds. Authors editing typography should start from `figtree-studio` or `inter-studio`.
- **Unchecked stage text surfaces:** `title.name`, `title.kicker`, `brand-lockup.wordmark`, and `graph`/`flowchart` edge labels run glyph-coverage checks only (no width refusal). Continuity editorial text, `SceneShell` kickers, `bar-comparison` captions/rows/footnotes, `tilted-window` labels/stats/badges/footnotes, and `brand-lockup` CTA fields have no stage text-fit check today, matching `develop`.
- **Unconditional-stroke containers and `DisclosureAperture` curve naming:** Roughly 15 stock containers without a stroke-opacity token still inset unconditionally even if given a zero-alpha stroke color, and `DisclosureAperture` omits `unsupportedGeometryField` so its curve error does not name the curve token.
- **Non-Latin shaping, italic curated faces, and runtime font uploads:** Greek, CJK, combining marks, and emoji/ZWJ stay legacy-only (`30` `legacyOnlyCodepoints`), curated families ship normal weights `400/500/600/700` only, and no user font upload flow exists.
- **Fork PR CI execution and manual font gates:** `test-video-producer` skips fork pull requests (no access to Remotion license secrets), and `fonts:verify`, `fonts:test`, and `fonts:oracle` remain explicit manual gates.
- **Browser `FontReadinessGate` retry after a transient iframe error:** Because `useDocumentFontReadiness` keys on the four host-policy states rather than per-draft request keys, a transient font-fetch failure in a mounted `LivePlayer` iframe persists until iframe reload.
- **Editor saving edited composite roles whole:** Editing one field of a text role<sup>G28</sup> in the Motion Atlas<sup>G16</sup> writes that role's full resolved object on save, detaching that edited role from future Classic<sup>G4</sup> updates (untouched roles remain sparse). `studioThemesFollowClassic.integration.test.ts` guards `fontSize`, `fontWeight`, and `color`, not inherited `letterSpacing`, `alpha`, or inherited `lineHeight`s.
- **Pre-existing `motion render all` `EMFILE` risk:** `renderMotionRequests` fans out 170 concurrent `StockFingerprintModule.fromRequest` calls; tracked as a separate follow-up.
- **Unused `StockLabel` wrapper and `"legacy-neighbor"` type member:** `src/stock/primitives/StockLabel.tsx` remains as a thin `FitText` wrapper, and `"legacy-neighbor"` remains in `TextSlotGeometry["unsupportedGeometry"]` although no production code emits it.

## 14. Open questions

1. **Refresh the font admission record<sup>G1</sup> on `HEAD` before merge?** `apps/ava-video-producer/docs/font-system/font-assets.md` currently certifies revision `b7d93143d`, and non-doc code changes have landed since then. Should we run `pnpm fonts:verify`, `pnpm fonts:test`, and `pnpm fonts:oracle` on `HEAD` on macOS arm64 and append a final admission record before merging PR 338?
2. **Expose `--theme` on `video validate` in `CommandSchemas.mjs`?** `apps/ava-video-producer/scripts/video/parseArgs.ts` already accepts `validate --theme <id>`, but `scripts/runProducerCommand/CommandSchemas.mjs` currently lists `--theme` only on `preview` and `render`. Should `--theme` be added to `video.actionFlags.validate` in this PR or a follow-up?
3. **Prune the `"legacy-neighbor"` union member now or leave it?** No production code emits `"legacy-neighbor"` after the paint-measured<sup>G17</sup> conversion, though it stays in `TextSlotGeometry["unsupportedGeometry"]`. Should it be removed before merge or kept as a harmless type remnant?

## 15. Sources

[1] Microsoft Typography, "post - PostScript Table," *OpenType Specification*, 2024. https://learn.microsoft.com/en-us/typography/opentype/spec/post

[2] M. Davis and C. Chapman, "Unicode Text Segmentation," *Unicode Standard Annex #29*, Unicode Consortium, 2024. https://www.unicode.org/reports/tr29/

[3] M. Davis and K. Whistler, "Unicode Normalization Forms," *Unicode Standard Annex #15*, Unicode Consortium, 2024. https://www.unicode.org/reports/tr15/

[4] T. Atkins Jr. and C. Lilley, "CSS Font Loading Module Level 3," *W3C Working Draft*, 2023. https://www.w3.org/TR/css-font-loading-3/

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. From the repository root, install dependencies if needed and run the producer unit/integration suite (which includes the normal-suite font manifest digest check, sparse Studio theme<sup>G26</sup> inheritance tests, and all 170 stock own-box fit checks). No Supabase database reset is needed because `apps/ava-video-producer` runs offline against committed fixtures.

   ```sh
   pnpm --filter @avandar/ava-video-producer test
   ```

   Expect all producer tests (including `fontManifestDigests.integration.test.ts` and `studioFontAdmission.integration.test.ts`) to pass with zero failures.

2. Start the Motion Atlas<sup>G16</sup> showcase server from the repository root and open `http://localhost:4173/motion.html?theme=figtree-studio` in a browser (no sign-in required).

   ```sh
   pnpm --filter @avandar/ava-video-producer showcase
   ```

3. Wait for the background catalog summary bar above the motion cards to complete.
   - **Before this change:** Motion Atlas<sup>G16</sup> offered no curated Studio themes<sup>G26</sup> and no background text-fit check across built-in examples.
   - **Now:** The toolbar reports `Built-in animation examples: 643 of 647 fit · 4 don't fit this theme yet.` and every motion card renders in `Avandar Grove` (`figtreeStudio`).

4. Click **Explore** on **Connected entities**, open the **Design tokens<sup>G8</sup>** tab, and click the **Font face · primary** dropdown under **Look and feel**.
   - **Now:** Only measured fonts appear (**Arial (Classic<sup>G4</sup>, measured widths)**, **Courier New (Classic, measured widths)**, **Figtree Studio**, **Inter**, and **JetBrains Mono (Measured · 400/500/600/700 · tabular)**); stage-only faces are omitted.

5. Select **JetBrains Mono (Measured · 400/500/600/700 · tabular)**.
   - **Before this change:** Switching to a wider or taller typeface either fell back to system fonts or clipped labels with no error.
   - **Now:** The stage shows `Text lines are too tight for JetBrains Mono (400)` with three **Apply fix** cards above a yellow **Stale preview<sup>G23</sup>** banner keeping the last valid SVG; **Design tokens<sup>G8</sup>** shows a red error badge (`8`), allows saving with a fit warning, and highlights **Font face · primary** in red with inline **How to fix** guidance.

6. Click **Apply fix** on **Increase line spacing to 1.35** (or **Switch Primary font to Figtree Studio**).
   - **Now:** The diagnostic alert, stale banner, and red badge clear immediately, and the preview updates in the selected curated font<sup>G6</sup>.

7. Open `http://localhost:4173/motion.html?section=compositions&film=shared-object-handoff&theme=figtree-studio`. Wait until **Download MP4** on the **Details** tab enables, then switch to **Design tokens<sup>G8</sup>**, set **Font face · primary** to **JetBrains Mono**, and return to **Details**.
   - **Now:** The live player iframe displays a caption fit alert and a **Stale preview<sup>G23</sup>** banner, and **Download MP4** is disabled with `Text overflows or uses unsupported characters in this draft. Fix the fit diagnostic in the Design tokens tab to download.` Switch back to **Figtree Studio** and verify **Download MP4** re-enables.

8. Run the targeted Playwright fit and editing specs one at a time (never the full E2E suite at once) from `apps/ava-video-producer`:

   ```sh
   pnpm --filter @avandar/ava-video-producer exec playwright test -c playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.fit.spec.ts
   ```

9. Exercise CLI single-pass storyboard<sup>G25</sup> validation and Oxlint font/preset guards from the repository root:

   ```sh
   pnpm --filter @avandar/ava-video-producer video -- validate storyboards/library.json
   pnpm lint:ts apps/ava-video-producer/src/stock/presets/DecisionFork/DecisionFork.tsx
   ```

10. Optional (macOS arm64 with provisioned `scripts/fonts/.venv`, `scripts/fonts/.inputs`, and Remotion's pinned Chrome Headless Shell `149.0.7790.0` per `apps/ava-video-producer/docs/font-system/font-assets.md`): run the three manual font admission gates serially from `apps/ava-video-producer`:

    ```sh
    pnpm fonts:verify && pnpm fonts:test && pnpm fonts:oracle
    ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Admission record | A logged verification entry in `apps/ava-video-producer/docs/font-system/font-assets.md` certifying that committed font binaries and metric tables passed byte regeneration, generator tests, and headless Chrome checks on a specific revision. |
| **G2** Capability error (capability issue) | A theme-resolution error raised when a theme assigns a font or style that a role cannot use, such as a stage-only font on a motion graphic or an unbundled font weight. Unlike a text-fit error, a capability error blocks saving the theme. |
| **G3** Character-class floor | A legacy fallback rule in `ClassicTextMetrics` that enforces a minimum pixel width per character category (spaces, narrow letters, capitals, wide symbols, or non-Latin characters) when measuring Classic<sup>G4</sup> stock labels. |
| **G4** Classic | The legacy typography mode used by the `classic`, `starter`, and `avandar` themes, which relies on frozen Arial and Courier New width tables and legacy stage sizing without curated container-bounds checks. |
| **G5** Composite token | A theme token made of several named fields (such as `typeStyle`, `paint`, `elevation`, `sketchProfile`, `cameraPreset`, or `range`) rather than a single scalar value. |
| **G6** Curated font (curated face, curated role) | One of the producer's bundled offline static WOFF2 font families (`figtreeStudio`, `inter`, `jetbrainsMono`) whose committed glyph metrics allow exact DOM-free layout measurement and container-bounds checks. |
| **G7** Declared slot producer | An earlier, rejected design in which each stock preset<sup>G24</sup> would export a separate function listing its text boxes for preflight<sup>G18</sup> alongside its React renderer. Replaced by paint-measured<sup>G17</sup> collection during static rendering. |
| **G8** Design tokens | The theme-editing tab inside a Motion Atlas<sup>G16</sup> preview dialog where authors switch themes, edit typography, color, and motion settings, inspect capability or fit errors, and save changes. |
| **G9** Font closure | An earlier, deleted subsystem that statically walked a film's scenes and presets to compute the minimal subset of font weights to load for that film. Replaced by preloading all shipped fonts once per render host<sup>G19</sup>. |
| **G10** Graphic role (graphic text role) | A theme text style under `text.graphic.*` used by reusable SVG stock motion<sup>G24</sup> graphics. Graphic roles require a measured font (Classic<sup>G4</sup> Arial/Courier or a curated font<sup>G6</sup>). |
| **G11** Headless Chrome oracle (Chrome oracle) | The manual verification suite (`pnpm fonts:oracle`) that compares pure TypeScript `textMetrics` predictions against real Canvas and SVG rendering in a pinned macOS arm64 Chrome Headless Shell binary. |
| **G12** Ink rectangle (ink box, ink boxes) | The tight bounding rectangle around a glyph's or text run's painted outline (and any literal whitespace underline), computed from outward-rounded OpenType control bounds. |
| **G13** Item override | A theme customization scoped to one stock motion<sup>G24</sup> preset or one storyboard<sup>G25</sup> shot rather than the whole theme. |
| **G14** Literal data run | A measured text run for raw code or data strings that keeps original casing, replaces whitespace characters with visible marker glyphs (`·`, `⇥`, `↵`, `␍`, `␣`), and includes underline rectangles in its ink rectangles<sup>G12</sup>. |
| **G15** Loop frame | One frame of a stock motion<sup>G24</sup> graphic's 180-frame animation loop (`0` through `179`). Interactive previews check 19 sampled frames while CLI validation and MP4 export check all 180. |
| **G16** Motion Atlas | The local browser showcase app (`apps/ava-video-producer`, served at `/motion.html`) for browsing stock motions, compositions, and sample films, editing themes in **Design tokens<sup>G8</sup>**, inspecting fit diagnostics, and exporting MP4s. |
| **G17** Paint-measured | A validation strategy that runs a stock preset's<sup>G24</sup> actual React component to static markup in Node and measures each text label at the exact coordinates and container box where its text primitive paints. |
| **G18** Preflight | Automated validation run before playback, preview, or MP4 export to verify that every authored text label fits its container, line budget, and canvas under the active theme. |
| **G19** Render host | One of the six React entry points (`stock-entry`, `avandar-entry`, `index`, `render-entry`, `LivePlayer`, and `GalleryVideoTheme`) that mounts video graphics or previews and preloads all shipped fonts into its browser document. |
| **G20** Repertoire | The versioned list of 228 required Unicode code points in `scripts/fonts/sources.json` that every curated primary font must cover either directly or through a pinned symbol fallback<sup>G27</sup> binding. |
| **G21** Scoped snapshot | A resolved `VideoThemeSnapshot` constructed for one specific stock preset<sup>G24</sup> or film, with that item's item overrides<sup>G13</sup> and unsaved draft patches applied. |
| **G22** Stage scene (stage role) | A full-canvas `1600 x 1000` storyboard<sup>G25</sup> scene (such as `BarComparisonScene`, `TiltedWindowScene`, or `MetricScene`) and its `text.stage.*` typography roles, distinct from `960 x 600` stock motion<sup>G24</sup> graphics. |
| **G23** Stale preview | The yellow banner and preserved last-valid SVG or video frame shown in the Motion Atlas<sup>G16</sup> whenever the current draft fails a capability or text-fit check or is still loading fonts. |
| **G24** Stock preset (stock motion, motion preset) | One of the 170 reusable `960 x 600` SVG motion graphics under `apps/ava-video-producer/src/stock/presets/` that can be previewed standalone or embedded in storyboards<sup>G25</sup>. |
| **G25** Storyboard | A JSON film specification combining stage scenes<sup>G22</sup>, stock motion<sup>G24</sup> shots, captions, transitions, and audio into a playable or exportable video. |
| **G26** Studio theme | One of the two new built-in themes (`figtree-studio` and `inter-studio`) that extend `classic` with only their differing typography fields, curated static fonts, tabular figures, and adjusted line heights. |
| **G27** Symbol fallback (fallback face, fallback binding) | One of the two bundled weight-400 symbol WOFF2 faces (`symbols` and `controlSymbols`) and its explicit manifest mapping for required symbols absent from a curated primary font, preventing silent OS-font substitution. |
| **G28** Text role (`typeStyle`) | A named typography token in a video theme (under `text.graphic.*` or `text.stage.*`) defining font family, size, weight, line height, tracking, color, and figure style. |
| **G29** Theme hash | A deterministic content hash (`ResolvedVideoTheme.hash`) computed over a resolved theme's tokens and every text role's<sup>G28</sup> font, metric, and fallback digests so previews, exports, and caches invalidate on any typography change. |
| **G30** Witness (slot witness) | An extra candidate text state checked inside the same container box as a painted text label during stock preflight<sup>G18</sup> (for example, an alternate label or peak counter state) so off-frame or conditional text cannot overflow. |

</small>
