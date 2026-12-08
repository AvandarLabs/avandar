# Font System M1: Font Gates Recorded, Font Bytes Checked in the Normal Suite (Design)

- **Roadmap:** `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, milestone M1.
- **Source:** review finding 2 of the 2026-12-07 architectural review of PR 338.
- **Branch:** `feat/fs-m1-font-gates`, cut from `a0818ccbd` on `feat/video-producer-font-system`.
- **Kickoff decisions applied:** M1 row of the first table (a gate failure M1 cannot fix inside the font pipeline does not stop other milestones and blocks the final push until fixed or accepted, decision C1). M1 default of the second table (gate results go into a dated admission record in `docs/font-system/font-assets.md`), kept unchanged.

Paths are relative to `apps/ava-video-producer` unless they start with `docs/superpowers`, `docs/roadmaps` or name the repository root (`.oxfmtignore`).

## Intent

The three font gates (`fonts:oracle`, `fonts:verify`, `fonts:test`) sit outside normal test discovery and nothing runs them. The generator and the measurement core were refactored after the metric records were last generated. M1 runs the gates on the reference host, records the results where a reviewer of PR 338 can read them, and adds a Node-only test to the ordinary producer suite that fails, naming the file, when a committed curated font, metric record or notice differs from the digest the font manifest records for it. Once the gates are green, the font manifest is written to one location instead of two identical ones. The stale oracle test file name in the asset doc is corrected.

## Live state at the start revision

Verified by reading the code at `a0818ccbd`. Nothing was built, run or tested to write this spec, except a read-only hash of the committed files against the manifest.

| Fact | Where |
| --- | --- |
| The generator writes identical manifest bytes to two paths: `scripts/fonts/manifest.json` and `src/textMetrics/data/manifest.json`. The two committed copies are byte-identical. | `scripts/fonts/generateMetrics/manifest_io.py` (last two lines of `generate`) |
| `generateFontAssets` reads the staging manifest from `scripts/fonts/manifest.json` and applies or verifies both paths plus every `files` entry. | `scripts/fonts/generateFontAssets.ts` |
| The runtime imports the `src/textMetrics/data` copy, beside the 14 metric records it binds. This is the only manifest the browser bundles, Remotion renders and the oracle fixture (through `CuratedFontInstances`) load. | `src/videoTheme/videoFontRegistry/CuratedFontInstances.ts` |
| The showcase build watches the `src/textMetrics/data` copy. | `scripts/showcase/showcaseVitePluginHelpers.ts` (`_findThemeSourceFiles`) |
| One ordinary test imports the `scripts/fonts` copy. | `src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts` |
| One generation test asserts the two copies mirror each other and that verification rejects drift in the runtime copy. | `tests/font-generation/generateFontAssets.integration.test.ts` ("fresh generation mirrors the runtime manifest ...") |
| No runtime file under `src/` imports anything from `scripts/`. | Repository search |
| The formatter ignores `src/textMetrics/data/**/*.json` and, separately, `scripts/fonts/manifest.json`. | `.oxfmtignore` (repository root) |
| Docs name `scripts/fonts/manifest.json` as the manifest. | `docs/font-system/font-assets.md`, `public/fonts/README.md`. Also `docs/font-system/spec.md` and `implementation-plan.md`, which M2 archives and deletes. |
| The manifest lists 38 files in `files`: 14 WOFF2 instances, 14 metric records and 10 notices (`OFL.txt` or `LICENSE.txt`, and `SOURCE.json`, per family). It also records each instance's `assetSha256` and `metricsSha256`, the same pair on each of its 128 `fallbackBindings`, and `sourcesSha256` for `scripts/fonts/sources.json`. | `src/textMetrics/data/manifest.json` |
| Every digest the manifest records matches the committed bytes at the start revision, including `sourcesSha256`. | Read-only hash, 2026-12-08 |
| Runtime loading and staging trust the instance and binding digests (`assetSha256`, `metricsSha256`), not the `files` map. | `src/textMetrics/loading/ensureFontAssets.ts`, `scripts/lib/stageSelectedPublicAssets.ts`, `CuratedFontInstances.ts` |
| `pnpm test` discovers `*.test.*` files recursively under `src`, `scripts`, `tests/helpers`, `tests/e2e/pipeline`, `avandar-adapter` and `showcase`, plus the top level of `tests`. `tests/font-oracle` and `tests/font-generation` are outside discovery, and a test asserts the oracle stays out. | `scripts/testing/enumerateProducerTests/` |
| `pnpm fonts:oracle` runs three files: `tests/font-oracle/fontOracleRepertoire.integration.test.ts`, `fontOraclePlacement.integration.test.ts` and `fontOracleVerticals.integration.test.ts`. The asset doc names a single `tests/font-oracle/fontOracle.integration.test.ts`, which does not exist. | `scripts/fonts/runFontOracleCommand/runFontOracleCommand.ts`, `docs/font-system/font-assets.md` ("Regression checks") |

## Goals

1. A Node-only test in the ordinary producer suite checks every digest the font manifest records against the committed bytes, and names each file that differs.
2. Each of the three gates has a recorded result on the reference host (macOS arm64) in a dated admission record in `docs/font-system/font-assets.md`, or a recorded, specific failure.
3. One font manifest file remains, every reader and writer uses it, and `fonts:verify` passes afterwards.
4. The asset doc names the oracle test files that exist.

## Non-goals

- Raising, widening or removing any tolerance, skip, threshold or pinned digest to make a gate pass.
- Admitting families, weights or scripts, or accepting a new upstream font revision.
- Regenerating the committed fonts or metric records (see section 3).
- CI wiring for the digest test or the gates (M10).
- Removing the browser digest check (AVA-783, dropped).
- Driving the curated record list from the manifest in `CuratedFontInstances` (journal item W7).
- Editing `docs/font-system/spec.md` and `implementation-plan.md`, which M2 archives and deletes.

## Design

### 1. Font digest test in the ordinary suite

**Location.** `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`.

The manifest stays in `src/textMetrics/data` (section 4), so the test sits in the `__tests__` directory of the folder that owns it, next to `textRunValidationAndFallbacks.integration.test.ts`, which already reads the manifest. It has no single module under test, so it is an integration test named after its behaviour, per `docs/rules/testing.md`. `src` is discovered recursively, so `pnpm test` runs it with no runner change. It follows the folder's camelCase naming.

Alternatives considered:

| Location | Verdict |
| --- | --- |
| `src/textMetrics/__tests__/` | **Chosen.** Beside the manifest and records it checks, and beside the existing test that imports the manifest |
| `scripts/fonts/__tests__/` | Rejected. It sits beside the generator, but after consolidation no checked file lives under `scripts/fonts` except `sources.json` |
| Top level of `tests/` | Rejected. Discovered, but holds no test files today and is no closer to the data |

**What it checks.** Each check is a separate expectation: a producer-relative path, the digest the manifest records for it, and where the manifest records it. The test collects expectations from every place the manifest records a file digest:

- `files[path]`, for all 38 listed files.
- `instances[i].assetSha256` at `assetPath`, and `instances[i].metricsSha256` at `metricsPath`.
- `fallbackBindings[i].assetSha256` and `metricsSha256`, at their paths.
- `sourcesSha256` at `scripts/fonts/sources.json`.

It hashes each distinct path once with SHA-256 and reports one issue per path whose bytes differ from any digest recorded for it, or for which the manifest records more than one digest. An issue names the producer-relative path, every digest recorded for it with where it was recorded, and the observed digest. A missing file is reported as an issue for its path, never as a bare `ENOENT`.

The instance and binding digests are included because runtime loading, staging and `CuratedFontInstances` trust them, not the `files` map. `sourcesSha256` is included because it is a digest the manifest records. A `sources.json` edit that was not followed by `pnpm fonts:generate` then fails in the ordinary suite instead of only in `fonts:verify`.

**Shape.** One private helper in the test file, for example `_findDigestIssues({ root, manifest })`, returns the issues as data. Each function stays at 45 lines or fewer, split into collecting expectations and hashing. Nothing outside the test uses it, so it stays in the test file. Hashing reuses the producer's file digest helper, `scripts/lib/getSha256FromFile.ts`, which imports only `node:crypto` and `node:fs`, so the test still needs no Python, browser or licence input.

**Tests.**

| Test name | Asserts |
| --- | --- |
| `every file the font manifest lists matches each digest the manifest records for it` | Run against the producer root, resolved from `import.meta.url`. The issue list is empty. On failure the assertion message lists one line per issue, so the red output names every drifted file |
| `one changed byte in a committed curated font is reported at that font's manifest path` | Copies every expected path into a fresh temporary root, flips one byte of `public/fonts/inter/400.woff2` in the copy, and asserts that the issues name exactly that one path. This is the red/green proof of the acceptance criterion, and it never mutates a committed file |

