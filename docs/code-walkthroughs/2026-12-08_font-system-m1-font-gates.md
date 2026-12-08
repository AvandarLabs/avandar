# Video producer fonts: a `pnpm test` check of committed font files, one font manifest instead of two, and recorded runs of the three manual font checks (roadmap milestone M1)

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>10</td><td>Insertions (+)</td><td>318</td></tr>
> <tr><td>Added</td><td>1</td><td>Deletions (-)</td><td>35</td></tr>
> <tr><td>Deleted</td><td>1</td><td>Net change</td><td>+283</td></tr>
> </table>

</small>

## 1. Purpose

The video producer, the app in this repository that renders Avandar's product demo videos, draws on-screen text in five font families it builds and ships itself, the curated fonts<sup>G5</sup>, and lays that text out from committed metric records<sup>G15</sup>, one for each weight of each font, which give each character's width and the box around its drawn shape. A font manifest<sup>G11</sup> records the SHA-256 digest of every committed curated font file, metric record and notice<sup>G16</sup>, a notice being one of the licence and source-description files kept beside each family's fonts. Three manual checks, the font gates<sup>G8</sup>, test that pipeline: `pnpm fonts:verify` rebuilds every committed font file from the pinned upstream sources and compares bytes, `pnpm fonts:test` runs the font generator's regression tests, and `pnpm fonts:oracle` measures text in a pinned Chrome. `fonts:verify` and `fonts:test` need a pinned Python environment, `fonts:verify` also needs downloaded font sources, and `fonts:oracle` needs a macOS arm64 host with a pinned Chrome, so the ordinary `pnpm test` run leaves them out. Nothing ran them automatically, and the generator and the text measurement code had been refactored since the metric records were last generated. The ordinary run compared few committed files with the manifest, only curated font files that a test happened to stage for a render, and never a metric record or notice: an edit to one character's width in a metric record makes the producer lay out text for a width the drawn font does not have, and no check named the edited file. The generator also wrote the same manifest to two files, and the docs named the one the runtime never reads.

This change:

- Adds a test to `pnpm test` that names each committed curated font<sup>G5</sup> file, metric record<sup>G15</sup> or notice<sup>G16</sup> whose bytes no longer match the font manifest<sup>G11</sup> (§4).
- Makes the font generator write the font manifest<sup>G11</sup> to one file, the copy the producer already loads at runtime, and deletes the identical second copy (§5).
- Records passing runs of all three font gates<sup>G8</sup> before and after that change, with a rule for when a record still applies to a later revision (§6).
- Also fixes the producer's font maintenance doc, which named a browser-check test file that does not exist (§6.3).

## 2. Background technical context

This section answers where the code the three strands touch lives, and what each unit is. The units fall into three layers: the runtime under `src/`, which loads the committed fonts and metric records<sup>G15</sup> into every browser and render bundle; the tooling under `scripts/`, which generates those files and chooses the tests `pnpm test` runs; and the producer's docs. The fonts under `public/fonts/` and the records and manifest<sup>G11</sup> under `src/textMetrics/data/` are generated output: the font generator writes every one of them, and the font asset doc says never to edit them by hand. A unit marked `(changed)` contains a file this change edits, and an unmarked unit is unchanged code the strands depend on.

```text
apps/ava-video-producer/                (changed)
├── public/fonts/
│   └── <family>/
├── src/
│   ├── textMetrics/                    (changed)
│   │   └── data/
│   │       └── manifest.json
│   └── videoTheme/videoFontRegistry/
│       └── CuratedFontInstances.ts
├── scripts/
│   ├── fonts/
│   │   ├── generateFontAssets.ts       (changed)
│   │   ├── generateMetrics/            (changed)
│   │   └── sources.json
│   └── testing/
│       └── enumerateProducerTests/
└── docs/font-system/
    └── font-assets.md                  (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `ava-video-producer` | The app that makes Avandar's product demo videos with Remotion, played as live previews in a browser and rendered to MP4 files. `pnpm test` and the font commands, such as `pnpm fonts:verify`, are its own package scripts, run from this directory. |
| `<family>` | One directory per curated font<sup>G5</sup> family, such as `inter/`, holding a WOFF2 font file for each weight, the family's licence, and a `SOURCE.json` that records where the font came from. The Python font generator writes every file in it. |
| `textMetrics` | The producer's text measurement module, which lays out on-screen video text from the committed metric records<sup>G15</sup> in `data/`, one JSON file per curated font<sup>G5</sup> weight. The tests in its `__tests__/` directory run in the ordinary `pnpm test`. |
| `manifest.json` | The font manifest<sup>G11</sup>, which records a SHA-256 digest for every committed curated font<sup>G5</sup> file, metric record<sup>G15</sup> and notice<sup>G16</sup>. The Python font generator writes it, and `CuratedFontInstances` imports it into the runtime. |
| `CuratedFontInstances` | Pairs each font instance<sup>G10</sup> listed in the font manifest<sup>G11</sup> with its metric record<sup>G15</sup> and with the symbol fonts<sup>G20</sup> that draw the characters it lacks. It is the only runtime code that imports the manifest. |
| `generateFontAssets.ts` | The TypeScript function that `pnpm fonts:generate` and `pnpm fonts:verify` call through `generateFontAssetsCli.ts`. It runs the Python font generator into a temporary directory, then copies each output into the producer directory or compares it byte for byte with the committed copy. |
| `generateMetrics` | The Python font generator, which writes the curated font<sup>G5</sup> files, metric records<sup>G15</sup>, notices<sup>G16</sup> and font manifest<sup>G11</sup> from local copies of the upstream fonts that `sources.json` pins. |
| `sources.json` | The pinned list of upstream fonts: for each family, the upstream revision or release archive, download URLs, SHA-256 digests, weights and required characters. |
| `enumerateProducerTests` | Chooses the test files the ordinary `pnpm test` run executes, including the test files under `src/` and any at the top level of `tests/`. It leaves out `tests/font-generation/`, which only `pnpm fonts:test` runs, and `tests/font-oracle/`, which only `pnpm fonts:oracle` runs. |
| `font-assets.md` | The font asset doc, the producer's maintenance guide for the curated fonts<sup>G5</sup>. It explains how to obtain the pinned font inputs<sup>G9</sup> and what each font gate<sup>G8</sup> checks. |

</small>

## 3. Shape of the solution

This section shows the parts the three strands touch and how they relate. The change is the first milestone, M1, of `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, a roadmap of follow-ups to a 2026-12-07 architectural review of PR 338, the pull request that adds the font system<sup>G12</sup> to the producer and is not yet merged. The roadmap sets this milestone's acceptance criteria, and every milestone in it merges into PR 338's branch, `feat/video-producer-font-system`, rather than into `develop`. The parts connect through one file, `apps/ava-video-producer/src/textMetrics/data/manifest.json`, the font manifest<sup>G11</sup>. The Python font generator writes it, the runtime imports it into every browser and render bundle, and this change adds a test to the ordinary test run that reads it and hashes every file it lists. The three font gates<sup>G8</sup> stay manual, and the results of running them on the macOS arm64 reference host<sup>G18</sup> now go into dated records in the font asset doc.

