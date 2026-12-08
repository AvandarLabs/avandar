# Font System M1: Font Gates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task, with `super-wrapper` choosing the execution mode. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Check every committed curated font byte against the font manifest in the ordinary producer suite, record the three font gates on the reference host, keep one font manifest file, and correct the stale oracle file name.

**Architecture:** A new Node-only integration test hashes every file the manifest records a digest for and names each file that differs. The baseline gate run (all three PASS at `a0818ccbd`) goes into a new "Admission records" section of the asset doc. Because the baseline is green, the generator then writes the manifest only to `src/textMetrics/data/manifest.json` (the copy the runtime already loads), `scripts/fonts/manifest.json` is deleted, and the three gates are rerun and recorded on the consolidated revision.

**Tech Stack:** Node `node:test` with `tsx`, TypeScript, `node:crypto`, the Python font generator (`scripts/fonts/generateMetrics`), pnpm producer commands, oxfmt and oxlint.

**Spec:** [`docs/superpowers/specs/2026-12-08-font-system-m1-font-gates-design.md`](../specs/2026-12-08-font-system-m1-font-gates-design.md) (commit `c09c05c3b`).

---

## Ground rules

- **Paths and working directory.** Paths are relative to `apps/ava-video-producer` unless they start with `docs/superpowers` or say "(repository root)". Run every command from `apps/ava-video-producer` unless the step says "from the repository root".
- **Coordinator signoff applied.** Gate condition: the roadmap's all-three-gates-green rule (spec Q1 option a). Font pipeline boundary: generator, gate harnesses and font docs only (spec Q2 option a). The controller already ran all three gates at `a0818ccbd` on macOS arm64 and all passed, so the gate condition holds and spec Sequence step 4 (diagnose a failed gate) does not apply to the baseline.
- **Provisioning is done.** CPython 3.13.13 with the pinned lock is at `scripts/fonts/.venv` (ignored) and at `/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning/venv`. The pinned inputs are at `/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning/inputs`. There is no `scripts/fonts/.inputs` in this worktree, so `fonts:verify` always gets `--source-dir` and `--python` explicitly. The browser is provisioned and its digest matches the pin. The Remotion licence file is present. Never open, print or copy `.env.local` or `.env.video-producer.local`.
- **One run at a time.** Never run two tests, gates or builds at once in this worktree. If a spawned script needs more than 10 seconds to start, time `node --import tsx -e "1"` and clear `/tmp/tsx-501` when it is slow.
- **Never loosen a gate.** No tolerance, threshold, skip, pinned digest or pinned version changes. Committed outputs under `public/fonts/<family>/` and `src/textMetrics/data/` are never regenerated or edited.
- **Commits.** Conventional Commit subjects with the `ava-video-producer` scope. Each commit ends with a `Co-Authored-By` trailer naming the model that wrote the commit. The commands below show `Claude Opus 5.5`. Replace the model name when another model commits. Never push.
- **No em dashes** in code comments, docs or commit messages.

## Files

| File | Change | Task |
| --- | --- | --- |
| `docs/font-system/font-assets.md` | Oracle file names, digest test paragraph, admission records, single manifest naming | 1, 3, 4, 7, 8 |
| `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts` | New digest test | 2 |
| `docs/video-theme.md` | One checks-table row for the digest test | 3 |
| `tests/font-generation/generateFontAssets.integration.test.ts` | Mirror test replaced by the single-location test | 5 |
| `scripts/fonts/generateMetrics/manifest_io.py` | Writes the manifest only at the runtime path | 5 |
| `scripts/fonts/generateFontAssets.ts` | Reads, applies and verifies the runtime path only | 5 |
| `src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts` | Imports the runtime manifest | 6 |
| `scripts/fonts/manifest.json` | Deleted | 6 |
| `.oxfmtignore` (repository root) | Drops the line for the deleted file. Outside the app because the formatter ignore list lives at the root | 6 |
| `public/fonts/README.md` | Names the runtime manifest | 7 |

## Notes for the reviewer

- **Third digest test.** The spec's test table lists two tests. Task 2 adds a third, "a listed notice missing from disk is reported as missing at its manifest path", because spec section 1 requires a missing file to be reported for its path, never as a bare `ENOENT`, and that behaviour needs its own red/green proof.
- **Issue condition.** `_findDigestIssues` reports a path when its observed digest differs from any digest the manifest records for it, and reports a missing file the same way. A path with two different recorded digests always differs from at least one, so the spec's "records more than one digest" case needs no separate branch.
- **Record validity and `docs/`.** The admission record's rerun rule accepts a later revision whose diff lists only Markdown files under a `docs/` directory, either the repository root's (`docs/superpowers`, `docs/code-walkthroughs`) or the producer's. That keeps the records valid across the spec, plan, record and walkthrough commits, as spec section 2 intends.
- **Old-path search.** The spec's verification expects a search for `scripts/fonts/manifest` to find only historical docs. Until the code review below, it also found one line by design: the rewritten generation test asserted that path is not written. The test now scans the output root for every written `manifest.json` instead, so the search finds only `docs/superpowers`. `docs/font-system/spec.md` and `implementation-plan.md` (M2's) do not contain the string at this revision.
- **Sequence.** Tasks follow the spec's Sequence. Task 9 (full suite, type checks, strict lint) runs after the final gate record, as the spec orders. If Task 9 forces any non-Markdown change, Task 8 runs again and adds a new record.
- **Code review changes.** After Task 7, the `avandar-code-review` pass changed the two tests. The digest test groups its recorded digests with `makeBucketMap`, hashes through `scripts/lib/getSha256FromFile.ts`, compares with `propNotEq`, and takes its manifest as `Readonly<DigestManifest>`. The generation test asserts that `src/textMetrics/data/manifest.json` is the only `manifest.json` written under the output root. The Task 2 and Task 5 listings, and the expected `git grep` output in Task 6 Step 4 and Task 7 Step 4, show the code before that review. Test names and behaviour are unchanged.

### Task 1: Name the three font oracle test files in the asset doc

