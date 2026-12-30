# Curated font asset maintenance

The primary fonts are offline, normal-style static instances at 400, 500,
600 and 700. Two separate symbol fallback faces have actual normal weight 400.
These assets back the admitted `figtreeStudio`, `inter`, and `jetbrainsMono`
curated families and the built-in `figtree-studio` and `inter-studio` themes.
The classic Figtree asset is unchanged.

## Pinned inputs

`scripts/fonts/sources.json` records the exact Google Fonts repository revision,
raw upstream URLs, original font and OFL SHA-256 digests, fixed axes, weights and
explicit code points for each family. The font manifest,
`src/textMetrics/data/manifest.json`, separately binds each emitted WOFF2 and
canonical metric JSON digest. It is the only manifest: generation writes it
beside the metric records it binds, verification compares it, and the runtime
loads it. Neither file hashes itself. No generation, verification or rendering
command downloads inputs.

| Font ID                                | Google Fonts revision                      | Fixed non-weight axes |
| -------------------------------------- | ------------------------------------------ | --------------------- |
| `figtreeStudio`                        | `a60a77e14f28abd4ef243a1b5dfc48df0cec5205` | None                  |
| `inter`                                | `0b58fb370093f9a9f4ff785d94405710b79de67c` | `opsz=14`             |
| `jetbrainsMono`                        | `6e4b84c976cadb3c49a40fd9a1c203e4f7fcf2da` | None                  |
| `symbols` (DejaVu Sans 2.37)           | `0eda8a319c08835009849583cd090bb5b141ce25` | Static 400            |
| `controlSymbols` (Noto Sans Symbols 2) | `8b0a1d0f5983c89bc2b93f1b5fb55f9e252744b5` | Static 400            |

The fonts and licenses come from `ofl/figtree`, `ofl/inter` and
`ofl/jetbrainsmono` in the upstream Google Fonts repository. The control-symbol face comes from `ofl/notosanssymbols2`; DejaVu comes from
the exact 2.37 TTF release archive. Its archive digest and member paths are also
pinned. The full Bitstream Vera, Arev and DejaVu notices are retained in
`public/fonts/symbols/LICENSE.txt`. Modified names contain none of the reserved
names, and the font remains bundled as part of the producer rather than sold
by itself. Original source binaries stay in an ignored local input directory. Emitted fonts retain their
upstream license/copyright notices beside each asset and have renamed internal
family and PostScript names: Avandar Grove, Avandar Screen, Avandar Circuit,
Avandar Symbols and Avandar Control Symbols. This avoids using upstream reserved
names for a modified subset. `SOURCE.json` documents the modification.

## Obtain the exact local inputs

Run these commands from `apps/ava-video-producer`. CPython 3.13.13 is the pinned
interpreter version. The dependency lock contains version and distribution hashes;
install with hash verification. Other Python versions are not admitted generation
environments. The generator checks Python, fontTools and Brotli versions. This
pin makes interpreter behavior reproducible rather than depending on a developer
system Python; the same exact release is available on macOS and Linux.

```sh
uv python install "3.13.13"
uv venv --python "3.13.13" "scripts/fonts/.venv"
uv pip install --python "scripts/fonts/.venv/bin/python" --require-hashes -r "scripts/fonts/requirements.lock"
```

Downloading originals is an explicit maintenance step. This script verifies each
response against the already committed digest before writing the ignored input.
It never changes the manifest or accepts a new upstream revision implicitly.

```sh
"scripts/fonts/.venv/bin/python" - <<'PY'
import hashlib
import io
import json
import tarfile
from pathlib import Path
from urllib.request import urlopen

root = Path("scripts/fonts")
inputs = root / ".inputs"
inputs.mkdir(exist_ok=True)
for family in json.loads((root / "sources.json").read_text())["families"]:
    archive = family.get("sourceArchive")
    if archive:
        content = urlopen(family["sourceUrl"]).read()
        assert hashlib.sha256(content).hexdigest() == archive["sha256"]
        with tarfile.open(fileobj=io.BytesIO(content), mode="r:bz2") as files:
            payloads = {"source": files.extractfile(archive["fontMember"]).read(),
                        "license": files.extractfile(archive["licenseMember"]).read()}
    else:
        payloads = {prefix: urlopen(family[prefix + "Url"]).read()
                    for prefix in ("source", "license")}
    for prefix, content in payloads.items():
        assert hashlib.sha256(content).hexdigest() == family[prefix + "Sha256"], family[prefix + "File"]
        (inputs / family[prefix + "File"]).write_bytes(content)
PY
```

## Generate or verify

The public commands retain the Remotion license guard. Help precedes dependency,
license and font-input reads. Explicit options work unattended, and a bare command
in a terminal offers the source-directory and Python-executable fields.