```mermaid
flowchart TD
  GEN["pnpm fonts:generate<br/>the Python generator writes curated fonts,<br/>metric records, notices and the manifest"]
  MAN["src/textMetrics/data/manifest.json<br/>the only font manifest:<br/>a SHA-256 for every curated font,<br/>metric record and notice"]
  RT["CuratedFontInstances<br/>imports the manifest<br/>into every browser<br/>and render bundle"]
  DIG["fontManifestDigests test,<br/>run by pnpm test (new)<br/>hashes each listed file<br/>and names every file that<br/>differs from the manifest"]
  GATES["Three font gates, run<br/>by hand on macOS arm64<br/>fonts:verify regenerates<br/>and compares bytes,<br/>fonts:test runs generator<br/>regression tests,<br/>fonts:oracle measures text<br/>in a pinned Chrome"]
  REC["Admission records in the font asset doc (new)<br/>each gate's result for one named revision"]
  GEN -->|"writes"| MAN
  MAN -->|"imported by"| RT
  MAN -->|"checked against committed bytes by"| DIG
  GATES -->|"fonts:verify compares regenerated bytes with"| MAN
  GATES -->|"results written into"| REC
```

> *The font manifest<sup>G11</sup> has one writer and one runtime reader. The new test checks the committed files against it, `fonts:verify` checks regenerated files against it, and all three gates' results now go into records.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **writes** | `pnpm fonts:generate` runs the Python generator in a staging directory, then copies the manifest<sup>G11</sup> it wrote to this path. |

The strands are independent in code and ordered in time. The digest test<sup>G6</sup> in §4 reads the manifest<sup>G11</sup> the runtime imports, which exists at the same path before and after §5, so it is correct on either side of §5's change. Work on §5's manifest change started only after a recorded run showed all three font gates<sup>G8</sup> passing at the revision the branch started from, and the last record in §6 certifies<sup>G3</sup> the revision after that change.

## 4. `pnpm test` now fails, naming the file, when a committed curated font, metric record or notice no longer matches its digest in the font manifest

This strand is the new check in the ordinary producer test run. It answers which files are checked, against which digests, how a failure reads, and what the check cannot detect. The check is one new test file, `apps/ava-video-producer/src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`, which this document calls the digest test<sup>G6</sup>. It holds three tests: the first checks the committed files (§4.2), and the second and third prove that a changed font and a deleted notice<sup>G16</sup> are reported (§4.3). `pnpm test` discovers test files under `src` recursively, so the file runs with no runner change. Its tests need no Python, browser or network access, and no Remotion licence of their own: `pnpm test` checks the licence before any test starts. The checks table in `apps/ava-video-producer/docs/video-theme.md` gains a row for it.

### 4.1 The font manifest records 323 digests of 39 files in four fields, so one file can be recorded many times

This subsection describes the data the test reads. The manifest<sup>G11</sup> does not hold one digest per file: it holds a `files` map and repeats each font's digests in the rows the runtime reads, so the same file can be recorded many times.

| Manifest field | Path it names | Digest field | Rows | Digests |
| --- | --- | --- | --- | --- |
| `files` | Each key: 14 curated WOFF2 fonts, 14 metric records<sup>G15</sup>, 10 notices<sup>G16</sup> (`OFL.txt` or `LICENSE.txt`, and `SOURCE.json`, per family) | The value | 38 | 38 |
| `instances[i]` | `assetPath` and `metricsPath` of each static font instance<sup>G10</sup> (12 primary font<sup>G17</sup> weights, 2 symbol fonts<sup>G20</sup>) | `assetSha256`, `metricsSha256` | 14 | 28 |
| `fallbackBindings[i]` | `assetPath` and `metricsPath` of the symbol font<sup>G20</sup> that supplies a character a primary font<sup>G17</sup> lacks, such as an arrow | `assetSha256`, `metricsSha256` | 128 | 256 |
| `sourcesSha256` | `scripts/fonts/sources.json`, the pinned list of upstream font sources | The value | 1 | 1 |

The test checks all four because different readers use different fields. Runtime font loading in the browser and render staging<sup>G19</sup> hash the font files they fetch or copy and reject one whose SHA-256 differs from the digest in its instance<sup>G10</sup> row. `CuratedFontInstances` uses the instance and binding<sup>G7</sup> rows to pair each font with its metric record<sup>G15</sup>, and throws when a binding row's digests differ from those of the symbol font instance it names. None of them reads the `files` map, and no runtime code hashes a metric record: the metric digests in those rows only identify records. `sourcesSha256` is a digest the manifest<sup>G11</sup> records too, so an edit to `scripts/fonts/sources.json` that was not followed by `pnpm fonts:generate` now fails `pnpm test` instead of only `pnpm fonts:verify`.

