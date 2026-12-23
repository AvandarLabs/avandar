# Bundled video fonts

All video fonts live locally under `public/fonts/` so live previews, the Motion Atlas showcase, and MP4 exports never make font-CDN network requests. Every bundled asset is registered in `src/videoTheme/videoFontRegistry/videoFontRegistry.json`. Every curated asset is hashed in `src/textMetrics/data/manifest.json`.

## Legacy classic font

`figtree-latin.woff2` (`20,156` bytes) is the unchanged Latin variable font (weights 300 to 900) from `@fontsource-variable/figtree`, preserved for `classic`, `starter`, and `avandar` stage rendering.

- Source: `@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2`
- License: SIL Open Font License 1.1 (`OFL-Figtree.txt`)

## Admitted curated static fonts

The measured font system ships three admitted primary families in static normal weights `400`, `500`, `600`, and `700`, plus two static weight-`400` symbol fallback faces. Modified subsets are renamed internally to avoid upstream reserved font names and retain their upstream license notices alongside each directory (`OFL.txt` / `LICENSE.txt` and `SOURCE.json`).

| Directory / Font ID | Internal family name | Weights | Tabular mode | WOFF2 byte sizes | Metric JSON byte sizes | License |
| --- | --- | --- | --- | --- | --- | --- |
| `figtreeStudio/` | `Avandar Grove` | 400, 500, 600, 700 | `tnum` | 10,392 / 10,484 / 10,416 / 10,308 (`41,600` total) | 34,802 / 34,807 / 34,806 / 34,806 | OFL 1.1 (`figtreeStudio/OFL.txt`) |
| `inter/` | `Avandar Screen` | 400, 500, 600, 700 (`opsz=14`) | `tnum` | 22,184 / 23,048 / 23,072 / 23,036 (`91,340` total) | 84,843 / 84,774 / 84,775 / 84,691 | OFL 1.1 (`inter/OFL.txt`) |
| `jetbrainsMono/` | `Avandar Circuit` | 400, 500, 600, 700 | `inherent` | 11,716 / 11,960 / 11,980 / 11,940 (`47,596` total) | 47,061 / 47,025 / 47,023 / 47,025 | OFL 1.1 (`jetbrainsMono/OFL.txt`) |
| `symbols/` | `Avandar Symbols` | 400 | `inherent` | 6,936 | 6,327 | Bitstream Vera / Arev / DejaVu (`symbols/LICENSE.txt`) |
| `controlSymbols/` | `Avandar Control Symbols` | 400 | `inherent` | 4,008 | 4,692 | OFL 1.1 (`controlSymbols/OFL.txt`) |

Total curated WOFF2 payload across all 14 emitted static instances: `191,480` bytes (classic `figtree-latin.woff2` remains `20,156` bytes).

## Supported repertoire, features, and commands

- **Code points:** Printable Basic Latin, printable Latin-1 (excluding soft hyphen), typographic quotes/dashes, currency/comparison symbols, directional arrows, supported precomposed extended Latin (`U+0100..024F`, `U+1E00..1EFF`), and named painted symbols bound explicitly to `symbols/400` (including check mark `U+2713`) or `controlSymbols/400` (`U+240D`). Greek, CJK, unresolved combining sequences, and emoji remain legacy-only and fail preflight explicitly on curated roles.
- **Features:** Generic rendering disables kerning, ligatures, contextual alternates, automatic optical sizing, and synthetic bold/italic; only `normal` and `tabular-nums` (`tnum` or `inherent`) figure modes are admitted.
- **Verification and maintenance commands** (run from `apps/ava-video-producer` with the pinned Python 3.13.13 environment described in [docs/font-system/font-assets.md](../../docs/font-system/font-assets.md)):
  - `pnpm fonts:verify` verifies every emitted WOFF2, metric JSON, manifest, and notice byte-for-byte against pinned inputs without modifying tracked files.
  - `pnpm fonts:test` runs the deterministic font generation regression suite.
  - `pnpm fonts:oracle` runs the independent headless Chrome measurement and raster-ink oracle on the pinned macOS arm64 reference browser.
  - `pnpm fonts:generate` regenerates assets after an intentional pinned-input update.