```sh
pnpm fonts:generate
pnpm fonts:verify
pnpm fonts:verify --source-dir "scripts/fonts/.inputs" --python "scripts/fonts/.venv/bin/python"
pnpm fonts:generate --help
```

Generation builds all outputs in a fresh temporary directory, then copies them to
the committed destinations only after every family succeeds. Verification builds
in a temporary directory and compares every expected file byte for byte, including
the manifest and notices. Drift fails nonzero without updating committed files.
The temporary directory is removed after either outcome. Do not edit generated
JSON or WOFF2 files manually. Narrow formatter exclusions protect the canonical
metric, manifest/source-manifest and generated provenance JSON from byte changes. For an intentional repertoire/source change, update
the pinned input manifest, regenerate, inspect the diff and run verification.

## Repertoire and records

Repertoire version 1 requires printable Basic Latin, printable Latin-1 except the
soft-hyphen format control, typographic quotes and dashes, currencies, comparison
symbols and four directional arrows. It includes the accepted Latin/symbol text
from current fixture and metadata files, normalized to NFC. Each family also
includes its supported precomposed extended Latin characters in U+0100..024F and
U+1E00..1EFF. The manifest stores the exact integer lists rather than trusting a
Unicode range to prove coverage. Missing required points fail with the asset path
and `U+XXXX` name.

Greek, CJK, unresolved combining sequences and emoji/ZWJ stress strings remain
legacy-only, with their observed code points recorded separately. The current
painted corpus also needs mathematical operators, coordinate markers, visible
whitespace markers, the helper caret and a check mark. An AST string scan supplied
candidates; `paintedCodepointSources` in the source manifest names the renderer and
visible use that makes each extra code point required. Comments, regexes, logs,
filenames, UI-only decoration and unsupported-script stress fixtures are excluded.
U+2194 in `PredictionDifference` is ARIA-only: its visible arrow is a drawn path.
The painted check mark U+2713 is required and resolves through `symbols/400`.
It is not part of the excluded UI-only decoration.

The primary cmap is never expanded by guessing or copying another face's outlines.
Every missing required primary point has an explicit per-primary-instance binding
to `symbols/400`, except U+240D, which selects `controlSymbols/400`. These separate
measured fonts cover all named required painted symbols. The actual fallback weight is always 400, even for a primary weight
500/600/700. Renderers use that exact family/weight with synthesis disabled,
and layout scales the selected fallback record's own advance, ink, underline,
and vertical metrics.

The separate manifest's `fallbackBindings` rows carry primary font/instance,
code point, fallback font/instance, actual fallback weight, asset/metric paths and
both target digests. `role` distinguishes primary instances from symbol fallback
instances. This provides the exact digest join needed by layout, loading and
rendering without embedding a record's own hash into it.

Each JSON record follows `src/textMetrics/FontMetricRecord.ts`.
Keys in `glyphs` and numeric digit maps are decimal Unicode code points. Each
entry has the emitted glyph ID, integer advance and nullable integer ink bounds.
Bounds conservatively enclose emitted outline control points, rounded outward
to font units. They match Chrome's fractional glyph rectangles, which can be wider
than the quadratic curve's exact extrema. Composite outlines are decomposed with
their emitted transforms; the same control-bound extraction supports cubic glyph
sets, although the current admitted assets all use TrueType `glyf` outlines.
No pixel-space rounding is applied. Empty outlines, such as spaces, have null
bounds. Raster admission separately checks that actual ink stays inside the
outward-rounded prediction, allowing one device pixel for antialiasing.