**Constraints.**

- It needs no Python, browser, network or licence input, and writes only inside its own temporary directory, which it removes in `finally`. The suite's licence guard already runs before the test runner starts. A test file is not an entry point.
- It is safe in a parallel run (M10). It resolves paths from `import.meta.url`, never `process.cwd()`, and shares no fixed temporary path.
- It reads the same manifest file `CuratedFontInstances.ts` imports. Before consolidation the two copies are byte-identical, so the test is correct on either side of section 4.
- Limit, stated in the docs: the test catches a file that changed without its manifest entry. It cannot tell a coordinated change of a file and its manifest entry from an honest regeneration. `pnpm fonts:verify` is the check for that.

### 2. Gate runs and the admission record

**Provisioning** follows `docs/font-system/font-assets.md` exactly. Install CPython 3.13.13 through `uv` with `--require-hashes`. Download the pinned font sources with the documented script, which asserts each committed digest before writing the ignored input. Provision the browser with the licence guard followed by `pnpm exec remotion browser ensure`. Provisioning writes only ignored paths (`scripts/fonts/.venv`, `scripts/fonts/.inputs`, `node_modules/.remotion`). It never edits `sources.json`, the manifest or a pinned digest. The controller does this outside the repository's commits.

**Run protocol.**

- The working tree is clean at the revision under test (`git status --porcelain` prints nothing), so the revision describes exactly what was tested.
- Run each gate whole and in this order: `pnpm fonts:verify`, `pnpm fonts:test`, `pnpm fonts:oracle`. Run them serially, never beside another build or test run in the worktree. Run all three even if one fails, so each has a result. `--test-name-pattern` is for diagnosis only and never produces an admission result.
- Keep raw logs outside the repository with the run evidence. The committed record carries no absolute personal path, secret, licence value or log dump.