The overlap is uneven. `public/fonts/inter/400.woff2` is recorded twice, once in `files` and once as `instances[4].assetSha256`. `public/fonts/symbols/400.woff2` is recorded 118 times: once in `files`, once as an instance<sup>G10</sup>, and once in each of the 116 fallback bindings<sup>G7</sup> that route a character to it. Its metric record<sup>G15</sup> is recorded 118 times as well.

### 4.2 The test reports a file when it is missing or its bytes differ from any digest recorded for it

This subsection gives the rule that turns 323 recorded digests into at most one failure line per file. `_buildRecordedDigests` makes one expectation per digest in the table above, each carrying the path, the digest and `recordedAt`, the place in the manifest<sup>G11</sup> it came from. `_buildDigestsByPath` groups them by path with `makeBucketMap`, which gives 39 groups. Then each path is hashed once.

**File: `apps/ava-video-producer/src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`**

```typescript {10,11}
async function _findDigestIssues(options: {
  root: string;
  manifest: Readonly<DigestManifest>;
}): Promise<DigestIssue[]> {
  const checks = await Promise.all(
    ...
  );
  return checks.filter((check) => {
    return (
      check.observedSha256 === undefined ||
      check.recorded.some(propNotEq("sha256", check.observedSha256))
    );
  });
}
```

The elided `Promise.all` hashes each of the 39 paths once with `getSha256FromFile`, through `_readObservedSha256`, which returns `undefined` for a missing file (`ENOENT`) and rethrows any other read error. A path becomes an issue in two cases: the file is missing, or at least one digest recorded for it differs from the bytes on disk. Any other read error, such as a permission error, fails the test with that error rather than as an issue. Comparing against every recorded digest also covers a manifest<sup>G11</sup> that disagrees with itself: if `files` and an instance<sup>G10</sup> row recorded different digests for one file, the observed digest could match at most one of them, so the path is always reported.

**File: `apps/ava-video-producer/src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`**

```typescript {7}
function _buildDigestIssueLine(issue: Readonly<DigestIssue>): string {
  const recordedDigestsText = issue.recorded
    .map((recordedDigest) => {
      return `${recordedDigest.recordedAt} ${recordedDigest.sha256}`;
    })
    .join(", ");
  return `${issue.path}: observed ${issue.observedSha256 ?? "no file"}, recorded ${recordedDigestsText}`;
}
```

The first test runs the rule against the producer directory and asserts the issue list is empty, with one of these lines per issue as the failure message. A worked example: flip the first byte of `public/fonts/inter/400.woff2` from `0x77` to `0x76`.

| Step | Value for `public/fonts/inter/400.woff2` |
| --- | --- |
| Recorded digests | `files["public/fonts/inter/400.woff2"]` and `instances[4].assetSha256`, both `b5e19562d11ef375cfcb434b92cda5023c80651e4b7cc94a3f95bcc9a65f2244` |
| Observed digest | `796d597d91bcb194671af34a7b112c31d4d272fd3675d1d4ad29108f8a557498` |
| Issue | Yes: both recorded digests differ from the observed one |

The failure message is that single line:

```text
public/fonts/inter/400.woff2: observed 796d597d91bcb194671af34a7b112c31d4d272fd3675d1d4ad29108f8a557498, recorded files["public/fonts/inter/400.woff2"] b5e19562d11ef375cfcb434b92cda5023c80651e4b7cc94a3f95bcc9a65f2244, instances[4].assetSha256 b5e19562d11ef375cfcb434b92cda5023c80651e4b7cc94a3f95bcc9a65f2244
```

A deleted notice<sup>G16</sup> reads `observed no file`, which the third test asserts word for word for `public/fonts/inter/OFL.txt`. A changed `public/fonts/symbols/400.woff2`, the symbol font<sup>G20</sup> built from DejaVu Sans, produces one line that lists all 118 places its digest is recorded. A changed `public/fonts/controlSymbols/400.woff2`, the other symbol font, lists 14.

### 4.3 Two tests work on copies of the committed files in a temporary directory to prove that a changed font and a deleted notice are reported

This subsection covers how the test proves its own failure path without touching the repository. The second and third tests each create a fresh directory with `fs.mkdtemp` under the system temporary directory, copy the 39 recorded files into it at the same relative paths, change the copy, run the same rule against that directory, and remove it in `finally`.

**File: `apps/ava-video-producer/src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`**

```typescript {2,6,9,12,14}
test("one changed byte in a committed curated font is reported at that font's manifest path", async () => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), "font-manifest-digests-"),
  );
  try {
    await _copyRecordedFiles({ root, manifest: fontManifest });
    const fontPath = path.join(root, CHANGED_FONT_PATH);
    const bytes = await fs.readFile(fontPath);
    bytes.writeUInt8(bytes.readUInt8(0) ^ 1, 0);
    await fs.writeFile(fontPath, bytes);
    const issues = await _findDigestIssues({ root, manifest: fontManifest });
    assert.deepEqual(issues.map(prop("path")), [CHANGED_FONT_PATH]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
```

The second test asserts that exactly one path is reported and that it is the changed font. That proves, on a copy, the roadmap's first acceptance criterion for this milestone: changing one byte of a committed curated font<sup>G5</sup> makes the normal suite fail and name the file. The third deletes `public/fonts/inter/OFL.txt` from its copy and asserts the exact `observed no file` line. Working on copies keeps a crash from leaving a changed font in the checkout, and keeps any other test that reads the same committed font during a parallel run from seeing the changed byte. Separately, the test resolves the producer directory from `import.meta.url` rather than the working directory, and each run gets its own `fs.mkdtemp` directory rather than a fixed temporary path.