Every emitted instance also carries `underline: {position, thickness}` from its
reopened static WOFF2 `post` table. Thickness must be positive. Position denotes
the top of the underline, with font y positive upwards, as specified by the
[OpenType post contract](https://learn.microsoft.com/en-us/typography/opentype/spec/post).
`LiteralDataText` draws generic underlines as rectangles from `-position` to
`-position + thickness`, scaled by actual size/UPEM, across each marker's advance.
A fallback marker uses its own selected source's underline metrics and weight.
These rectangles join the run ink before stock bounds validation. Native classic
SVG decoration is unchanged. Synthetic non-decorated metric fixtures may omit
`underline`; admitted literal markers require the exact registered metadata.
Adding this decoration geometry updates the canonical metric SHA-256 for all 14
instances, the font manifest, and the fallback metric digest bindings.
The emitted WOFF2, upstream source pins, and bundled license bytes stay unchanged;
current metric digests live in the manifest rather than a second manual list.

Selected ascent/descent/line gap come from OS/2 typographic values when
USE_TYPO_METRICS is set, otherwise hhea. Top-level descent is positive. Original
signed OS/2/hhea values are retained in `verticalTables`. Cap/x heights use OS/2
values when present and H/x outlines otherwise. Numeric maps describe default
digits and all actual `tnum` substitutions for supported cmap entries, including
punctuation, operators and spaces. Unsubstituted code points retain their normal
glyphs. Tabular mapping is rejected unless all ten emitted digit advances are
equal; non-digit substitutions may have their own advances. Browser
admission of these feature mappings remains a separate gate.

The generator fixes every variable axis, emits stable source glyph order, retains
only tabular GSUB shaping closure, renames modified fonts, fixes OpenType timestamps
to `3406620153`, pins fontTools/Brotli and reopens the emitted WOFF2 before reading
metrics. Features require kerning, ligatures, contextual alternates and automatic
optical sizing to be disabled by generic renderers. Asset bytes and canonical
sorted compact JSON (ASCII escapes, final newline) are independently SHA-256
hashed in the separate manifest. Generated records do not contain their own hash.

## Regression checks

The required generation integration gate is explicit, so ordinary Node-only
producer tests do not acquire a Python prerequisite. There are no conditional
skips: run this gate after the fresh-checkout bootstrap above, alongside
`pnpm fonts:verify`, for font changes and final font-system release validation.
Pull request CI runs the ordinary producer suite, including the font manifest
digest test, in the `test-video-producer` job of
`.github/workflows/pr-develop.yaml`. It does not run this gate. Any future CI
job running the font gate must run the same bootstrap.

Run the focused command-unit suite and generation gate from the producer directory:

```sh
node --import tsx --test "scripts/fonts/generateFontAssetsCli/generateFontAssetsCli.test.ts"
pnpm fonts:test
```

The small real TrueType fixture proves two fresh builds have identical asset and
metric digests, a changed emitted byte fails verification without repair, a missing
required right arrow names the failing asset/code point, and vertical/numeric
metrics are extracted from decoded output. A quadratic off-curve extreme and
a translated composite prove that the conservative rectangle includes the
emitted control bounds rather than only the tighter curve extrema. CLI checks prove help bypasses missing
license/input dependencies and actual work retains the license guard.

The ordinary producer suite checks the committed bytes against
`src/textMetrics/data/manifest.json` without Python, a browser or font inputs.
`src/textMetrics/__tests__/fontManifestDigests.integration.test.ts` hashes every
file the manifest records a digest for: each `files` entry, the asset and metric
record of each instance and fallback binding, and `scripts/fonts/sources.json`
through `sourcesSha256`. It fails with one line per file that is missing or
whose bytes differ from a recorded digest, naming the file, every digest
recorded for it and the observed digest. It catches a file that changed without
its manifest entry. It cannot tell a coordinated change of a file and its
manifest entry from an honest regeneration. `pnpm fonts:verify` is the check for
that.

The independent browser gate is explicit too: `pnpm fonts:oracle` runs
`tests/font-oracle/fontOracleRepertoire.integration.test.ts`,
`tests/font-oracle/fontOraclePlacement.integration.test.ts` and
`tests/font-oracle/fontOracleVerticals.integration.test.ts`, outside ordinary
producer Node test discovery. Ordinary tests require neither a browser download nor a
macOS host. Final font-system admission must explicitly run `pnpm fonts:oracle`,
`pnpm fonts:test` and `pnpm fonts:verify` and add a record under
[Admission records](#admission-records). A passing ordinary suite does not
certify native browser geometry.

The supported reference environment is macOS arm64 with the workspace-pinned
Remotion 4.0.516 and Chrome Headless Shell 149.0.7790.0. The reference executable is
`node_modules/.remotion/chrome-headless-shell/mac-arm64/chrome-headless-shell-mac-arm64/chrome-headless-shell`
relative to the producer directory. Its SHA-256 must be
`b469d05c698ccf9f4ae3dc43fb194fbdcf56f9da1fc46dcc19f2bf9fe2aa20b8`.
Linux and x64 hosts can run ordinary producer tests, but cannot certify this
reference gate. Use the supported reference host for admission; there is no
alternate-platform binary selection or conditional skip.

After installing workspace dependencies, provision the browser explicitly from
`apps/ava-video-producer` on that host. This uses the installed Remotion CLI's
existing `browser ensure` command, which checks/downloads its pinned host browser.
The license guard runs first. Provisioning may download browser bytes; the oracle
itself never downloads or repairs anything.

```sh
node --import tsx scripts/requireLicense.ts &&
pnpm exec remotion browser ensure
pnpm fonts:oracle
pnpm fonts:oracle --test-name-pattern 'rejects a wrong|rejects substituted'
pnpm fonts:oracle --help
```

Missing browser bytes, unsupported hosts and digest/version mismatches fail
nonzero with setup guidance, before accepting any geometry. Help bypasses license
and browser reads. `--test-name-pattern` forwards a Node test-name regular
expression for focused diagnosis; omit it for complete admission. Concurrency is
fixed at one. The gate compares all admitted repertoire and stock fixture strings,
numeric features, signed tracking, positioned HTML/SVG anchors and baselines,
and raster ink. It preserves the exact binary digest/version, headless ANGLE,
font-hinting, sRGB and device-scale settings and all numeric/raster tolerances.

## Admission records

A record certifies the font gates for the revision it names. Each gate ran
whole, in the order `pnpm fonts:verify`, `pnpm fonts:test`, `pnpm fonts:oracle`,
serially and from a clean working tree on the supported reference host above.
A skipped count above zero is a failure, since every gate runs without
conditional skips. A `--test-name-pattern` run is for diagnosis only and never
produces a record.

A record also certifies a later revision when
`git diff --name-only <recorded>..<later>` lists only Markdown files under a
`docs/` directory, the repository's or this producer's. That covers the commit
that writes the record itself. Any other change before integration, including a
merge that brings in another change's code, means all three gates run again on
the new revision and a new record is added. A change to a font asset, a metric
record, the font manifest or the generator always reruns all three gates and
adds a record. Records are newest first.

### 2026-12-08, revision b7d93143d

| Item | Value |
| --- | --- |
| Revision tested | `b7d93143de8df6abcb929e00139e8268b4de3d2d`, clean working tree |
| Reason | M1 after manifest consolidation |
| Host | macOS 15.1, arm64 |
| Node / pnpm | v24.19.0 / 10.30.3 |
| Remotion | 4.0.516 |
| Chrome Headless Shell | 149.0.7790.0, SHA-256 `b469d05c698ccf9f4ae3dc43fb194fbdcf56f9da1fc46dcc19f2bf9fe2aa20b8` |
| Python environment | CPython 3.13.13, fontTools 4.60.2, Brotli 1.2.0 |
| Font inputs | `scripts/fonts/sources.json` SHA-256 `0beebb731ecf9f353f96226513064a31ec780e3ede0cac2788be82477931c2e6`, every input matched its committed digest on download |
| Font manifest | `src/textMetrics/data/manifest.json` SHA-256 `5ecc7f521c9094b478f9dd570a5f14b3043bfa2261630b17dc3aa05d64ef1f93` |

| Gate | Command | Outcome | Result summary | Duration |
| --- | --- | --- | --- | --- |
| `fonts:verify` | `pnpm fonts:verify` | Pass | Verified 14 pinned font instances. | 5.2 s |
| `fonts:test` | `pnpm fonts:test` | Pass | 9 tests, 9 pass, 0 fail, 0 skipped | 7.8 s |
| `fonts:oracle` | `pnpm fonts:oracle` | Pass | 67 tests, 67 pass, 0 fail, 0 skipped | 444 s |

`fonts:verify` read the pinned inputs and the CPython environment from a
provisioning directory outside the repository through `--source-dir` and
`--python`, because this checkout has no `scripts/fonts/.inputs`.

### 2026-12-08, revision a0818ccbd

| Item | Value |
| --- | --- |
| Revision tested | `a0818ccbd9da5f587a41a308056448fc9604f7ff`, clean working tree |
| Reason | M1 baseline before any change |
| Host | macOS 15.1, arm64 |
| Node / pnpm | v24.19.0 / 10.30.3 |
| Remotion | 4.0.516 |
| Chrome Headless Shell | 149.0.7790.0, SHA-256 `b469d05c698ccf9f4ae3dc43fb194fbdcf56f9da1fc46dcc19f2bf9fe2aa20b8` |
| Python environment | CPython 3.13.13, fontTools 4.60.2, Brotli 1.2.0 |
| Font inputs | `scripts/fonts/sources.json` SHA-256 `0beebb731ecf9f353f96226513064a31ec780e3ede0cac2788be82477931c2e6`, every input matched its committed digest on download |
| Font manifest | `src/textMetrics/data/manifest.json` SHA-256 `5ecc7f521c9094b478f9dd570a5f14b3043bfa2261630b17dc3aa05d64ef1f93` |

| Gate | Command | Outcome | Result summary | Duration |
| --- | --- | --- | --- | --- |
| `fonts:verify` | `pnpm fonts:verify` | Pass | Verified 14 pinned font instances. | 5.8 s |
| `fonts:test` | `pnpm fonts:test` | Pass | 9 tests, 9 pass, 0 fail, 0 skipped | 6.7 s |
| `fonts:oracle` | `pnpm fonts:oracle` | Pass | 67 tests, 67 pass, 0 fail, 0 skipped | 431 s |

`fonts:verify` read the pinned inputs and the CPython environment from a
provisioning directory outside the repository through `--source-dir` and
`--python`, because this checkout has no `scripts/fonts/.inputs`.