**Record layout.** Add a final section `## Admission records` to `docs/font-system/font-assets.md`, after "Regression checks". It starts with a short paragraph saying that a record certifies the revision it names, and gives the rerun rule below. Records follow, newest first, in this format. Later milestones that rerun the gates under the cross-cutting font gates rule append records in the same format.

```markdown
### <YYYY-MM-DD>, revision <short SHA>

| Item | Value |
| --- | --- |
| Revision tested | `<full SHA>`, clean working tree |
| Reason | <for example: "M1 baseline before any change" or "M1 after manifest consolidation"> |
| Host | macOS <product version>, arm64 |
| Node / pnpm | <node --version> / <pnpm --version> |
| Remotion | <installed version> |
| Chrome Headless Shell | <version>, SHA-256 `<observed digest of the reference executable>` |
| Python environment | CPython <version>, fontTools <version>, Brotli <version> |
| Font inputs | `scripts/fonts/sources.json` SHA-256 `<digest>`, every input matched its committed digest on download |
| Font manifest | `src/textMetrics/data/manifest.json` SHA-256 `<digest>` |

| Gate | Command | Outcome | Result summary | Duration |
| --- | --- | --- | --- | --- |
| `fonts:verify` | `pnpm fonts:verify` | Pass or Fail | <CLI result line, for example "Verified 14 pinned font instances."> | <seconds> |
| `fonts:test` | `pnpm fonts:test` | Pass or Fail | <tests / pass / fail / skipped from the Node test summary> | <seconds> |
| `fonts:oracle` | `pnpm fonts:oracle` | Pass or Fail | <tests / pass / fail / skipped from the Node test summary> | <seconds> |

Failures (only when a gate failed):

- **<gate>: <test name or drifted file>.** <First assertion line, with paths made producer-relative.> Status: fixed in `<short SHA>` (see the later record), or open under decision C1, blocking the final push until fixed or accepted by the owner. Proposed owner: <milestone or triage issue>.
```