### 4.4 The new test proves only that committed files match the font manifest's digests, so a file edited together with its digests still passes

This subsection states the check's limits: a passing digest test<sup>G6</sup> proves only that the committed bytes match the digests the manifest<sup>G11</sup> records.

| Change | Digest test | What catches it |
| --- | --- | --- |
| A file edited without its manifest<sup>G11</sup> entry | Fails and names the file | The digest test<sup>G6</sup> |
| A file and every digest the manifest<sup>G11</sup> records for it edited together | Passes | `pnpm fonts:verify`, which regenerates every output from the font inputs<sup>G9</sup> and compares bytes |
| Metric records<sup>G15</sup> that match the manifest<sup>G11</sup> and that the generator rebuilds exactly, but that disagree with how the pinned Chrome draws the font | Passes | `pnpm fonts:oracle`, which measures text in the pinned Chrome Headless Shell |
| A file the manifest<sup>G11</sup> does not list, such as the classic Figtree font<sup>G4</sup> at the top of `public/fonts`, or an extra file dropped into a curated family directory | Passes | For the classic Figtree font<sup>G4</sup>, `VideoThemeHashes.test.ts`, which checks it against a digest pinned in code; for an extra file, nothing |
| A notice<sup>G16</sup> whose line endings a checkout converted | Fails and names the notice<sup>G16</sup> | The digest test<sup>G6</sup>, on purpose: it compares exact bytes, so a checkout's conversion counts as an edit |

## 5. The font generator writes one manifest, at the path the producer's runtime already imports

This strand removes the second manifest<sup>G11</sup> copy. Before it, the generator wrote identical bytes to `scripts/fonts/manifest.json` and `src/textMetrics/data/manifest.json`, and `pnpm fonts:verify` compared both. It is independent of §4, and it was made only after the baseline record in §6.1 showed all three gates passing.

### 5.1 `pnpm fonts:generate` writes, and `pnpm fonts:verify` compares, only `src/textMetrics/data/manifest.json`

This subsection traces the code that `pnpm fonts:generate` and `pnpm fonts:verify` run, where the second manifest<sup>G11</sup> write was removed. Both commands call `generateFontAssets`, which runs the Python generator into a fresh temporary staging directory and then either copies the outputs into the producer directory or compares them byte for byte with the committed files.

**File: `apps/ava-video-producer/scripts/fonts/generateMetrics/manifest_io.py`**

```python {4}
def generate(args):
    ...
    manifest_bytes = canonical(manifest)
    write(args.output_root, "src/textMetrics/data/manifest.json", manifest_bytes)
```

**File: `apps/ava-video-producer/scripts/fonts/generateFontAssets.ts`**

```typescript {2,9,12}
/** The one font manifest: generation writes it and the runtime imports it. */
const FONT_MANIFEST_PATH = "src/textMetrics/data/manifest.json";
...
export async function generateFontAssets(
  input: Readonly<GenerateFontAssetsInput>,
): Promise<FontAssetManifest> {
  ...
    const manifest = JSON.parse(
      await fs.readFile(path.join(stagingRoot, FONT_MANIFEST_PATH), "utf8"),
    ) as FontAssetManifest;
    const files = Array.from(
      new Set([...Object.keys(manifest.files), FONT_MANIFEST_PATH]),
    );
  ...
}
```

`FONT_MANIFEST_PATH` names the path once, for both the read of the staging manifest<sup>G11</sup> and the list of files to apply or verify. The Python side names the same path in its one remaining manifest `write` call.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 360}}}%%
flowchart TD
  CLI["pnpm fonts:generate or<br/>pnpm fonts:verify<br/>calls generateFontAssets"]
  PY["generateMetrics.py, run into<br/>a fresh staging directory<br/>writes curated fonts,<br/>metric records, notices and<br/>src/textMetrics/data/manifest.json, once"]
  READ["generateFontAssets reads<br/>the staging manifest<br/>at FONT_MANIFEST_PATH<br/>and lists every<br/>manifest.files entry<br/>plus that one path"]
  GENW["generate: copy each<br/>listed file into the<br/>producer directory"]
  VERC["verify: compare each<br/>listed file byte for byte<br/>with the committed copy,<br/>and on a difference<br/>throw '&lt;path&gt; drift'<br/>and write nothing"]
  CLI --> PY --> READ
  READ -->|"generate"| GENW
  READ -->|"verify"| VERC