help-me-pick: implement L1 (hours=0.2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec Sequence step 1, spec section 5.

**Files:**
- Modify: `docs/font-system/font-assets.md:212-214`

- [ ] **Step 1: Confirm the stale name and the real file names**

Run:

```sh
ls tests/font-oracle/
grep -n "fontOracle" scripts/fonts/runFontOracleCommand/runFontOracleCommand.ts
grep -n "fontOracle.integration.test.ts" docs/font-system/font-assets.md
```

Expected: `fontOraclePlacement.integration.test.ts`, `fontOracleRepertoire.integration.test.ts` and `fontOracleVerticals.integration.test.ts` exist and `runFontOracleCommand.ts` names those three. The last command prints line 213, the stale name.

- [ ] **Step 2: Replace the stale name**

In `docs/font-system/font-assets.md`, replace:

```markdown
The independent browser gate is explicit too: `pnpm fonts:oracle` runs
`tests/font-oracle/fontOracle.integration.test.ts`, outside ordinary producer
Node test discovery. Ordinary tests require neither a browser download nor a
```

with:

```markdown
The independent browser gate is explicit too: `pnpm fonts:oracle` runs
`tests/font-oracle/fontOracleRepertoire.integration.test.ts`,
`tests/font-oracle/fontOraclePlacement.integration.test.ts` and
`tests/font-oracle/fontOracleVerticals.integration.test.ts`, outside ordinary
producer Node test discovery. Ordinary tests require neither a browser download nor a
```

The next line (`macOS host. Final font-system admission ...`) stays unchanged here. Task 4 edits it.

- [ ] **Step 3: Verify**

Run:

```sh
grep -n "fontOracle.integration.test.ts" docs/font-system/font-assets.md
grep -n "fontOracleRepertoire\|fontOraclePlacement\|fontOracleVerticals" docs/font-system/font-assets.md
```

Expected: the first command prints nothing. The second prints the three new lines.

- [ ] **Step 4: Commit**

```sh
git add docs/font-system/font-assets.md
git commit -m "docs(ava-video-producer): name the three font oracle test files" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 2: Check committed font bytes against the font manifest digests

help-me-pick: implement L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec Sequence step 2, spec section 1.

**Files:**
- Create: `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`

The test reads `src/textMetrics/data/manifest.json` (the file `CuratedFontInstances.ts` imports), resolves the producer root from `import.meta.url`, hashes with `node:crypto`, and imports nothing from `scripts/`. It writes only inside its own `mkdtemp` directory, removed in `finally`. At this revision both manifest copies are byte-identical (SHA-256 `5ecc7f521c9094b478f9dd570a5f14b3043bfa2261630b17dc3aa05d64ef1f93`), so the test is correct before and after Task 6.

- [ ] **Step 1: Write the failing tests against a stub**

Create `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts` with exactly this content. `_findDigestIssues` is a stub that finds nothing, so both fixture tests must fail on their assertions.

```ts
/**
 * Committed curated font bytes checked against every digest the font manifest
 * records, so a changed font, metric record, notice or pinned source list
 * fails the ordinary producer suite and names the file. Needs no Python,
 * browser or font inputs.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { prop, propEq } from "@avandar/utils";
import fontManifest from "../data/manifest.json";

/** A manifest row that binds an asset and a metric record to their digests. */
type DigestBinding = {
  assetPath: string;
  metricsPath: string;
  assetSha256: string;
  metricsSha256: string;
};

/** The parts of the font manifest that record a digest for a file. */
type DigestManifest = {
  sourcesSha256: string;
  instances: readonly DigestBinding[];
  fallbackBindings: readonly DigestBinding[];
  files: Readonly<Record<string, string>>;
};

/** One digest the manifest records for a producer-relative path, and where. */
type RecordedDigest = {
  path: string;
  sha256: string;
  recordedAt: string;
};

/** A path whose bytes are missing or differ from a digest recorded for it. */
type DigestIssue = {
  path: string;
  observedSha256: string | undefined;
  recorded: readonly RecordedDigest[];
};

const PRODUCER_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const SOURCES_PATH = "scripts/fonts/sources.json";
const CHANGED_FONT_PATH = "public/fonts/inter/400.woff2";
const MISSING_NOTICE_PATH = "public/fonts/inter/OFL.txt";

function _buildBindingDigests(options: {
  bindings: readonly DigestBinding[];
  field: "instances" | "fallbackBindings";
}): RecordedDigest[] {
  return options.bindings.flatMap((binding, index) => {
    return [
      {
        path: binding.assetPath,
        sha256: binding.assetSha256,
        recordedAt: `${options.field}[${index}].assetSha256`,
      },
      {
        path: binding.metricsPath,
        sha256: binding.metricsSha256,
        recordedAt: `${options.field}[${index}].metricsSha256`,
      },
    ];
  });
}

function _buildRecordedDigests(manifest: DigestManifest): RecordedDigest[] {
  return [
    ...Object.entries(manifest.files).map(([filePath, sha256]) => {
      return { path: filePath, sha256, recordedAt: `files["${filePath}"]` };
    }),
    ..._buildBindingDigests({
      bindings: manifest.instances,
      field: "instances",
    }),
    ..._buildBindingDigests({
      bindings: manifest.fallbackBindings,
      field: "fallbackBindings",
    }),
    {
      path: SOURCES_PATH,
      sha256: manifest.sourcesSha256,
      recordedAt: "sourcesSha256",
    },
  ];
}

function _buildRecordedPaths(manifest: DigestManifest): string[] {
  return Array.from(new Set(_buildRecordedDigests(manifest).map(prop("path"))));
}

async function _copyRecordedFiles(options: {
  root: string;
  manifest: DigestManifest;
}): Promise<void> {
  await Promise.all(
    _buildRecordedPaths(options.manifest).map(async (filePath) => {
      const destination = path.join(options.root, filePath);
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.copyFile(path.join(PRODUCER_ROOT, filePath), destination);
    }),
  );
}

async function _findDigestIssues(_options: {
  root: string;
  manifest: DigestManifest;
}): Promise<DigestIssue[]> {
  return [];
}

function _buildDigestIssueLine(issue: DigestIssue): string {
  const recorded = issue.recorded
    .map((entry) => {
      return `${entry.recordedAt} ${entry.sha256}`;
    })
    .join(", ");
  return `${issue.path}: observed ${issue.observedSha256 ?? "no file"}, recorded ${recorded}`;
}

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

test("a listed notice missing from disk is reported as missing at its manifest path", async () => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), "font-manifest-digests-"),
  );
  try {
    await _copyRecordedFiles({ root, manifest: fontManifest });
    await fs.rm(path.join(root, MISSING_NOTICE_PATH));
    const issues = await _findDigestIssues({ root, manifest: fontManifest });
    assert.deepEqual(issues.map(_buildDigestIssueLine), [
      `${MISSING_NOTICE_PATH}: observed no file, recorded files["${MISSING_NOTICE_PATH}"] ${fontManifest.files[MISSING_NOTICE_PATH]}`,
    ]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
```

- [ ] **Step 2: Run the tests and watch them fail**

Run: `node --import tsx --test src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`

Expected: `ℹ tests 2`, `ℹ fail 2`. The first failure reads `Expected values to be strictly deep-equal` with `actual: []` and `expected: [ 'public/fonts/inter/400.woff2' ]`. The second shows `actual: []` against the one missing-file line. Any other error (a `ReferenceError`, an `ENOENT` from the copy) means the file was not copied exactly: fix that before going on.

- [ ] **Step 3: Replace the stub with the real digest check**

In the same file, replace:

```ts
async function _findDigestIssues(_options: {
  root: string;
  manifest: DigestManifest;
}): Promise<DigestIssue[]> {
  return [];
}
```

with:

```ts
async function _readObservedSha256(
  filename: string,
): Promise<string | undefined> {
  const bytes = await fs.readFile(filename).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  });
  return bytes === undefined
    ? undefined
    : createHash("sha256").update(bytes).digest("hex");
}