A skipped count above zero is a failure, since every gate runs without conditional skips. The Chrome digest must equal the pinned `b469d05c698ccf9f4ae3dc43fb194fbdcf56f9da1fc46dcc19f2bf9fe2aa20b8`. A mismatch fails the oracle before any geometry is checked.

**Validity and rerun rule.** A record certifies the revision it names. It also certifies a later revision when `git diff <recorded>..<later>` touches only Markdown files under `docs/`. That covers the commit that writes the record itself. Any other change before integration, including a merge that brings in another milestone's code, means the gates are rerun on the new revision and a new record is added. After M1, the roadmap's cross-cutting rule applies: a change to a font asset, a metric record, the manifest or the generator reruns all three gates and adds a record.

M1 produces at least two records. The baseline run at the start revision decides whether consolidation may proceed. The final run, after consolidation, certifies the head M1 integrates. When a gate is fixed inside the pipeline (section 3), an intermediate record shows the fix.

### 3. Gate failures and decision C1

**Font pipeline boundary.** A fix is inside the font pipeline when it changes only:

- the generator (`scripts/fonts/**`, including the Python package and `requirements.lock` mechanics, but not `sources.json` pins),
- the gate harnesses (`tests/font-oracle/**`, `tests/font-generation/**`, `scripts/fonts/fixtures/**`, `FontOracleReference.ts`, `runFontOracleCommand/`),
- the font docs.

The committed outputs (`public/fonts/<curated family>/`, `src/textMetrics/data/**`) are what the pipeline must reproduce, not something M1 rewrites to match a gate.

**Policy.**

1. Diagnose every failure to a root cause before changing anything (`systematic-debugging`). Fix with red/green when the cause is inside the boundary, then rerun all three gates and add a record.
2. **Committed bytes are the reference.** When `fonts:verify` reports drift, M1 changes the generator until it reproduces the committed bytes. It does not regenerate the committed fonts or records. Regenerating changes metric records and so changes what curated themes measure and draw, which needs the oracle, the conversion gate and a parity decision beyond M1. If the committed bytes cannot be reproduced by a correct generator, record the drifted files and the cause as a specific failure and escalate with the evidence.
3. **The measurement core is outside the boundary.** An oracle failure caused by the runtime measurement or layout code (`src/textMetrics/**/*.ts`, the text primitives) changes what every theme draws. It is recorded as a specific failure with its test name, assertion and suspected cause, and escalated with a proposed owner. It is not fixed in M1.
4. Never raise a tolerance, loosen a raster or numeric threshold, add a skip, narrow the admission run, or change a pinned digest or version.
5. Under C1, an unfixable failure is recorded in the admission record and reported in `worker_done`. It does not stop independent milestones, and it blocks the final push until the gates pass or the owner accepts the failure. The digest test, the doc correction and the record still land.

### 4. Manifest consolidation

**Which copy stays: `src/textMetrics/data/manifest.json`.**