```

> *Both modes act on the same list: every `files` entry plus the one manifest<sup>G11</sup> path. The deleted `scripts/fonts/manifest.json` is in neither the list nor the staging output.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **generate** | `pnpm fonts:generate`, which copies the generated files into the producer directory. |
> | **verify** | `pnpm fonts:verify`, which compares the generated files with the committed ones and writes nothing into the producer directory. |
> | **`FONT_MANIFEST_PATH`** | The constant in `generateFontAssets.ts` that holds `src/textMetrics/data/manifest.json`. |
> | **`manifest.files`** | The font manifest's<sup>G11</sup> `files` map, from each curated font<sup>G5</sup> file, metric record<sup>G15</sup> and notice<sup>G16</sup> to its SHA-256. |

### 5.2 The remaining manifest's bytes are unchanged, so nothing the runtime reads changes

This subsection argues that removing the second manifest<sup>G11</sup> write leaves the remaining manifest's bytes unchanged, so no rendered output changes. It can be checked on paper from `generate`:

1. The manifest<sup>G11</sup> is built from two constants, `schemaVersion` and `generatorVersion`, the digest of `scripts/fonts/sources.json`, the instance<sup>G10</sup> rows, the fallback bindings<sup>G7</sup> and the digests of the files the generator wrote. None of these depends on where the manifest is written.
2. `files` lists the notices<sup>G16</sup>, fonts and metric records<sup>G15</sup> written before the manifest<sup>G11</sup> exists. Neither manifest path was ever in it, so dropping one manifest write cannot change any digest in it.
3. `canonical` serializes with sorted keys, fixed separators and a final newline, so the same manifest<sup>G11</sup> always gives the same bytes.
4. The removed line wrote those same bytes to the second path.

So `src/textMetrics/data/manifest.json` is byte-identical before and after. The evidence agrees: nothing under `src/textMetrics/data` changes between the start revision and this branch, and both admission records<sup>G1</sup> give the manifest<sup>G11</sup> SHA-256 `5ecc7f521c9094b478f9dd570a5f14b3043bfa2261630b17dc3aa05d64ef1f93`.

| Reader or writer | Before | After |
| --- | --- | --- |
| `CuratedFontInstances.ts` (runtime) | Imports the `src/textMetrics/data` copy | Unchanged |
| Files whose edits make the producer's local preview server rebuild its pages (`_findThemeSourceFiles` in `showcaseVitePluginHelpers.ts`) | Includes the `src/textMetrics/data` copy | Unchanged |
| Code that loads every curated font<sup>G5</sup> into Chrome for `pnpm fonts:oracle` (`scripts/fonts/fixtures/FontOracle.ts`) | Reads it through `CuratedFontInstances` | Unchanged |
| `textRunValidationAndFallbacks.integration.test.ts` | Imported the `scripts/fonts` copy | Imports the `src/textMetrics/data` copy |
| `manifest_io.py` and `generateFontAssets.ts` | Wrote and verified both copies | Write and verify one |
| `.oxfmtignore` (repository root) | Listed `scripts/fonts/manifest.json` separately | That line is gone; the existing `src/textMetrics/data/**/*.json` entry covers the remaining file |
| `public/fonts/README.md` and the font asset doc | Named `scripts/fonts/manifest.json` | Name `src/textMetrics/data/manifest.json` |

The copy that stays is the one every runtime consumer already loaded, so only tooling, two tests (the one in the table and the generator's regression test in §5.3) and docs changed. Keeping the `scripts/fonts` copy instead would have made a runtime file under `src/` import from `scripts/`, pulling a tooling file into every browser and render bundle.

### 5.3 The generator's regression test checks that generation writes the manifest at one path, and that `pnpm fonts:verify` rejects a changed manifest without overwriting it

This subsection covers the regression test that checks §5.1's change. It runs only under `pnpm fonts:test`, because it needs the pinned Python environment: it builds a small TrueType font as the generator's input, then generates into a temporary output directory.

**File: `apps/ava-video-producer/tests/font-generation/generateFontAssets.integration.test.ts`**

```typescript {4,6,8-10}
test("generation writes the manifest only at the runtime path and verification rejects manifest drift without repair", async () => {
  ...
    const writtenManifestPaths = (
      await fs.readdir(outputRoot, { recursive: true })
    ).filter((relativePath) => {
      return path.basename(relativePath) === "manifest.json";
    });
    assert.deepEqual(writtenManifestPaths, [
      "src/textMetrics/data/manifest.json",
    ]);
  ...
});
```

The test lists every file named `manifest.json` anywhere under the output directory and requires exactly one, at the runtime path. It then checks that the file parses to the manifest<sup>G11</sup> `generateFontAssets` returned, that a verification run rejects a changed manifest with its path and `drift` and leaves the changed file in place, and that a fresh generation restores the original bytes. Scanning for every `manifest.json` also catches a manifest written to some third path, and it keeps the deleted path out of the test, so a search for `scripts/fonts/manifest` finds nothing outside this milestone's spec and plan under `docs/superpowers/`.

## 6. The font asset doc records each font gate's result for a named revision, with a rule for when a record covers a later revision

This strand is the evidence the roadmap asked for: a result for each font gate<sup>G8</sup>, run on the macOS arm64 reference host<sup>G18</sup>, for the revision that will merge into PR 338's branch, `feat/video-producer-font-system`. It lives in a new final section, "Admission records<sup>G1</sup>", of `apps/ava-video-producer/docs/font-system/font-assets.md`.

### 6.1 Both recorded runs passed all three font gates, one before and one after the second manifest copy was removed

This subsection says what was run and what a record holds. Each gate<sup>G8</sup> ran whole, in the order `pnpm fonts:verify`, `pnpm fonts:test`, `pnpm fonts:oracle`, one at a time, from a clean working tree on macOS 15.1 arm64. A record lists the revision, the reason, the host, Node and pnpm versions, Remotion, the Chrome Headless Shell version with the SHA-256 of the executable, the Python environment, the digest of `scripts/fonts/sources.json`, the digest of the manifest<sup>G11</sup>, and one row per gate.

| Record | Reason | `fonts:verify` | `fonts:test` | `fonts:oracle` |
| --- | --- | --- | --- | --- |
| Revision `a0818ccbd` | Baseline before any change | Pass, 14 instances, 5.8 s | Pass, 9 of 9, 0 skipped, 6.7 s | Pass, 67 of 67, 0 skipped, 431 s |
| Revision `b7d93143d` | After manifest consolidation<sup>G14</sup> | Pass, 14 instances, 5.2 s | Pass, 9 of 9, 0 skipped, 7.8 s | Pass, 67 of 67, 0 skipped, 444 s |

A skipped count above zero counts as a failure, since every gate<sup>G8</sup> runs without conditional skips, and a run narrowed with `--test-name-pattern` is for diagnosis and never produces a record. The Chrome digest in both records equals the pinned `b469d05c698ccf9f4ae3dc43fb194fbdcf56f9da1fc46dcc19f2bf9fe2aa20b8`. In both runs `fonts:verify` read the pinned font inputs<sup>G9</sup> and the Python environment from a directory outside the repository, through `--source-dir` and `--python`, because the checkout had no `scripts/fonts/.inputs`; the records say so without naming the path.

### 6.2 A record of passing font gate runs still applies to a later revision only when the diff between the two lists nothing but Markdown files under the repository's or the producer's `docs/` directory

This subsection gives the rule for whether a record still applies after more commits land on the branch. A record certifies<sup>G3</sup> the revision it names. It also certifies a later revision when `git diff --name-only <recorded>..<later>` lists only Markdown files under a `docs/` directory, either the repository's or the producer's. Any other change before integration<sup>G13</sup>, including a merge that brings in another change's code, means all three gates run again on the new revision and a new record goes on top. A change to a font asset, a metric record<sup>G15</sup>, the manifest<sup>G11</sup> or the generator always requires running all three again.

```mermaid
stateDiagram-v2
  state "No record certifies<br/>the new revision:<br/>all three gates<br/>must run again" as rerun
  state "A record certifies revision R" as certified
  [*] --> certified: fonts:verify, fonts:test<br/>and fonts:oracle pass at R<br/>and a record is added
  certified --> rerun: any other commit,<br/>including a merge<br/>that brings in code
  rerun --> certified: the gates pass at the<br/>new revision and a new<br/>record goes on top
  certified --> certified: the next commit changes<br/>only Markdown under<br/>a docs/ directory