async function _findDigestIssues(options: {
  root: string;
  manifest: DigestManifest;
}): Promise<DigestIssue[]> {
  const recordedDigests = _buildRecordedDigests(options.manifest);
  const checks = await Promise.all(
    _buildRecordedPaths(options.manifest).map(async (filePath) => {
      return {
        path: filePath,
        observedSha256: await _readObservedSha256(
          path.join(options.root, filePath),
        ),
        recorded: recordedDigests.filter(propEq("path", filePath)),
      };
    }),
  );
  return checks.filter((check) => {
    return check.recorded.some((recorded) => {
      return recorded.sha256 !== check.observedSha256;
    });
  });
}
```

- [ ] **Step 4: Run the tests and watch them pass**

Run: `node --import tsx --test src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`

Expected: `ℹ tests 2`, `ℹ pass 2`, `ℹ fail 0`.

- [ ] **Step 5: Add the committed-tree test**

Insert this test immediately above the line `test("one changed byte in a committed curated font is reported at that font's manifest path", async () => {`, followed by one blank line:

```ts
test("every file the font manifest lists matches each digest the manifest records for it", async () => {
  const issues = await _findDigestIssues({
    root: PRODUCER_ROOT,
    manifest: fontManifest,
  });
  assert.equal(issues.length, 0, issues.map(_buildDigestIssueLine).join("\n"));
});
```

The file now matches the "Final file" block at the end of this task.

- [ ] **Step 6: Run the focused test**

Run: `node --import tsx --test src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`

Expected: `ℹ tests 3`, `ℹ pass 3`, `ℹ fail 0`, `ℹ skipped 0`.

- [ ] **Step 7: Confirm discovery includes the test and still excludes the oracle**

Run:

```sh
node --import tsx --input-type=module -e 'const { enumerateProducerTests } = await import("./scripts/testing/enumerateProducerTests/enumerateProducerTests.ts"); const files = await enumerateProducerTests(process.cwd()); console.log(files.filter((file) => { return file.includes("fontManifestDigests") || file.startsWith("tests/font-oracle/"); }));'
node --import tsx --test scripts/testing/enumerateProducerTests/enumerateProducerTests.test.ts
```

Expected: the first command prints `[ 'src/textMetrics/__tests__/fontManifestDigests.integration.test.ts' ]` and nothing from `tests/font-oracle/`. The second ends `ℹ pass 2`, `ℹ fail 0`.

- [ ] **Step 8: Type, format and lint the new file**

Run:

```sh
../../node_modules/.bin/tsc -p tsconfig.json --noEmit --pretty false 2>&1 | grep "fontManifestDigests"
```

Expected: no output. Errors in other files can appear here because the showcase build has not run. Only lines naming this file matter, and Task 9 runs the full `pnpm typecheck`.

From the repository root:

```sh
pnpm format:oxfmt --check apps/ava-video-producer/src/textMetrics/__tests__/fontManifestDigests.integration.test.ts
./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error apps/ava-video-producer/src/textMetrics/__tests__/fontManifestDigests.integration.test.ts
```

Expected: oxfmt reports the file formatted and oxlint reports no warnings or errors. If oxfmt reports a difference, run `pnpm format:oxfmt apps/ava-video-producer/src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`, then rerun Step 6.

- [ ] **Step 9: Commit**

```sh
git add src/textMetrics/__tests__/fontManifestDigests.integration.test.ts
git commit -m "test(ava-video-producer): check committed font bytes against the font manifest digests" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 10: Prove the acceptance criterion on the committed font, then restore it**

This runs on the clean tree left by Step 9. It temporarily changes one byte of a committed file. Nothing else may run in the worktree during this step, and the file is restored before anything else happens.

Run:

```sh
git status --porcelain
node -e 'const fs = require("node:fs"); const file = "public/fonts/inter/400.woff2"; const bytes = fs.readFileSync(file); bytes[0] ^= 1; fs.writeFileSync(file, bytes);'
node --import tsx --test src/textMetrics/__tests__/fontManifestDigests.integration.test.ts
```

Expected: the first command prints nothing. The test run ends `ℹ pass 2`, `ℹ fail 1`. The failing test is `every file the font manifest lists matches each digest the manifest records for it`, and its `AssertionError` line starts `public/fonts/inter/400.woff2: observed ` followed by a digest other than `b5e19562d11ef375cfcb434b92cda5023c80651e4b7cc94a3f95bcc9a65f2244`, then `recorded files["public/fonts/inter/400.woff2"] b5e19562...` and `instances[4].assetSha256 b5e19562...`. No other path is named.

Restore and confirm:

```sh
git checkout -- public/fonts/inter/400.woff2
git status --porcelain
node --import tsx --test src/textMetrics/__tests__/fontManifestDigests.integration.test.ts
```

Expected: `git status --porcelain` prints nothing (the tree is clean again), and the test run ends `ℹ pass 3`, `ℹ fail 0`. Keep the failing output in the task report as the acceptance evidence.

**Final file** (`src/textMetrics/__tests__/fontManifestDigests.integration.test.ts` after Step 5):

```ts
/**
 * Committed curated font bytes checked against every digest the font manifest
 * records, so a changed font, metric record, notice or pinned source list
 * fails the ordinary producer suite and names the file. Needs no Python,
 * browser or font inputs.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { prop, propEq } from "@avandar/utils";
import fontManifest from "../data/manifest.json";

/** A manifest row that binds an asset and a metric record to their digests. */
type DigestBinding = {
  assetPath: string;
  metricsPath: string;
  assetSha256: string;
  metricsSha256: string;
};

/** The parts of the font manifest that record a digest for a file. */
type DigestManifest = {
  sourcesSha256: string;
  instances: readonly DigestBinding[];
  fallbackBindings: readonly DigestBinding[];
  files: Readonly<Record<string, string>>;
};

/** One digest the manifest records for a producer-relative path, and where. */
type RecordedDigest = {
  path: string;
  sha256: string;
  recordedAt: string;
};

/** A path whose bytes are missing or differ from a digest recorded for it. */
type DigestIssue = {
  path: string;
  observedSha256: string | undefined;
  recorded: readonly RecordedDigest[];
};

const PRODUCER_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const SOURCES_PATH = "scripts/fonts/sources.json";
const CHANGED_FONT_PATH = "public/fonts/inter/400.woff2";
const MISSING_NOTICE_PATH = "public/fonts/inter/OFL.txt";

function _buildBindingDigests(options: {
  bindings: readonly DigestBinding[];
  field: "instances" | "fallbackBindings";
}): RecordedDigest[] {
  return options.bindings.flatMap((binding, index) => {
    return [
      {
        path: binding.assetPath,
        sha256: binding.assetSha256,
        recordedAt: `${options.field}[${index}].assetSha256`,
      },
      {
        path: binding.metricsPath,
        sha256: binding.metricsSha256,
        recordedAt: `${options.field}[${index}].metricsSha256`,
      },
    ];
  });
}

function _buildRecordedDigests(manifest: DigestManifest): RecordedDigest[] {
  return [
    ...Object.entries(manifest.files).map(([filePath, sha256]) => {
      return { path: filePath, sha256, recordedAt: `files["${filePath}"]` };
    }),
    ..._buildBindingDigests({
      bindings: manifest.instances,
      field: "instances",
    }),
    ..._buildBindingDigests({
      bindings: manifest.fallbackBindings,
      field: "fallbackBindings",
    }),
    {
      path: SOURCES_PATH,
      sha256: manifest.sourcesSha256,
      recordedAt: "sourcesSha256",
    },
  ];
}

function _buildRecordedPaths(manifest: DigestManifest): string[] {
  return Array.from(new Set(_buildRecordedDigests(manifest).map(prop("path"))));
}

async function _copyRecordedFiles(options: {
  root: string;
  manifest: DigestManifest;
}): Promise<void> {
  await Promise.all(
    _buildRecordedPaths(options.manifest).map(async (filePath) => {
      const destination = path.join(options.root, filePath);
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.copyFile(path.join(PRODUCER_ROOT, filePath), destination);
    }),
  );
}

async function _readObservedSha256(
  filename: string,
): Promise<string | undefined> {
  const bytes = await fs.readFile(filename).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  });
  return bytes === undefined
    ? undefined
    : createHash("sha256").update(bytes).digest("hex");
}

async function _findDigestIssues(options: {
  root: string;
  manifest: DigestManifest;
}): Promise<DigestIssue[]> {
  const recordedDigests = _buildRecordedDigests(options.manifest);
  const checks = await Promise.all(
    _buildRecordedPaths(options.manifest).map(async (filePath) => {
      return {
        path: filePath,
        observedSha256: await _readObservedSha256(
          path.join(options.root, filePath),
        ),
        recorded: recordedDigests.filter(propEq("path", filePath)),
      };
    }),
  );
  return checks.filter((check) => {
    return check.recorded.some((recorded) => {
      return recorded.sha256 !== check.observedSha256;
    });
  });
}

function _buildDigestIssueLine(issue: DigestIssue): string {
  const recorded = issue.recorded
    .map((entry) => {
      return `${entry.recordedAt} ${entry.sha256}`;
    })
    .join(", ");
  return `${issue.path}: observed ${issue.observedSha256 ?? "no file"}, recorded ${recorded}`;
}

test("every file the font manifest lists matches each digest the manifest records for it", async () => {
  const issues = await _findDigestIssues({
    root: PRODUCER_ROOT,
    manifest: fontManifest,
  });
  assert.equal(issues.length, 0, issues.map(_buildDigestIssueLine).join("\n"));
});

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

test("a listed notice missing from disk is reported as missing at its manifest path", async () => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), "font-manifest-digests-"),
  );
  try {
    await _copyRecordedFiles({ root, manifest: fontManifest });
    await fs.rm(path.join(root, MISSING_NOTICE_PATH));
    const issues = await _findDigestIssues({ root, manifest: fontManifest });
    assert.deepEqual(issues.map(_buildDigestIssueLine), [
      `${MISSING_NOTICE_PATH}: observed no file, recorded files["${MISSING_NOTICE_PATH}"] ${fontManifest.files[MISSING_NOTICE_PATH]}`,
    ]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
```

### Task 3: Document the digest test

help-me-pick: implement L1 (hours=0.2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec Sequence step 2, spec section 6.

**Files:**
- Modify: `docs/font-system/font-assets.md` ("Regression checks", after the fixture paragraph ending at line 210)
- Modify: `docs/video-theme.md` (checks table, above the `pnpm fonts:verify` row at line 173)

- [ ] **Step 1: Add the digest test paragraph to the asset doc**

In `docs/font-system/font-assets.md`, replace:

```markdown
emitted control bounds rather than only the tighter curve extrema. CLI checks prove help bypasses missing
license/input dependencies and actual work retains the license guard.
```

with:

```markdown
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
```

- [ ] **Step 2: Add the checks-table row to the theme inventory**

The checks table pads every cell to fixed column widths (217 and 919 characters inside the pipes), so insert the row with this script rather than by hand. It pads the new cells to the widths of the `pnpm fonts:verify` row and inserts the row directly above it.

```sh
python3 - <<'PY'
from pathlib import Path

doc = Path("docs/video-theme.md")
lines = doc.read_text().split("\n")
anchor = next(
    index
    for index, line in enumerate(lines)
    if line.startswith("| `pnpm fonts:verify`, `pnpm fonts:test`, and `pnpm fonts:oracle`")
)
_, guard_cell, proof_cell, _ = lines[anchor].split("|")
guard = "`src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`"
proof = (
    "Every committed curated font, metric record, and notice, and "
    "`scripts/fonts/sources.json`, matches each digest the font manifest "
    "(`src/textMetrics/data/manifest.json`) records for it. A file that "
    "differs fails the test, which names each such file with its recorded "
    "and observed digests. It needs no Python, browser, or font inputs, and "
    "it cannot tell an honest regeneration from a coordinated edit of a file "
    "and its manifest entry: `pnpm fonts:verify` checks that"
)
row = "| {} | {} |".format(
    guard.ljust(len(guard_cell) - 2), proof.ljust(len(proof_cell) - 2)
)
doc.write_text("\n".join(lines[:anchor] + [row] + lines[anchor:]))
PY
```

- [ ] **Step 3: Verify both doc edits**

Run:

```sh
awk -F'|' 'NR>=163 && NR<=176 { print NR, length($2), length($3) }' docs/video-theme.md
grep -n "fontManifestDigests" docs/video-theme.md docs/font-system/font-assets.md
git diff --stat
```

Expected: every row from 163 to 176 prints `219 921` (row 165 prints `219 923` because of a multibyte ellipsis, as before). The new row is line 173, directly above the `pnpm fonts:verify` row. `grep` finds one line in each doc. `git diff --stat` lists only the two docs.

- [ ] **Step 4: Commit**

```sh
git add docs/font-system/font-assets.md docs/video-theme.md
git commit -m "docs(ava-video-producer): document the font manifest digest test" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 4: Record the baseline font gate results

help-me-pick: implement L2 (hours=0.5 cause=known material=familiar stakes=none verified=no)

High-risk: no

Spec Sequence step 3, spec section 2. The controller ran the gates at `a0818ccbd`. This task writes their record. It never reruns them.

**Files:**
- Modify: `docs/font-system/font-assets.md` (the admission sentence in "Regression checks", and a new final section)

- [ ] **Step 1: Collect the environment values**

Run each command and keep its output for the record:

```sh
sw_vers -productVersion
uname -m
node --version
pnpm --version
node -p "JSON.parse(require('node:fs').readFileSync('node_modules/remotion/package.json', 'utf8')).version"
shasum -a 256 "node_modules/.remotion/chrome-headless-shell/mac-arm64/chrome-headless-shell-mac-arm64/chrome-headless-shell"
"/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning/venv/bin/python" -c "import sys, fontTools, brotli; print(sys.version.split()[0], fontTools.__version__, brotli.__version__)"
"scripts/fonts/.venv/bin/python" -c "import sys, fontTools, brotli; print(sys.version.split()[0], fontTools.__version__, brotli.__version__)"
git show "a0818ccbd:apps/ava-video-producer/scripts/fonts/sources.json" | shasum -a 256
git show "a0818ccbd:apps/ava-video-producer/src/textMetrics/data/manifest.json" | shasum -a 256
grep -E "ℹ (tests|pass|fail|cancelled|skipped|todo) " "/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning/test.log" "/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning/oracle.log"
```

| Record field | Source | Expected |
| --- | --- | --- |
| Host | `sw_vers -productVersion`, `uname -m` | A macOS version, `arm64` |
| Node / pnpm | `node --version`, `pnpm --version` | The installed versions |
| Remotion | `node_modules/remotion/package.json` | `4.0.516` |
| Chrome Headless Shell | Version asserted by the passing oracle (`scripts/fonts/fixtures/FontOracle.ts`), digest from `shasum` | `149.0.7790.0`, `b469d05c698ccf9f4ae3dc43fb194fbdcf56f9da1fc46dcc19f2bf9fe2aa20b8` |
| Python environment | Both interpreters | `3.13.13 4.60.2 1.2.0` from each |
| Font inputs | `git show ... sources.json \| shasum` | `0beebb731ecf9f353f96226513064a31ec780e3ede0cac2788be82477931c2e6` (equals the manifest's `sourcesSha256`) |
| Font manifest | `git show ... manifest.json \| shasum` | `5ecc7f521c9094b478f9dd570a5f14b3043bfa2261630b17dc3aa05d64ef1f93` |
| Gate counts | The two raw logs | `fonts:test`: 9 tests, 9 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo. `fonts:oracle`: 67, 67, 0, 0, 0, 0 |

If the Chrome digest, a Python triple or a skipped count differs from the expected value, stop and escalate to the coordinator: the baseline pass would not be what it claims, and the gate condition is in doubt.

- [ ] **Step 2: Point the admission sentence at the records**

In `docs/font-system/font-assets.md`, replace:

```markdown
macOS host. Final font-system admission must explicitly run `pnpm fonts:oracle`,
`pnpm fonts:test` and `pnpm fonts:verify`; a passing ordinary suite does not
certify native browser geometry.
```

with:

```markdown
macOS host. Final font-system admission must explicitly run `pnpm fonts:oracle`,
`pnpm fonts:test` and `pnpm fonts:verify` and add a record under
[Admission records](#admission-records). A passing ordinary suite does not
certify native browser geometry.
```

- [ ] **Step 3: Add the Admission records section with the baseline record**

In `docs/font-system/font-assets.md`, replace the last line of the file:

```markdown
font-hinting, sRGB and device-scale settings and all numeric/raster tolerances.
```

with the block below. Fill each `<...>` from Step 1: macOS version, Node version, pnpm version and the Chrome digest. Every other value is already filled from the controller's run and Step 1's expected values. Keep the file's final newline.

```markdown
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

### 2026-12-08, revision a0818ccbd

| Item | Value |
| --- | --- |
| Revision tested | `a0818ccbd9da5f587a41a308056448fc9604f7ff`, clean working tree |
| Reason | M1 baseline before any change |
| Host | macOS <sw_vers -productVersion>, arm64 |
| Node / pnpm | <node --version> / <pnpm --version> |
| Remotion | 4.0.516 |
| Chrome Headless Shell | 149.0.7790.0, SHA-256 `<observed digest of the reference executable>` |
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
```

- [ ] **Step 4: Verify the record**

Run:

```sh
grep -n "^## Admission records\|^### 2026-12-08, revision a0818ccbd\|#admission-records" docs/font-system/font-assets.md
grep -n "/Users/" docs/font-system/font-assets.md
grep -nE "<(sw_vers|node --version|pnpm --version|observed|installed|digest|version|YYYY|short SHA|full SHA|Pass or Fail|CLI result|tests>|seconds)" docs/font-system/font-assets.md
git diff --stat
```

Expected: the first command prints the section heading, the record heading and the link. The second and third print nothing: no absolute personal path and no unfilled template value. `git diff --stat` lists only `docs/font-system/font-assets.md`.

- [ ] **Step 5: Confirm the gate condition**

The record shows all three gates passing at one revision, so consolidation may proceed (spec section 4, signoff option a). Spec Sequence step 4 does not apply. Write in the task report: "Gate condition met by the baseline record at a0818ccbd."

- [ ] **Step 6: Commit**

```sh
git add docs/font-system/font-assets.md
git commit -m "docs(ava-video-producer): record the M1 baseline font gate results" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 5: Write and verify the font manifest only at the runtime path

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec Sequence step 5, spec section 4 ("Writer changes" and "Generation test rewrite"). The generation test is rewritten first and must fail before the writer and reader change.

**Files:**
- Modify: `tests/font-generation/generateFontAssets.integration.test.ts:234-267`
- Modify: `scripts/fonts/generateMetrics/manifest_io.py:1,156`
- Modify: `scripts/fonts/generateFontAssets.ts:27-35,102-114`

- [ ] **Step 1: Replace the mirror test with the single-location test**

In `tests/font-generation/generateFontAssets.integration.test.ts`, replace the whole test that starts `test("fresh generation mirrors the runtime manifest and verification rejects mirror drift without repair", async () => {` (lines 234 to 267, ending at its closing `});`) with:

```ts
test("generation writes the manifest only at the runtime path and verification rejects manifest drift without repair", async () => {
  const fixture = await _createFixture();
  try {
    const outputRoot = path.join(fixture.root, "output");
    const manifest = await generateFontAssets({
      ...fixture,
      outputRoot,
      verify: false,
    });
    await assert.rejects(
      fs.access(path.join(outputRoot, "scripts/fonts/manifest.json")),
      { code: "ENOENT" },
    );
    const manifestPath = path.join(
      outputRoot,
      "src/textMetrics/data/manifest.json",
    );
    const generated = await fs.readFile(manifestPath);
    assert.deepEqual(JSON.parse(generated.toString()), manifest);
    await fs.writeFile(manifestPath, "changed runtime manifest");
    await assert.rejects(
      generateFontAssets({ ...fixture, outputRoot, verify: true }),
      /src\/textMetrics\/data\/manifest\.json.*drift/,
    );
    assert.equal(
      await fs.readFile(manifestPath, "utf8"),
      "changed runtime manifest",
    );
    await generateFontAssets({ ...fixture, outputRoot, verify: false });
    assert.deepEqual(await fs.readFile(manifestPath), generated);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});
```

It asserts the four spec bullets in order: no `scripts/fonts/manifest.json` under the output root, the runtime manifest parses to the returned manifest, a changed runtime manifest is rejected with its path and "drift" without being rewritten, and a fresh generation restores the original bytes.

- [ ] **Step 2: Run the new test and watch it fail**

Run:

```sh
node --import tsx scripts/requireLicense.ts && node --import tsx --test --test-concurrency=1 --test-name-pattern "generation writes the manifest only at the runtime path" tests/font-generation/generateFontAssets.integration.test.ts
```

Expected: the named test fails with `AssertionError [ERR_ASSERTION]: Missing expected rejection.` from the `fs.access` assertion, because the generator still writes `scripts/fonts/manifest.json`. The name pattern is for this diagnosis only.

- [ ] **Step 3: Write the manifest only at the runtime path**

In `scripts/fonts/generateMetrics/manifest_io.py`, replace line 1:

```python
"""Validate pinned inputs, bind fallbacks and write notices and manifests."""
```

with:

```python
"""Validate pinned inputs, bind fallbacks and write notices and the manifest."""
```

and replace the end of `generate`:

```python
    manifest_bytes = canonical(manifest)
    write(args.output_root, "scripts/fonts/manifest.json", manifest_bytes)
    write(args.output_root, "src/textMetrics/data/manifest.json", manifest_bytes)
```

with:

```python
    manifest_bytes = canonical(manifest)
    write(args.output_root, "src/textMetrics/data/manifest.json", manifest_bytes)
```

- [ ] **Step 4: Read, apply and verify only the runtime path**

In `scripts/fonts/generateFontAssets.ts`, replace:

```ts
  verify: boolean;
};

function _buildStagingOutput(
```

with:

```ts
  verify: boolean;
};

/** The one font manifest: generation writes it and the runtime imports it. */
const FONT_MANIFEST_PATH = "src/textMetrics/data/manifest.json";

function _buildStagingOutput(
```

and replace:

```ts
    const manifest = JSON.parse(
      await fs.readFile(
        path.join(stagingRoot, "scripts/fonts/manifest.json"),
        "utf8",
      ),
    ) as FontAssetManifest;
    const files = Array.from(
      new Set([
        ...Object.keys(manifest.files),
        "scripts/fonts/manifest.json",
        "src/textMetrics/data/manifest.json",
      ]),
    );
```

with:

```ts
    const manifest = JSON.parse(
      await fs.readFile(path.join(stagingRoot, FONT_MANIFEST_PATH), "utf8"),
    ) as FontAssetManifest;
    const files = Array.from(
      new Set([...Object.keys(manifest.files), FONT_MANIFEST_PATH]),
    );
```

The manifest content does not change: `files` never listed a manifest, so the runtime manifest stays byte-identical.

- [ ] **Step 5: Run the new test and watch it pass**

Run:

```sh
node --import tsx scripts/requireLicense.ts && node --import tsx --test --test-concurrency=1 --test-name-pattern "generation writes the manifest only at the runtime path" tests/font-generation/generateFontAssets.integration.test.ts
```

Expected: the named test passes, `ℹ fail 0`.

- [ ] **Step 6: Run the whole generation gate**

Run: `pnpm fonts:test`

Expected: `ℹ tests 9`, `ℹ pass 9`, `ℹ fail 0`, `ℹ skipped 0`, and `✅ Producer command completed.`

- [ ] **Step 7: Verify the committed bytes still regenerate exactly**

Run:

```sh
pnpm fonts:verify --source-dir "/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning/inputs" --python "/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning/venv/bin/python"
git status --porcelain
```

Expected: `Verified 14 pinned font instances.`, and `git status --porcelain` lists only the three files this task changed. Verification never writes committed files.

- [ ] **Step 8: Format and lint the TypeScript changes**

From the repository root:

```sh
pnpm format:oxfmt --check apps/ava-video-producer/scripts/fonts/generateFontAssets.ts apps/ava-video-producer/tests/font-generation/generateFontAssets.integration.test.ts
./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error apps/ava-video-producer/scripts/fonts/generateFontAssets.ts apps/ava-video-producer/tests/font-generation/generateFontAssets.integration.test.ts
```

Expected: both files formatted, no lint warnings or errors.

- [ ] **Step 9: Commit**

```sh
git add tests/font-generation/generateFontAssets.integration.test.ts scripts/fonts/generateMetrics/manifest_io.py scripts/fonts/generateFontAssets.ts
git commit -m "refactor(ava-video-producer): write the font manifest only beside the metric records" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 6: Move the last reader and delete the scripts copy

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec Sequence step 5, spec section 4 ("Reader and consumer changes").

**Files:**
- Modify: `src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts:4-7`
- Delete: `scripts/fonts/manifest.json`
- Modify: `.oxfmtignore:57` (repository root)

- [ ] **Step 1: Import the runtime manifest**

In `src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts`, replace:

```ts
import manifest from "../../../scripts/fonts/manifest.json";
import controlSymbols from "../data/controlSymbols/400.json";
import metric from "../data/figtreeStudio/400.json";
import symbols from "../data/symbols/400.json";
```

with:

```ts
import controlSymbols from "../data/controlSymbols/400.json";
import metric from "../data/figtreeStudio/400.json";
import manifest from "../data/manifest.json";
import symbols from "../data/symbols/400.json";
```

This is the order oxfmt's import sorting produces.

- [ ] **Step 2: Run the reader test**

Run: `node --import tsx --test src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts`

Expected: `ℹ fail 0`, `ℹ skipped 0`.

- [ ] **Step 3: Delete the scripts copy and its formatter ignore line**

Run: `git rm scripts/fonts/manifest.json`

In `.oxfmtignore` (repository root), replace:

```text
apps/ava-video-producer/src/textMetrics/data/**/*.json
apps/ava-video-producer/scripts/fonts/manifest.json
apps/ava-video-producer/scripts/fonts/sources.json
```

with:

```text
apps/ava-video-producer/src/textMetrics/data/**/*.json
apps/ava-video-producer/scripts/fonts/sources.json
```

The `src/textMetrics/data/**/*.json` glob still covers the remaining manifest.

- [ ] **Step 4: Verify no code reads the deleted file**

Run:

```sh
git grep -n "scripts/fonts/manifest" -- src scripts tests showcase avandar-adapter ../../.oxfmtignore
node --import tsx --test src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts
node --import tsx --test src/textMetrics/__tests__/fontManifestDigests.integration.test.ts
pnpm fonts:verify --source-dir "/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning/inputs" --python "/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning/venv/bin/python"
```

Expected: `git grep` prints exactly one line, the `fs.access(path.join(outputRoot, "scripts/fonts/manifest.json"))` assertion in `tests/font-generation/generateFontAssets.integration.test.ts`, which checks that the file is not written. Both focused tests end `ℹ fail 0`. `fonts:verify` prints `Verified 14 pinned font instances.`

- [ ] **Step 5: Commit**

```sh
git add src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts ../../.oxfmtignore
git commit -m "refactor(ava-video-producer): delete the scripts copy of the font manifest" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

`git rm` in Step 3 already staged the deletion.

### Task 7: Name the single font manifest in the docs

help-me-pick: implement L1 (hours=0.2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec Sequence step 5, spec section 4 (docs rows of the consumer table).

**Files:**
- Modify: `docs/font-system/font-assets.md:11-15,165-168`
- Modify: `public/fonts/README.md:3`

- [ ] **Step 1: Name the manifest in "Pinned inputs"**

In `docs/font-system/font-assets.md`, replace:

```markdown
explicit code points for each family. `scripts/fonts/manifest.json` separately
binds each emitted WOFF2 and canonical metric JSON digest. Neither file hashes
itself. No generation, verification or rendering command downloads inputs.
```

with:

```markdown
explicit code points for each family. The font manifest,
`src/textMetrics/data/manifest.json`, separately binds each emitted WOFF2 and
canonical metric JSON digest. It is the only manifest: generation writes it
beside the metric records it binds, verification compares it, and the runtime
loads it. Neither file hashes itself. No generation, verification or rendering
command downloads inputs.
```

- [ ] **Step 2: Drop the plural manifests**

In the same file, replace:

```markdown
instances, both generated manifests, and the fallback metric digest bindings.
The emitted WOFF2, upstream source pins, and bundled license bytes stay unchanged;
current metric digests live in the manifests rather than a second manual list.
```

with:

```markdown
instances, the font manifest, and the fallback metric digest bindings.
The emitted WOFF2, upstream source pins, and bundled license bytes stay unchanged;
current metric digests live in the manifest rather than a second manual list.
```

- [ ] **Step 3: Name the runtime manifest in the fonts README**

In `public/fonts/README.md`, replace:

```markdown
Every bundled asset is registered in `src/videoTheme/videoFontRegistry/videoFontRegistry.json` and hashed in `scripts/fonts/manifest.json`.
```

with:

```markdown
Every bundled asset is registered in `src/videoTheme/videoFontRegistry/videoFontRegistry.json`. Every curated asset is hashed in `src/textMetrics/data/manifest.json`.
```

The classic `figtree-latin.woff2` was never in the manifest, so the sentence no longer claims every bundled asset is hashed.

- [ ] **Step 4: Verify no stale manifest naming remains**

From the repository root:

```sh
git grep -n "scripts/fonts/manifest" -- . ':!docs/superpowers'
git grep -n "both generated manifests\|in the manifests" -- apps/ava-video-producer/docs/font-system/font-assets.md
```

Expected: the first prints exactly one line, the generation test's assertion that `scripts/fonts/manifest.json` is not written. The second prints nothing. Otherwise only the M1 spec and this plan under `docs/superpowers` mention the old path, as history.

- [ ] **Step 5: Commit**

```sh
git add docs/font-system/font-assets.md public/fonts/README.md
git commit -m "docs(ava-video-producer): name the single font manifest path" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 8: Rerun all three gates on the consolidated revision and record them

help-me-pick: implement L2 (hours=0.5 cause=known material=familiar stakes=none verified=no)

High-risk: no

Spec Sequence step 6, spec sections 2 and 4 ("Reruns after consolidation"). All three gates run whole, serially, in order, even if one fails.

**Files:**
- Modify: `docs/font-system/font-assets.md` (a new record above the baseline record)

- [ ] **Step 1: Pin the revision under test**

Run:

```sh
git status --porcelain
git rev-parse HEAD
git rev-parse --short HEAD
```

Expected: `git status --porcelain` prints nothing. Keep both SHAs: the record names this revision. Make sure no other test, build or gate runs in this worktree until Step 4 finishes.

- [ ] **Step 2: Run `fonts:verify`**

```sh
RUN_DIR="/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning"; { time pnpm fonts:verify --source-dir "$RUN_DIR/inputs" --python "$RUN_DIR/venv/bin/python" ; } > "$RUN_DIR/final-verify.log" 2>&1; echo "exit=$?"; tail -n 4 "$RUN_DIR/final-verify.log"
```

Expected: `exit=0`, `Verified 14 pinned font instances.`, and a `time` line whose `total` is the duration.

- [ ] **Step 3: Run `fonts:test`**

```sh
RUN_DIR="/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning"; { time pnpm fonts:test ; } > "$RUN_DIR/final-test.log" 2>&1; echo "exit=$?"; grep -E "ℹ (tests|pass|fail|cancelled|skipped|todo) " "$RUN_DIR/final-test.log"; tail -n 1 "$RUN_DIR/final-test.log"
```

Expected: `exit=0`, `ℹ tests 9`, `ℹ pass 9`, `ℹ fail 0`, `ℹ cancelled 0`, `ℹ skipped 0`, `ℹ todo 0`, then the `time` line.

- [ ] **Step 4: Run `fonts:oracle`**

The baseline took 7 min 11 s. Give the Bash call a 600000 ms timeout, or run it in the background and wait for completion.

```sh
RUN_DIR="/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning"; { time pnpm fonts:oracle ; } > "$RUN_DIR/final-oracle.log" 2>&1; echo "exit=$?"; grep -E "ℹ (tests|pass|fail|cancelled|skipped|todo) " "$RUN_DIR/final-oracle.log"; tail -n 1 "$RUN_DIR/final-oracle.log"
```

Expected: `exit=0`, `ℹ tests 67`, `ℹ pass 67`, `ℹ fail 0`, `ℹ cancelled 0`, `ℹ skipped 0`, `ℹ todo 0`, then the `time` line.

- [ ] **Step 5: If any gate failed, apply the spec's failure policy before writing the record**

Skip this step when all three passed. Otherwise follow spec section 3 exactly:

1. Diagnose the root cause with `systematic-debugging` before changing anything. The baseline passed and Tasks 5 and 6 changed only where the manifest is written and read, so check those changes first.
2. A cause inside the font pipeline boundary (`scripts/fonts/**` except `sources.json` pins, `tests/font-oracle/**`, `tests/font-generation/**`, `scripts/fonts/fixtures/**`, `FontOracleReference.ts`, `runFontOracleCommand/`, the font docs) is fixed red/green, then all three gates rerun and an intermediate record is added.
3. Committed bytes are the reference: never regenerate `public/fonts/<family>/` or `src/textMetrics/data/**`. A failure caused by `src/textMetrics/**/*.ts` or the text primitives is recorded, not fixed.
4. Never raise a tolerance, loosen a threshold, add a skip, narrow the run, or change a pinned digest or version.
5. A failure that cannot be fixed inside the boundary is recorded in the record's "Failures" list (format in spec section 2) and reported to the coordinator under decision C1. It blocks the final push until fixed or accepted.

- [ ] **Step 6: Collect the environment values for this run**

```sh
sw_vers -productVersion
node --version
pnpm --version
node -p "JSON.parse(require('node:fs').readFileSync('node_modules/remotion/package.json', 'utf8')).version"
shasum -a 256 "node_modules/.remotion/chrome-headless-shell/mac-arm64/chrome-headless-shell-mac-arm64/chrome-headless-shell"
"/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning/venv/bin/python" -c "import sys, fontTools, brotli; print(sys.version.split()[0], fontTools.__version__, brotli.__version__)"
"scripts/fonts/.venv/bin/python" -c "import sys, fontTools, brotli; print(sys.version.split()[0], fontTools.__version__, brotli.__version__)"
shasum -a 256 scripts/fonts/sources.json src/textMetrics/data/manifest.json
```

Expected: the same Remotion, Chrome digest and Python triples as Task 4. `sources.json` is still `0beebb73...` and the manifest is still `5ecc7f52...`. A different manifest digest means consolidation changed the runtime manifest, which the spec forbids: stop and diagnose.

- [ ] **Step 7: Add the final record above the baseline record**

In `docs/font-system/font-assets.md`, replace:

```markdown
### 2026-12-08, revision a0818ccbd
```

with the block below, followed by the original heading. Use the date of the run, the SHAs from Step 1, the values from Step 6, the counts from Steps 3 and 4, and the `time` totals in seconds. Write `Pass` only for a gate whose exit code was 0 with zero fail, cancelled and skipped counts. Add the "Failures" list from spec section 2 only when Step 5 recorded one.

```markdown
### <YYYY-MM-DD of the run>, revision <short SHA from Step 1>

| Item | Value |
| --- | --- |
| Revision tested | `<full SHA from Step 1>`, clean working tree |
| Reason | M1 after manifest consolidation |
| Host | macOS <sw_vers -productVersion>, arm64 |
| Node / pnpm | <node --version> / <pnpm --version> |
| Remotion | <installed version> |
| Chrome Headless Shell | 149.0.7790.0, SHA-256 `<observed digest of the reference executable>` |
| Python environment | CPython <version>, fontTools <version>, Brotli <version> |
| Font inputs | `scripts/fonts/sources.json` SHA-256 `<digest>`, every input matched its committed digest on download |
| Font manifest | `src/textMetrics/data/manifest.json` SHA-256 `<digest>` |

| Gate | Command | Outcome | Result summary | Duration |
| --- | --- | --- | --- | --- |
| `fonts:verify` | `pnpm fonts:verify` | <Pass or Fail> | <CLI result line> | <seconds> s |
| `fonts:test` | `pnpm fonts:test` | <Pass or Fail> | <tests>, <pass>, <fail>, <skipped> | <seconds> s |
| `fonts:oracle` | `pnpm fonts:oracle` | <Pass or Fail> | <tests>, <pass>, <fail>, <skipped> | <seconds> s |

`fonts:verify` read the pinned inputs and the CPython environment from a
provisioning directory outside the repository through `--source-dir` and
`--python`, because this checkout has no `scripts/fonts/.inputs`.

### 2026-12-08, revision a0818ccbd
```

- [ ] **Step 8: Verify the record**

```sh
grep -n "^### " docs/font-system/font-assets.md
grep -n "/Users/" docs/font-system/font-assets.md
grep -nE "<(sw_vers|node --version|pnpm --version|observed|installed|digest|version|YYYY|short SHA|full SHA|Pass or Fail|CLI result|tests>|seconds)" docs/font-system/font-assets.md
git diff --stat
```

Expected: the new record heading comes first, then `### 2026-12-08, revision a0818ccbd`. The second and third commands print nothing. `git diff --stat` lists only `docs/font-system/font-assets.md`.

- [ ] **Step 9: Commit and confirm the record still covers HEAD**

```sh
git add docs/font-system/font-assets.md
git commit -m "docs(ava-video-producer): record the M1 font gate results after manifest consolidation" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git diff --name-only <full SHA from Step 1>..HEAD
```

Expected: the diff lists only `apps/ava-video-producer/docs/font-system/font-assets.md`, so the record certifies HEAD under the rerun rule.

### Task 9: Run the full producer suite, type checks and strict lint

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Spec Sequence step 7. Run each command alone, after Task 8.

**Files:** none changed unless a check fails.

- [ ] **Step 1: Full producer suite**

```sh
RUN_DIR="/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning"; pnpm test > "$RUN_DIR/final-producer-suite.log" 2>&1; echo "exit=$?"; grep -E "ℹ (tests|pass|fail|cancelled|skipped|todo) " "$RUN_DIR/final-producer-suite.log"; grep -E "font manifest lists|changed byte in a committed curated font|listed notice missing" "$RUN_DIR/final-producer-suite.log"
```

Expected: `exit=0`, `ℹ fail 0`, and all three digest test names appear with a pass mark. The suite has timing-sensitive tests that race under load. If one of those fails, rerun that file alone with `node --import tsx --test <file>` and report both results.

- [ ] **Step 2: Type checks**

Run: `pnpm typecheck`

Expected: exit 0 with no TypeScript errors.

- [ ] **Step 3: Strict lint**

From the repository root: `pnpm lint`

Expected: oxlint reports 0 errors with unused disable directives as errors, and stylelint passes. The trailing react-doctor step is advisory (`|| true`).

- [ ] **Step 4: Formatting of every touched TypeScript file**

From the repository root:

```sh
pnpm format:oxfmt --check apps/ava-video-producer/src/textMetrics/__tests__/fontManifestDigests.integration.test.ts apps/ava-video-producer/src/textMetrics/__tests__/textRunValidationAndFallbacks.integration.test.ts apps/ava-video-producer/scripts/fonts/generateFontAssets.ts apps/ava-video-producer/tests/font-generation/generateFontAssets.integration.test.ts
```

Expected: all four files formatted.

- [ ] **Step 5: Diff guards**

```sh
git diff --stat a0818ccbd..HEAD
git diff a0818ccbd..HEAD -- tests/font-oracle scripts/fonts/FontOracleReference.ts scripts/fonts/runFontOracleCommand scripts/fonts/fixtures scripts/fonts/sources.json scripts/fonts/requirements.lock src/textMetrics/data public/fonts ':!public/fonts/README.md'
```

Expected: the stat lists only the files in this plan's Files table plus the spec and plan under `docs/superpowers`. The second command prints nothing: no tolerance, threshold, skip, pin or committed output changed.

- [ ] **Step 6: If any check forced a change**

Commit the fix with its own Conventional Commit. If it touches anything other than Markdown under a `docs/` directory, rerun Task 8 completely (all three gates and a new record) before reporting.

## Final review

help-me-pick: bug-hunting-and-code-review L3 (hours=1.5 cause=unknown material=familiar stakes=none verified=no)

Review the branch from the start revision `a0818ccbd` to HEAD after Task 9. Then run `super-wrapper`'s "Finishing a plan" sequence (`avandar-code-review`, then the full `review-prep`), which the controller owns.

| Check | How |
| --- | --- |
| Digest test covers every recorded digest | `files`, `instances[*]`, `fallbackBindings[*]` and `sourcesSha256` all feed `_buildRecordedDigests`. The Task 2 Step 10 output names `public/fonts/inter/400.woff2` and nothing else |
| Digest test is safe in a parallel run | Paths come from `import.meta.url`, temp roots come from `mkdtemp` and are removed in `finally`, no committed file is written, and the only `scripts/` import is `scripts/lib/getSha256FromFile.ts`, which has no import-time side effects |
| Generation test proves the single location | The rewritten test asserts all four spec bullets and failed before the writer change (Task 5 Step 2 output) |
| One manifest remains | `scripts/fonts/manifest.json` is deleted, `FONT_MANIFEST_PATH` names the path once, `git grep "scripts/fonts/manifest"` finds only `docs/superpowers` |
| Runtime manifest unchanged | `git diff a0818ccbd..HEAD -- src/textMetrics/data` is empty and the manifest SHA-256 is `5ecc7f52...` in both records |
| No gate loosened | Task 9 Step 5 diff guard is empty |
| Records are valid and private | Two records, newest first, no absolute personal path, all three gates Pass with zero skipped, and `git diff --name-only <final recorded SHA>..HEAD` lists only Markdown under a `docs/` directory |
| Docs travel with the code | Oracle file names, the digest paragraph, the checks-table row, the admission pointer and the single-manifest wording are present |
| Repository rules | Functions of 45 lines or fewer, `_` prefixes on private helpers, block-bodied arrows, no em dashes, Conventional Commit subjects with the trailer |

## Spec coverage

| Spec item | Task |
| --- | --- |
| Section 1, digest test and its two named tests (plus the missing-file test) | 2 |
| Section 1, limit stated in the docs | 3 |
| Section 2, admission record layout, validity and rerun rule | 4 |
| Section 2, at least two records (baseline and final) | 4, 8 |
| Section 3, failure policy and decision C1 | 4 (Step 1 stop rule), 8 (Step 5) |
| Section 4, gate condition | 4 (Step 5) |
| Section 4, writer changes and generation test rewrite | 5 |
| Section 4, reader changes, `.oxfmtignore`, deletion | 6 |
| Section 4, docs rows of the consumer table | 7 |
| Section 4, reruns after consolidation | 8 |
| Section 5, stale oracle file name | 1 |
| Section 6, asset doc paragraph and checks-table row | 3 |
| Acceptance, one changed byte fails the normal suite and names the file | 2 (Steps 2 and 10), 9 (Step 1) |
| Verification table | 2, 5, 6, 8, 9 |