| Option | Verdict |
| --- | --- |
| Keep `src/textMetrics/data/manifest.json` | **Chosen.** It is the copy the runtime, the browser bundles, Remotion and the oracle already load, beside the 14 metric records it binds. No runtime file under `src/` imports from `scripts/`, and this keeps it that way. The showcase watch list and the formatter ignore glob already cover it. Only tooling, one test and docs change |
| Keep `scripts/fonts/manifest.json` | Rejected. `CuratedFontInstances` would import from `scripts/` and pull a tooling file into every browser and render bundle. The showcase watch path changes too |
| Keep both, one derived or symlinked | Rejected. The roadmap asks for one file, and a link still leaves two paths to read |

Inputs (`sources.json`, `requirements.lock`) stay in `scripts/fonts`, and outputs live in `public/fonts` and `src/textMetrics/data`. The manifest is an output, so it belongs with the outputs.

**Writer changes.**

- `scripts/fonts/generateMetrics/manifest_io.py`: `generate` writes the manifest only to `src/textMetrics/data/manifest.json`. Update the module docstring from "manifests" to "manifest".
- `scripts/fonts/generateFontAssets.ts`: read the staging manifest from `src/textMetrics/data/manifest.json`, and apply or verify `manifest.files` plus that one path. Name the path once in a module constant, used by both the read and the file list.
- The manifest content does not change. `files` never listed a manifest, and `sourcesSha256` is unchanged, so the runtime manifest stays byte-identical and every digest in it stays valid. No curated rendering, theme hash or Classic output can change.

**Reader and consumer changes.** Every consumer at the start revision:

| Consumer | Today | After |
| --- | --- | --- |
| `CuratedFontInstances.ts` (runtime) | `src/textMetrics/data/manifest.json` | Unchanged |
| `showcaseVitePluginHelpers.ts` (watch list) | `src/textMetrics/data/manifest.json` | Unchanged |
| `scripts/fonts/fixtures/FontOracle.ts` (through `CuratedFontInstances`) | Runtime copy | Unchanged |
| New digest test (section 1) | Runtime copy | Unchanged |
| `src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts` | `../../../scripts/fonts/manifest.json` | `../data/manifest.json` |
| `generateFontAssets.ts` | Reads the `scripts` copy, applies or verifies both | Reads, applies and verifies the runtime copy only |
| `manifest_io.py` | Writes both | Writes the runtime copy only |
| `tests/font-generation/generateFontAssets.integration.test.ts` | Mirror test | Rewritten (below) |
| `.oxfmtignore` (repository root) | Ignores `scripts/fonts/manifest.json` | That line removed. The `src/textMetrics/data/**/*.json` glob covers the remaining copy |
| `docs/font-system/font-assets.md` | Names `scripts/fonts/manifest.json`, "both generated manifests", "the manifests" | Names `src/textMetrics/data/manifest.json` and a single manifest |
| `public/fonts/README.md` | "hashed in `scripts/fonts/manifest.json`" | "Every curated asset is hashed in `src/textMetrics/data/manifest.json`". The classic `figtree-latin.woff2` was never in the manifest, so the sentence also stops claiming every bundled asset is |
| `docs/font-system/spec.md`, `implementation-plan.md` | Old paths | Left to M2, which archives and deletes them |

`scripts/fonts/manifest.json` is deleted.

**Generation test rewrite.** Replace "fresh generation mirrors the runtime manifest and verification rejects mirror drift without repair" with `generation writes the manifest only at the runtime path and verification rejects manifest drift without repair`. After a fixture generation it asserts:

- `scripts/fonts/manifest.json` does not exist under the output root,
- `src/textMetrics/data/manifest.json` parses to the returned manifest,
- a changed runtime manifest makes verification reject with its path and "drift", without rewriting the file,
- a fresh generation restores the original bytes.

This keeps the drift coverage the mirror test gave and proves the single location. Write it first and watch it fail (red), then change the writer and reader (green). It runs only under `pnpm fonts:test`.

**Gate condition.** Consolidation starts only after a record shows all three gates passing at one revision, either the baseline or a rerun after in-pipeline fixes. This is the roadmap's rule, and section "Open decisions" proposes a narrower condition for signoff. If the condition is not met, M1 does not consolidate. The deferred consolidation is reported with C1 status, and the digest test, the doc correction and the failure record still land.