```

> *A docs-only Markdown commit keeps the record valid. That is what lets the commit that writes a record, and later spec, plan and walkthrough commits, leave the record in force.*

The rule does not cover a run in which a gate<sup>G8</sup> fails: the doc gives no format for recording a failure, which §9 asks about. On this branch the final record names `b7d93143d`. The commit after it adds that record to the producer's `docs/font-system/font-assets.md` and nothing else, so the record still certifies<sup>G3</sup> the branch head.

### 6.3 The font asset doc now names the three test files that `pnpm fonts:oracle` runs

This is a small correction in the same doc.

#### The Problem

The doc named a single `tests/font-oracle/fontOracle.integration.test.ts`, which does not exist.

#### The Solution

The doc now names the three test files that `runFontOracleCommand.ts`, the script behind `pnpm fonts:oracle`, passes to Node's test runner: `fontOracleRepertoire.integration.test.ts`, `fontOraclePlacement.integration.test.ts` and `fontOracleVerticals.integration.test.ts` under `tests/font-oracle/`. They stay outside the ordinary test run, which `enumerateProducerTests.test.ts` asserts.

## 7. Decisions

- **The new `pnpm test` check of committed font files lives in `src/textMetrics/__tests__/`, beside the font manifest<sup>G11</sup> and the metric records<sup>G15</sup> it checks.** Rejected: `scripts/fonts/__tests__/`, beside the generator, because after §5's change the only checked file under `scripts/fonts` is `sources.json`; and the top level of `tests/`, which is discovered but holds no test files and is no closer to the data. It would move if the manifest moved.
- **The new `pnpm test` check covers every digest the font manifest<sup>G11</sup> records, not only the `files` map.** Rejected: `files` only, which skips the instance<sup>G10</sup> and binding<sup>G7</sup> digests that runtime loading and render staging<sup>G19</sup> actually use, and skips `sourcesSha256`. The narrower check would be enough only if those digests were derived from `files` at load time rather than stored separately.
- **`src/textMetrics/data/manifest.json` is the copy that stays, and `scripts/fonts/manifest.json` is deleted.** Rejected: keeping the `scripts/fonts` copy, which would make the runtime import from `scripts/` and change the path the local preview server watches; and keeping both with one derived or symlinked, which still leaves two paths to read. Inputs stay under `scripts/fonts` and outputs under `public/fonts` and `src/textMetrics/data`; the manifest<sup>G11</sup> is an output. A consumer that could not reach `src/` would reopen this.
- **The new `pnpm test` check hashes files with the producer's `scripts/lib/getSha256FromFile.ts`.** Rejected: calling `node:crypto` directly so that a test under `src/` would not import from `scripts/`. Several tests under `src/` already import from `scripts/`, and the helper streams the file and imports only `node:crypto` and `node:fs`, so the test still needs no Python, browser or Remotion licence of its own. If the helper ever gained an import with side effects, such as the licence guard, the test should hash with `node:crypto` directly.
- **To prove that a changed font and a deleted notice<sup>G16</sup> are reported, two tests change copies of the committed files in a temporary directory.** Rejected: flipping a byte of a committed font in place, which leaves the checkout dirty if the test crashes and can race other tests that read the same font in a parallel run. The 39 copied files total about 0.9 MB; a manifest<sup>G11</sup> large enough to make copying slow would argue for changing a byte of an in-memory buffer instead.
- **The generator's regression test (§5.3) scans its output directory for every file named `manifest.json` rather than asserting that `scripts/fonts/manifest.json` is absent.** Rejected: the absence check, which names the deleted path in live code and would miss a manifest<sup>G11</sup> written to a third path. A generator that one day writes another file named `manifest.json` for a different purpose would make the scan fail, and the test would then need to name the paths it rejects.
- **Work on removing the second manifest<sup>G11</sup> copy started only after a recorded run showed all three font gates<sup>G8</sup> passing at the revision the branch started from.** Rejected: requiring only `fonts:verify` and `fonts:test`, on the grounds that the oracle<sup>G2</sup> reads nothing the manifest change touches. The roadmap allows the manifest change only once the gates are green, and that rule was kept; the baseline passed, so the choice did not change the outcome. A baseline oracle failure caused by text measurement code outside the font pipeline would have been the case for the narrower rule, since the oracle cannot judge the manifest change.
- **All three font gates<sup>G8</sup> ran again after the second manifest<sup>G11</sup> copy was removed, not only `fonts:verify`.** Rejected: rerunning only `fonts:verify`, because the manifest change touched the generator and its regression test, and the record has to certify<sup>G3</sup> the revision that is integrated<sup>G13</sup>. The oracle<sup>G2</sup> rerun took about seven and a half minutes; an oracle run measured in hours would argue for rerunning only the gates that read a changed file.
- **A record of passing font gate<sup>G8</sup> runs stays valid across commits that change only Markdown files under the repository's or the producer's `docs/` directory.** Rejected: invalidating a record on any later commit, under which the commit that writes a record would invalidate it; and accepting only the repository's top-level `docs/`, which would exclude the producer's doc that holds the records. A gate that read a Markdown file under `docs/` would break this rule.

## 8. Deliberately not handled

- CI runs neither the digest test<sup>G6</sup> nor the font gates<sup>G8</sup>. The repository's CI does not run the producer suite today; wiring it is a later milestone of the roadmap.
- No committed font, metric record<sup>G15</sup> or notice<sup>G16</sup> was regenerated or edited, and no tolerance, threshold, skip, pinned digest or pinned version changed.
- The digest test<sup>G6</sup> checks only files the manifest<sup>G11</sup> lists. The classic Figtree font<sup>G4</sup> and its notice<sup>G16</sup> at the top of `public/fonts` were never in the manifest; an ordinary test checks that font against a digest pinned in code instead.
- The M1 spec and plan under `docs/superpowers/` still name `scripts/fonts/manifest.json`, because they describe this change.

## 9. Open questions

1. A changed `public/fonts/symbols/400.woff2`, the symbol font<sup>G20</sup> built from DejaVu Sans, produces one failure line that lists all 118 places its digest is recorded, about twelve kilobytes of text. Is one long line acceptable, or should the line list the first few places and a count?
2. The "Admission records<sup>G1</sup>" section shows the record format by example and does not say how to record a gate<sup>G8</sup> that fails, although later milestones will append records under the same rule. Should it carry a failure entry format?

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. No database, dev server or sign-in is involved. From the repository root, install workspace dependencies if the checkout has none, then change to the producer directory. Every later command runs there.

   ```sh
   pnpm install
   cd apps/ava-video-producer
   ```

2. Run the digest test<sup>G6</sup> on its own. Expect three passing tests.

   ```sh
   node --import tsx --test src/textMetrics/__tests__/fontManifestDigests.integration.test.ts
   ```

3. Flip the first byte of a committed curated font<sup>G5</sup>, then run the digest test<sup>G6</sup> again.

   ```sh
   node -e 'const fs=require("node:fs");const p="public/fonts/inter/400.woff2";const b=fs.readFileSync(p);b[0]^=1;fs.writeFileSync(p,b);'
   node --import tsx --test src/textMetrics/__tests__/fontManifestDigests.integration.test.ts
   ```

   - **Before this change:** the ordinary test run had no test that compared every committed font file with the manifest<sup>G11</sup>, so nothing named the changed file.
   - **Now:** all three tests fail, because the other two copy the changed font into their temporary directories. The second test then flips the same byte back in its copy, so it finds no changed font, and the third reports the changed font as well as the deleted notice<sup>G16</sup> it expects alone. The first test's message is one line that starts with:

     > public/fonts/inter/400.woff2: observed

     and lists `files["public/fonts/inter/400.woff2"]` and `instances[4].assetSha256`.

4. Restore the font and confirm the working tree is clean.

   ```sh
   git checkout -- public/fonts/inter/400.woff2
   git status --short
   ```

5. Run the test that now imports the runtime manifest<sup>G11</sup>, and the discovery test that keeps the browser oracle<sup>G2</sup> out of the ordinary run. Expect both to pass.

   ```sh
   node --import tsx --test src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts
   node --import tsx --test scripts/testing/enumerateProducerTests/enumerateProducerTests.test.ts
   ```

6. Confirm one manifest<sup>G11</sup> remains, and that its hash is `5ecc7f521c9094b478f9dd570a5f14b3043bfa2261630b17dc3aa05d64ef1f93`.

   ```sh
   git -C ../.. grep -n "scripts/fonts/manifest" -- . ':!docs/superpowers'
   ls scripts/fonts/manifest.json
   shasum -a 256 src/textMetrics/data/manifest.json
   ```

   - **Before this change:** `scripts/fonts/manifest.json` existed, and the search found it in the formatter ignore list, the font asset doc, the fonts README, the generator code and two tests.
   - **Now:** the search prints nothing and `ls` reports no such file.

7. Provision the pinned Python environment and font inputs<sup>G9</sup> as `docs/font-system/font-assets.md` describes under "Obtain the exact local inputs". Then run the generator regression gate<sup>G8</sup> and verification. Both commands, like `pnpm fonts:oracle` in step 8, first check the Remotion licence keys that the repository root's `.env.video-producer.example` describes, and stop with setup guidance when they are missing. Expect `9` tests passing with `0` skipped, and `Verified 14 pinned font instances.` with no file changed.

   ```sh
   pnpm fonts:test
   ```

   ```sh
   pnpm fonts:verify --source-dir "scripts/fonts/.inputs" --python "scripts/fonts/.venv/bin/python"
   ```

8. On macOS arm64 only, provision the pinned Chrome Headless Shell and run the browser oracle<sup>G2</sup>. It takes about seven and a half minutes. Expect `67` tests passing with `0` skipped.

   ```sh
   node --import tsx scripts/requireLicense.ts && pnpm exec remotion browser ensure
   ```

   ```sh
   pnpm fonts:oracle
   ```

9. Open `docs/font-system/font-assets.md` and read "Admission records<sup>G1</sup>" at the end. Confirm that the diff from the newest record's revision to `HEAD` lists only Markdown files under a `docs/` directory.

   ```sh
   git diff --name-only b7d93143de8df6abcb929e00139e8268b4de3d2d..HEAD
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Admission record | A dated entry at the end of the producer's `docs/font-system/font-assets.md`, under "Admission records", showing that all three font gates<sup>G8</sup> passed at one named revision on the reference host<sup>G18</sup>. The doc calls accepting the curated fonts<sup>G5</sup> for use "admission", and a record is its evidence. |
| **G2** Browser oracle (oracle) | The `pnpm fonts:oracle` font gate<sup>G8</sup>, which the code calls the font oracle. It loads every curated font<sup>G5</sup> into the pinned Chrome Headless Shell and fails when the widths and positions Chrome measures for sample text disagree with the metric records<sup>G15</sup>. |
| **G3** Certify | An admission record<sup>G1</sup> certifies a revision when it counts as proof that all three font gates<sup>G8</sup> pass there: the revision the record names, or a later one whose diff from it lists only Markdown files under the repository's or the producer's `docs/` directory (§6.2). |
| **G4** Classic Figtree font | `public/fonts/figtree-latin.woff2`, the Figtree font the producer used before the font system<sup>G12</sup>, kept unchanged for the `classic`, `starter` and `avandar` themes. The font generator does not build it, and the font manifest<sup>G11</sup> does not list it. |
| **G5** Curated font | A font the producer builds itself from pinned upstream font files with its Python font generator: the Figtree Studio, Inter and JetBrains Mono families a video theme can choose, and two symbol fonts<sup>G20</sup>. The font manifest<sup>G11</sup> lists every curated font file, and the classic Figtree font<sup>G4</sup> is not one. |
| **G6** Digest test | The test file this change adds to the producer's `pnpm test`, `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`. It hashes every file the font manifest<sup>G11</sup> records a digest for and names each one that is missing or whose bytes no longer match (§4). |
| **G7** Fallback binding (binding) | One row of the font manifest's<sup>G11</sup> `fallbackBindings` list. It names one character that one primary font instance<sup>G10</sup> lacks, such as an arrow missing from Figtree Studio at weight 400, and the symbol font instance that draws it instead, with that instance's file paths and digests. |
| **G8** Font gate (gate) | One of three manual checks of the curated fonts<sup>G5</sup>: `pnpm fonts:verify` rebuilds every generated file and compares bytes, `pnpm fonts:test` runs the font generator's regression tests, and `pnpm fonts:oracle` measures text in a pinned Chrome. Each needs setup that `pnpm test` cannot assume, so nothing runs them automatically. |
| **G9** Font inputs | The original upstream font and licence files that `scripts/fonts/sources.json` pins by URL and SHA-256, downloaded into a directory git ignores, `scripts/fonts/.inputs` by default. The font generator builds every curated font<sup>G5</sup> from them. |
| **G10** Font instance (instance) | One curated font<sup>G5</sup> at one weight, saved as its own WOFF2 file with every adjustable setting fixed, such as Inter at weight 400. There are 14: four weights of each primary font<sup>G17</sup>, and the two symbol fonts<sup>G20</sup> at weight 400. |
| **G11** Font manifest (manifest) | The JSON file `src/textMetrics/data/manifest.json`, which the font generator writes. It records the SHA-256 of every curated font<sup>G5</sup> file, metric record<sup>G15</sup> and notice<sup>G16</sup>, and of `scripts/fonts/sources.json`, and lists the font instances<sup>G10</sup> and fallback bindings<sup>G7</sup> the producer loads. |
| **G12** Font system | The curated fonts<sup>G5</sup>, their metric records<sup>G15</sup>, the font manifest<sup>G11</sup>, the font generator and the font gates<sup>G8</sup>, which PR 338 adds to the producer. |
| **G13** Integration (integrated) | Merging this branch into `feat/video-producer-font-system`, the branch of PR 338, which adds the font system<sup>G12</sup> and is not yet merged into `develop`. Every milestone of the roadmap merges into that branch. |
| **G14** Manifest consolidation (consolidation) | This change's removal of the second, identical copy of the font manifest<sup>G11</sup>, `scripts/fonts/manifest.json`, so that the font generator writes the manifest only to `src/textMetrics/data/manifest.json` (§5). |
| **G15** Metric record | A committed JSON file under `src/textMetrics/data/`, one for each font instance<sup>G10</sup>, that gives every character's width and the box around its drawn shape, plus line spacing and underline measurements. The producer lays out on-screen text from these numbers. |
| **G16** Notice | One of the two text files the font generator writes beside each curated font<sup>G5</sup> family's fonts: the upstream licence (`OFL.txt` or `LICENSE.txt`) and `SOURCE.json`, which records where the font came from and how it was changed. |
| **G17** Primary font | One of the three curated font<sup>G5</sup> families a video theme sets text in: Figtree Studio, Inter and JetBrains Mono. A character a primary font lacks is drawn with a symbol font<sup>G20</sup> instead. |
| **G18** Reference host | A Mac with Apple silicon (macOS on arm64) that has the pinned Remotion 4.0.516 and Chrome Headless Shell 149.0.7790.0. Only font gate<sup>G8</sup> runs on such a host can produce an admission record<sup>G1</sup>. |
| **G19** Render staging | The step that copies only the font files a video uses into a fresh directory before a render, a preview or a build of the producer's showcase gallery, after checking each file's SHA-256 against a pinned digest: for a curated font<sup>G5</sup>, the digest the font manifest<sup>G11</sup> records for its font instance<sup>G10</sup>, and for the classic Figtree font<sup>G4</sup>, a digest pinned in code. The code is `scripts/lib/stageSelectedPublicAssets.ts`. |
| **G20** Symbol font | One of two curated fonts<sup>G5</sup>, at weight 400 only, that draw characters the primary fonts<sup>G17</sup> lack, such as arrows and a check mark: Avandar Symbols, built from DejaVu Sans, and Avandar Control Symbols, built from Noto Sans Symbols 2. |

</small>