**Reruns after consolidation.** Rerun all three gates on the consolidated revision and add the final record, not only `fonts:verify`. The consolidation changes the generator and the generation test, and the acceptance criterion asks for a recorded result of each gate for the head that integrates.

### 5. Stale oracle file name

In "Regression checks" of `docs/font-system/font-assets.md`, replace "`pnpm fonts:oracle` runs `tests/font-oracle/fontOracle.integration.test.ts`" with the three files `runFontOracleCommand.ts` passes: `tests/font-oracle/fontOracleRepertoire.integration.test.ts`, `fontOraclePlacement.integration.test.ts` and `fontOracleVerticals.integration.test.ts`. They stay outside ordinary discovery, as `enumerateProducerTests.test.ts` asserts. This change is independent of the gates and lands first.

### 6. Docs that travel with the code

- `docs/font-system/font-assets.md`, "Regression checks": one paragraph on the digest test. Say what it checks, that it needs no Python or browser, and its limit (section 1). Point "Final font-system admission must explicitly run ..." at the new "Admission records" section.
- `docs/video-theme.md`, checks table: one row for `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`. What fails: a committed curated font, metric record, notice or `scripts/fonts/sources.json` whose bytes differ from a digest the font manifest records, and the failure names each file.
- The consolidation edits listed in section 4.

## Sequence

1. Correct the oracle file name (section 5).
2. Add the digest test with red/green (section 1), and its doc paragraph and checks-table row (section 6). This does not depend on the gates, and M3 depends on it.
3. Write the baseline admission record from the controller's gate run at `a0818ccbd` (section 2).
4. If a gate failed: diagnose and apply the section 3 policy. Each in-pipeline fix gets its own rerun and record.
5. If the gate condition holds: consolidate (section 4), with the generation test rewritten first.
6. Rerun all three gates on the consolidated revision and add the final record.
7. Run the full producer suite, type checks and strict lint once, after all changes.

## Files

In scope, under `apps/ava-video-producer`:

- New: `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`.
- Changed: `docs/font-system/font-assets.md`, `docs/video-theme.md`, `public/fonts/README.md`, `scripts/fonts/generateMetrics/manifest_io.py`, `scripts/fonts/generateFontAssets.ts`, `tests/font-generation/generateFontAssets.integration.test.ts`, `src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts`.
- Deleted: `scripts/fonts/manifest.json`.
- Possibly changed, only to fix a gate failure inside the boundary of section 3: files under `scripts/fonts/`, `tests/font-oracle/`, `tests/font-generation/`.

Outside the app, with reasons:

- `.oxfmtignore` (repository root): drop the ignore line for the deleted `scripts/fonts/manifest.json`, since the file no longer exists.
- `docs/superpowers/specs/2026-12-08-font-system-m1-font-gates-design.md` (this spec) and the M1 plan and walkthrough, per the run's planning document rule.

## Acceptance criteria

| Roadmap criterion | How M1 meets it |
| --- | --- |
| Changing one byte of a committed curated font makes the normal suite fail and name the file | The fixture test in section 1 proves it on a copy of the committed font. Verification also flips a byte of a committed font in the worktree, runs the focused test, sees it fail naming the file, then restores the file and confirms a clean `git status` |
| Each gate has a recorded result on the reference host for the integrated head, or a recorded, specific failure | The final admission record (section 2), valid for the integrated head under the rerun rule, or a failure entry under section 3 |
| One font manifest file remains, and `fonts:verify` passes after that change | Section 4 removes `scripts/fonts/manifest.json`, and the final record shows `fonts:verify` passing on the consolidated revision |
| Stale oracle file name corrected | Section 5 |
| No tolerance raised | Section 3, rule 4. Review checks that the diff touches no tolerance, threshold, pin or skip |

## Verification

| Check | Command (from `apps/ava-video-producer`) |
| --- | --- |
| Focused digest test | `node --import tsx --test src/textMetrics/__tests__/fontManifestDigests.integration.test.ts` |
| Focused manifest reader test | `node --import tsx --test src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts` |
| Discovery includes the digest test and still excludes the oracle | `node --import tsx --test scripts/testing/enumerateProducerTests/enumerateProducerTests.test.ts` |
| Generator regression, consolidated location | `pnpm fonts:test` |
| Byte-for-byte regeneration | `pnpm fonts:verify` |
| Browser oracle | `pnpm fonts:oracle` |
| Full producer suite | `pnpm test` |
| Types | `pnpm typecheck` |
| Strict lint | `pnpm lint` from the repository root (Oxlint with unused disable directives as errors), and `pnpm format:oxfmt --check` on the touched files |
| No other manifest reader remains | A repository search for `scripts/fonts/manifest` finds only M2-owned historical docs |

The roadmap's Classic parity proof is not required. M1 changes no drawing, layout, schema or font loading code, and the runtime manifest stays byte-identical.

## Risks

| Risk | Mitigation |
| --- | --- |
| The oracle fails because the measurement core changed after the records were generated | Section 3, rule 3: record it, escalate with a proposed owner, never loosen. C1 keeps other milestones moving |
| `fonts:verify` drifts because the refactored generator no longer reproduces the committed bytes | Section 3, rule 2: repair the generator. Committed outputs are the reference |
| The digest test is flaky under the parallel suite | Read-only, paths from `import.meta.url`, its own temporary directory |
| A developer's checkout converts line endings in a notice | The test fails and names the notice. That is the intended signal |
| Another milestone integrates code before M1 and the record goes stale | The rerun rule in section 2 |

## Decisions

Made in this spec, with reasons:

| ID | Decision | Reason |
| --- | --- | --- |
| S1 | The digest test lives at `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts` | Beside the manifest and records it checks, discovered by the existing runner, matches the folder's integration tests |
| S2 | The test checks every digest the manifest records (files, instances, fallback bindings, `sourcesSha256`), not only `files` | Runtime loading and staging trust the instance and binding digests. `sourcesSha256` catches an input edit that was not regenerated |
| S3 | The remaining manifest is `src/textMetrics/data/manifest.json`, and `scripts/fonts/manifest.json` is deleted | The runtime already loads it, and `src` never imports from `scripts` |
| S4 | Admission records go in a new final section of `docs/font-system/font-assets.md`, newest first, in the format of section 2 | Kickoff default, made concrete so later milestones can append |
| S5 | All three gates rerun after consolidation, not only `fonts:verify` | The generator and its test change, and acceptance asks for each gate's result on the integrated head |
| S6 | Committed font bytes are the reference. M1 never regenerates them | Regeneration changes what curated themes draw, which is beyond M1 |
| S7 | Runtime measurement code is outside the font pipeline boundary | A fix there changes every theme's output and needs its own parity proof |

Open for coordinator signoff:

| ID | Question | Options | Recommendation |
| --- | --- | --- | --- |
| Q1 | What must pass before consolidation starts? | (a) All three gates green, the roadmap's text. (b) `fonts:verify` and `fonts:test` green. An oracle failure is recorded under C1 but does not block consolidation | **(b).** Consolidation leaves every byte the oracle reads unchanged: the runtime manifest stays where `CuratedFontInstances` and the oracle load it. `fonts:verify` and `fonts:test` are the gates that exercise the code consolidation changes. With (a), an oracle failure leaves consolidation as deferred work, even though the oracle cannot judge it. The spec is written for (a) until signoff, so the plan changes only the gate condition in section 4 |
| Q2 | Do S6 and S7 match the coordinator's reading of "within the font pipeline"? | (a) As written: generator and harnesses only, committed outputs and measurement core excluded. (b) Also allow regenerating committed records, or fixing the measurement core, when a gate exposes it | **(a).** (b) changes what curated themes draw. That needs the conversion gate and parity decisions owned by later milestones, and it grows M1 without bound |
