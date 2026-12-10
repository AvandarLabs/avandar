# Font System M3: Load Every Curated Font, Delete the Per-Film Closure and Signature. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task, with `super-wrapper` choosing the execution mode. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every Remotion entry and browser preview registers the whole shipped font set once per document, staging and the plan fingerprint cover every font file, delivery records one font-set digest, and the per-film font closure, the film font signature and everything that only carried them are deleted.

**Architecture:** A new `VideoFontSet` module lists the 15 shipped font files (14 curated instances plus bundled legacy Figtree) from data already compiled into the bundle. `useDocumentFontReadiness` reads its host's constant list from that module, so gates take no asset or key props. Staging, the plan fingerprint and the delivery digest read the same list. Removal then runs from the outside in: fit report fields, expected-signature inputs, the acknowledgement protocol, and finally the closure directory itself.

**Tech Stack:** Node `node:test` with `tsx`, React 19 with JSDOM test harnesses, Remotion, TypeScript, Playwright (motion config), oxlint and oxfmt.

**Spec:** [`docs/superpowers/specs/2026-12-08-font-system-load-all-fonts-design.md`](../specs/2026-12-08-font-system-load-all-fonts-design.md) (commit `39ddf9e22`, signed off; decisions M3-D1 to M3-D11 settled, D11 limited to one row). **Start revision:** `1284906ff291cd07028afcd7a5d1ad5bc7058ef7`.

---

## Ground rules

- **Paths and working directory.** Paths are relative to `apps/ava-video-producer` unless they start with `docs/superpowers`, `docs/roadmaps` or the step says "(repository root)". The worktree is `/Users/pablo/src/worktrees/avandar/feat/fs-m3-load-all-fonts`.
- **Start every command block with the shared setup.** Agent shells keep no variables or directory between calls:

  ```bash
  cd /Users/pablo/src/worktrees/avandar/feat/fs-m3-load-all-fonts/apps/ava-video-producer
  EVIDENCE=/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m3-impl; mkdir -p "$EVIDENCE"
  START=1284906ff291cd07028afcd7a5d1ad5bc7058ef7
  ```

  `$EVIDENCE` holds logs only. It is never committed.
- **Node.** Run `node --version` once per session. It must print `v24.x`. If it prints `v26`, prefix every node, pnpm and playwright command with `PATH="$HOME/.nvm/versions/node/v24.18.0/bin:$PATH"` (JSDOM and DOM suites misbehave on Node 26).
- **Focused test command.** `node --import tsx --import ./scripts/yaml/registerYaml.ts --test <file> [<file>...]` from `apps/ava-video-producer`. If a run fails because `src/gallery/theme-colors.json` or `src/avandar/generated/` output is missing, run Task 1 Step 4 again.
- **Per-task checks.** After each task's focused tests: `pnpm type-check:video-producer` (repository root), then `./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error <every touched .ts/.tsx/.mts file>` and `pnpm format:oxfmt --check <same files>` (repository root, paths prefixed with `apps/ava-video-producer/`). On a format difference run `pnpm format:oxfmt <files>` and recheck. Markdown is not formatted by oxfmt.
- **One heavy run at a time.** Never run two test runs, builds, type checks, lint runs, parity runs, gate runs or e2e runs at once in this worktree. Another milestone may be running on this machine: keep heavy runs serial. If a spawned script needs more than 10 seconds to start, time `node --import tsx -e "1"` and, when it is slow, clear `/tmp/tsx-501` with `find /tmp/tsx-501 -type f -delete`.
- **Ports.** A showcase server runs from the coordinator checkout on port 4273. Never stop, restart or load it. This plan serves on 4183 only (Task 15).
- **Credentials.** Never open, print, copy or create `.env.local` or `.env.video-producer.local`. Never add a skip-licence variable. Every executable entry point keeps the licence guard.
- **No Supabase.** Never run a command that rebuilds, resets or reseeds a database.
- **Commits.** One commit per task on `feat/fs-m3-load-all-fonts`, Conventional Commit subject with the `ava-video-producer` scope. Each commit ends with a `Co-Authored-By` trailer naming the model that wrote the commit. The commands below show `Claude Opus 5.5`; replace it when another model commits. Never push, merge or rebase. Never put session or Slack links in commits.
- **Writing.** No em dashes in code, comments, docs or commit messages. Functions of 45 lines or fewer, files of 400 lines or fewer, `_` prefixes on private helpers, block-bodied arrows, no `for` or `while` loops in TypeScript, explicit return types on helpers, one component per file. Comments describe the code as it is, never this plan or its task numbers.
- **Scope.** Change only the files in the Files table. Any other file needs the controller's approval first, and is listed in the final report with a one-sentence reason.

## Plan decisions

Where the spec left a choice to the plan, or a detail it did not fix:

| ID | Decision | Reason |
| --- | --- | --- |
| P1 | Order: additive pieces (Tasks 2 to 10), then fit report fields (11), expected typography signature (12), protocol (13), the closure directory (14) | Each removal task leaves the tree compiling. The closure can only go once its last importer (the acknowledgement path) is gone, and the fit report task must come before the protocol task because `useGatedFilmReadiness` feeds the signature into both |
| P2 | Task 11 passes a literal `revision: "0"` from `evaluateStockRequestTextFit` to `getStockFitFromParsedRequest`, and Task 14 removes it with the entry point's `revision`, `onSlot` and `slots` | The closure still calls the entry point and reads `slots` until Task 14 deletes it. Editing a file that is about to be deleted is wasted work |
| P3 | Test 1 uses a storyboard with one `title` shot (`name: "Ready"`, `kicker: "Now"`, 66 frames) under a theme extending `inter-studio` that moves `text.stage.caption` to `$atomic.fontWeight.semibold`, captions off | Evaluated with the start-revision closure on 2026-12-08: it requests `controlSymbols/400 inter/500 inter/700 symbols/400`. The caption resolves to `inter` 600, title 700, kicker 500, so `Avandar Screen` 600 is never loaded today. The plan did not search the scenes for a painted role the old lists omit; it uses the spec's fallback (a role the film does not paint). If the implementer finds such a painted role, the spec prefers that film and role |
| P4 | Tests 7 and 8 live in one file, `src/videoThemeEditor/__tests__/nestedOverrideFontChange.integration.test.ts`, next to the existing editor regression tests that already combine `ThemeExportState` and stock preview helpers | Both cover the same fact (a nested override that changes a font) across the two viewers |
| P5 | Test 7 uses the mixed storyboard fixture (`makeMixedStoryboardPlan`, one nested `decision-fork` shot) under a test theme with `primary: figtreeStudio`, with and without a `decision-fork` override. Probe results at the start revision: root hash `0b8b45cccd5bf513746ceb3e1de4` for no override, a bold `choice` override and an overflowing override (`choice` medium 28, `data` regular 28); fit `ok` true, true, false, with the overflow issue at `shot:0:shot-fork:stock:decision-fork`, `text.graphic.choice` | Expectations in the plan are measured, not guessed |
| P6 | Test 8 proves "a cached report is not returned for the second key" through the two keys differing and the two fit verdicts differing (`true` then `false`), measured at the start revision for the stock scope (`stock:decision-fork`, `branches.0.condition`). `STOCK_FIT_REPORT_CACHE` stays private | The cache is a `Map` keyed by that key, and its policy is M6's. Exporting it only for a test would widen M6's surface |
| P7 | `buildCompositionTriggerKey` takes the snapshot object, not its JSON | The test then fails if the trigger key ever stops covering the whole snapshot |
| P8 | `useGatedFilmReadiness` waits for product fonts whenever the plan has product shots, no longer only when the fit report passes | M3-D6 (fonts load whatever the fit verdict) applied to the product-font wait too. The fit refusal is still reported first |
| P9 | `useDocumentFontReadiness` takes an optional options argument. The load effect depends on the host config object, and a provider that recreates its config restarts the effect, which reuses the document's in-flight load (no second fetch) | Replaces `useLatestFontLoadInputs`, whose only job was to hide array and config identity churn |
| P10 | The `revision` removal covers every caller `rg` finds, which is more than the spec's list: `scripts/textFit/comparePaintMeasured.mts`, `scripts/MotionRequests/MotionRequests.ts`, `scripts/motion/previewMotionRequests.ts`, `scripts/motion/renderMotionRequests.ts`, `PreviewDialogContent.tsx`, `catalogFixtureHelpers.ts` and five test files | They pass the removed option. The conversion gate script edit is one deleted line |
| P11 | A staging digest-mismatch test is added (Task 8) | The spec's acceptance mapping cites one, and none exists at the start revision |
| P12 | Task 12's red tests are two rejection tests (`ShowcaseFilms.load` and `FilmThemeMessages.parseVideoThemeSnapshot` refuse `expectedTypographySignature`) | The spec says a request that still sends the field now fails schema validation |
| P13 | `hasProductShotsInStoryboard` gets a test at its new home over three tracked storyboards | Measured at the start revision: `storyboards/library.json` false, `storyboards/cases.json` true (avandar shot), `storyboards/explainers/study-record-to-relationships.json` true (continuity product beat) |
| P14 | `tests/PipelineTestFixtures.ts` gains `copyFontSet(root)` | Staging, fingerprint and preview-proof tests all need the real font files in a temporary root now that every plan hashes them |
| P15 | Task 14 runs a theme-hash guard script before and after trimming `typographyDependencyHelpers.ts` | The theme hash includes the per-role bindings that helper computes. Dropping its asset half must not change one byte |
| P16 | The e2e loaded-face check compares against a literal list of the 14 curated family and weight pairs | An independent oracle, rather than the module under test |
| P17 | `docs/video-pipeline.md` also gets the sentence near the `avandar` scene paragraph that says preview and render "stage only the plan's referenced public assets" | Same fact as the preview paragraph the spec names. Listed in the final report |
| P18 | The e2e helper edits wait for Task 15. Between Tasks 10 and 15 the font draft e2e flow is knowingly stale; nothing runs it before Task 15 | Its two files type-check either way (they read JSON into local types) |

## Files

| File | Change | Task |
| --- | --- | --- |
| `src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet.ts`, `.test.ts` | New: the shipped font set and host lists | 2 |
| `scripts/showcase/buildFontSetDigestFromAssets/buildFontSetDigestFromAssets.ts`, `.test.ts` | New: one SHA-256 over the set's per-file digests | 3 |
| `src/storyboard/hasProductShotsInStoryboard/hasProductShotsInStoryboard.ts`, `.test.ts` | New: moved predicate | 4 |
| `src/storyboard/ThemedStoryFilm.tsx` | Import move (4); gate props (7); closure and `revision` gone (11) | 4, 7, 11 |
| `src/showcase/FilmComposition/FilmComposition.tsx` | Import move (4); gate props (7); closure and `revision` gone (11) | 4, 7, 11 |
| `src/showcase/GatedLiveFilm/useGatedFilmReadiness.ts` | Import move (4); readiness (7); `revision` (11); signature (13) | 4, 7, 11, 13 |
| `src/continuity/gallery/CompositionViewer/useCompositionTheme/buildCompositionTriggerKey.ts` | New | 5 |
| `src/continuity/gallery/CompositionViewer/useCompositionTheme/useCompositionTheme.ts` | Uses the trigger key builder (5); expected signature gone (13) | 5, 13 |
| `src/videoThemeEditor/__tests__/nestedOverrideFontChange.integration.test.ts` | New: tests 7 and 8 | 5, 6, 13 |
| `src/gallery/MotionGallery/PreviewDialog/buildStockPreviewRequestKey.ts` | New | 6 |
| `src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts` | Request key (6); readiness (7); `revision` (11); signature (13) | 6, 7, 11, 13 |
| `src/textMetrics/loading/useDocumentFontReadiness.ts`, `FontReadinessGate.tsx`, `fontReadinessHookHelpers.ts`, `fontReadiness.types.ts`, `FontHostProvider.tsx` (comment) | Load the host's font set | 7 |
| `src/textMetrics/loading/createFontLoadSequence.ts`, `src/gallery/MotionGallery/StockFontReadinessGate.tsx` | Deleted | 7 |
| `src/textMetrics/loading/__tests__/fontReadinessGateTestHarness.ts` | Rewritten: real bytes, face listing, second root | 7 |
| `src/textMetrics/loading/__tests__/hostFontSet.integration.test.ts` | New: tests 1 and 2 | 7 |
| `src/textMetrics/loading/__tests__/fontReadinessLifecycle.integration.test.ts` | Rewritten to the new harness (7); Demo closure test deleted (14) | 7, 14 |
| `src/textMetrics/loading/__tests__/fontReadiness.integration.test.ts` | Superseded-selection test deleted | 7 |
| `src/stock/StockClip.tsx` | Gate props (7); closure and `revision` gone (11) | 7, 11 |
| `src/Root/TitleStudyClip.tsx`, `MotionLabClip.tsx`, `DemoClip.tsx` | Closure gone | 7 |
| `src/gallery/HelperGallery/HelperCard/HelperCardThumbnail/HelperCardThumbnail.tsx` | Closure gone | 7 |
| `src/gallery/HelperGallery/HelperPlayer/HelperPlayer.tsx` | Readiness (7); shared acknowledgement (13) | 7, 13 |
| `scripts/lib/stageSelectedPublicAssets.ts` | Stages the whole set | 8 |
| `scripts/video/stageAssets.ts`, `scripts/video/preview/preview.ts`, `scripts/video/render/render.ts` | Staging callers (8); `revision` (11) | 8, 11 |
| `scripts/showcase/renderFilm.ts`, `scripts/showcase/bundleShowcaseFilms.ts`, `scripts/motion/renderMotionRequests.ts`, `scripts/motion/previewMotionRequests.ts` | Staging callers (8); `revision` (11) | 8, 11 |
| `tests/PipelineTestFixtures.ts` | `copyFontSet` | 8 |
| `scripts/video/__tests__/font-staging-and-fingerprint.integration.test.ts` | Tests 3 to 5 and the digest-mismatch test | 8, 9 |
| `scripts/lib/planHelpers/fingerprintFontAssetHelpers.ts`, `fingerprintPlan.ts`, `planHelpers.types.ts` | Hash every font file | 9 |
| `scripts/video/fingerprintThemedPlan.ts` | No signature | 9 |
| `scripts/lib/planHelpers/__tests__/preview-proof-matches-current-plan-assets.integration.test.ts` | Copies the font set into its roots | 9 |
| `src/showcase/showcase.types.ts` | `DeliveryThemeMetadata` (10); `FilmThemeOption` (12) | 10, 12 |
| `scripts/showcase/getDeliveryThemeFromFilm/getDeliveryThemeFromFilm.ts`, `.test.ts` | `fontSetDigest` | 10 |
| `scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts` | Signature assertions gone | 10 |
| `scripts/showcase/server/handleApiRequest.ts` | Job key (10); `revision` (11) | 10, 11 |
| `src/showcase/textFit/filmTextFit.types.ts`, `getFilmTextFitReport.ts`, `getStockRequestTextFitReport.ts`, `getStoryboardTextFitReport.ts`, `evaluateStockRequestTextFit.ts`, `continuityTextFitHelpers.ts` | Report fields and `revision` | 11, 14 |
| `src/showcase/textFit/getCachedStockFontSignature.ts` | Deleted | 11 |
| `scripts/video/validate.ts`, `scripts/video/runVideoCommand.ts`, `scripts/video/render/runPictureRender.ts`, `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts`, `scripts/MotionRequests/MotionRequests.ts`, `scripts/textFit/comparePaintMeasured.mts`, `src/gallery/MotionGallery/PreviewDialog/PreviewDialogContent/PreviewDialogContent.tsx`, `src/videoThemeEditor/catalogFitReport/catalogFixtureHelpers.ts` | `revision` argument gone; `PreviewDialogContent` also loses the font-signature data attribute in 13 | 11, 13 |
| `src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.ts`, `.test.ts`, `src/videoTheme/makeSnapshotFromThemeRequest.ts`, `scripts/videoTheme/loadVideoThemeSnapshot/loadVideoThemeSnapshot.ts`, `scripts/showcase/ShowcaseFilms/ShowcaseFilmOptions.ts` | Expected typography signature gone | 12 |
| `src/showcase/FilmThemeMessages/filmThemeMessageSchemas.ts`, `FilmThemeMessages.ts` | Snapshot field (12); acknowledgement field (13) | 12, 13 |
| `src/showcase/GatedLiveFilm/useGateAcknowledgement/useGateAcknowledgement.ts`, `.test.tsx` | Test 9, then no signature | 13 |
| `src/continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState.ts`, `useCompositionTheme/{makeCompositionThemeStateFromReplies,receiveCompositionPlayerReply,usePlayerReplies}.ts`, `useCompositionTheme/useCompositionTheme.types.ts`, `CompositionSettings/CompositionSettings.tsx` | No signature | 13 |
| `src/gallery/MotionGallery/PreviewDialog/getStockPreviewFitIdentityFromSnapshot.ts` | No closure | 13 |
| `src/showcase/fontDependencies/**` (8 files), `src/showcase/__tests__/filmFontDependencies.integration.test.ts`, `src/showcase/__tests__/filmFontDependencies.fixtures.ts` | Deleted | 14 |
| `src/showcase/textFit/__tests__/filmTextFit.fixtures.ts` | Receives `makeThemePatch` and `makeContinuityNestedFilm` | 14 |
| `src/videoTheme/VideoThemeHashes/typographyDependencyHelpers.ts`, `src/videoTheme/typographyDependencies.types.ts` | Asset half and `FontDependencies` gone | 14 |
| `src/stock/textFit/getStockFitFromParsedRequest.ts`, `.test.ts` | Font-role collection and `revision` gone | 14 |
| Tests: `src/showcase/textFit/__tests__/filmTextFit.integration.test.ts`, `scripts/video/__tests__/themedTextPreflight.integration.test.ts`, `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, `src/videoThemeEditor/catalogFitReport/__tests__/catalogRevisionCache.integration.test.ts`, `src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts`, `src/videoThemeEditor/__tests__/{proposedFitFixes,fontPickerAndMessages,fontFitStatus,fontFitRegressions,compositionThemeRegressions}.integration.test.ts` | Removed fields and inputs | 11, 12, 13, 14 |
| `tests/e2e/design-tokens/runFontDraftFlow.ts`, `DesignTokenDownloads.ts` | No signature; loaded-face check | 15 |
| `playwright.motion.config.ts` | Only if Task 15 Step 1 finds the design-token specs undiscoverable (one line, outside M3's files, reported) | 15 |
| `docs/video-theme.md`, `docs/video-pipeline.md`, `docs/shared-scene-library.md` | The passages in the spec's "Docs to update" (plus P17) | 16 |

---

### Task 1: Capture the Classic parity reference and the baseline facts

help-me-pick: agents-following-long-procedures L2 (hours=1.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

The theme parity tool is `pnpm theme:parity` (`scripts/videoTheme/themeParity/themeParity.ts`, documented in `docs/video-theme.md`, the checks table). It renders every target into `out/theme-parity/reference/` (ignored) and `compare` later renders `current/` and fails on any unexplained pixel. This task changes no file and must finish before any code edit.

**Files:** none.

- [ ] **Step 1: Confirm no code differs from the start revision**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m3-load-all-fonts/apps/ava-video-producer
EVIDENCE=/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m3-impl; mkdir -p "$EVIDENCE"
START=1284906ff291cd07028afcd7a5d1ad5bc7058ef7
git -C .. diff --name-only "$START" HEAD; git status --short; node --version
```

Expected: only `docs/superpowers/specs/...` and `docs/superpowers/plans/...` listed, a clean status, `v24.x`. Stop and report if any other file differs.

- [ ] **Step 2: Capture the reference (all targets, Classic)**

```bash
pnpm theme:parity capture --theme classic --all > "$EVIDENCE/parity-capture.log" 2>&1; echo "exit=$?"; tail -5 "$EVIDENCE/parity-capture.log"; node -e 'const m=require("./out/theme-parity/reference/manifest.json"); console.log(m.commit, Object.keys(m.targets).length, "targets")'
```

Run it in the background if the shell limit is shorter than the run, and wait for it to finish. Expected: `exit=0`, and the manifest commit is the current HEAD (code identical to the start revision). Record the target count.

- [ ] **Step 3: Record the occurrence baseline**

```bash
rg -c filmFontSignature src scripts tests docs | awk -F: '{ total += $2 } END { print total }' > "$EVIDENCE/baseline-signature-count.txt"; cat "$EVIDENCE/baseline-signature-count.txt"
```

Expected: `158`.

- [ ] **Step 4: Build the test prerequisites once**

```bash
pnpm test --test-shard=1/100000 > "$EVIDENCE/prerequisites.log" 2>&1; echo "exit=$?"; ls src/gallery/theme-colors.json
```

Expected: `exit=0` and the palette file exists. This runs the licence guard, the product build, the palette writer and one test file.

No commit (nothing changed).

---

### Task 2: The shipped font set (`VideoFontSet`)

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Create: `src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet.ts`
- Test: `src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import manifest from "../../../textMetrics/data/manifest.json";
import { VideoFontSet } from "./VideoFontSet";

const APP_ROOT = new URL("../../../../", import.meta.url);

test("the font set lists every curated manifest instance and the bundled legacy face", () => {
  const expected = [
    ...manifest.instances.map((instance) => {
      return instance.assetPath;
    }),
    "public/fonts/figtree-latin.woff2",
  ].sort();
  const actual = VideoFontSet.assets
    .map((asset) => {
      return asset.assetPath;
    })
    .sort();
  assert.deepEqual(actual, expected);
  assert.equal(actual.length, 15);
});

test("every font set digest matches the bytes of the shipped file", () => {
  VideoFontSet.assets.forEach((asset) => {
    const bytes = readFileSync(new URL(asset.assetPath, APP_ROOT));
    const actual = createHash("sha256").update(bytes).digest("hex");
    assert.equal(actual, asset.assetSha256, asset.assetPath);
  });
});

test("a host that keeps legacy Figtree unloaded gets the curated faces only", () => {
  const curated = VideoFontSet.getHostAssets({ loadBundledLegacyFonts: false });
  assert.equal(curated.length, 14);
  assert.equal(
    curated.some((asset) => {
      return asset.source === "bundled";
    }),
    false,
  );
  assert.equal(
    VideoFontSet.getHostAssets({ loadBundledLegacyFonts: true }),
    VideoFontSet.assets,
  );
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet.test.ts`

Expected: FAIL, `Cannot find module './VideoFontSet'`.

- [ ] **Step 3: Write the module**

```ts
import {
  compareFontAssets,
  makeAssetFromBundledFont,
  makeAssetFromCuratedInstance,
} from "../../VideoThemeHashes/typographyAssetHelpers";
import { CuratedFontInstances } from "../CuratedFontInstances";
import { VideoFonts } from "../VideoFonts";
import type { FontAssetDependency } from "../../typographyDependencies.types";

const FONT_SET_ASSETS: readonly FontAssetDependency[] = Object.freeze(
  [
    ...CuratedFontInstances.all.map((instance) => {
      return makeAssetFromCuratedInstance(instance);
    }),
    ...VideoFonts.listBundledVideoFonts().map((font) => {
      return makeAssetFromBundledFont({ fontId: font.id, font });
    }),
  ].sort(compareFontAssets),
);

const CURATED_ASSETS: readonly FontAssetDependency[] = Object.freeze(
  FONT_SET_ASSETS.filter((asset) => {
    return asset.source === "curated";
  }),
);

function _getHostAssets(
  options: Readonly<{ loadBundledLegacyFonts: boolean }>,
): readonly FontAssetDependency[] {
  return options.loadBundledLegacyFonts ? FONT_SET_ASSETS : CURATED_ASSETS;
}

/**
 * The font files the producer ships, loads, stages and hashes: one entry per
 * curated manifest instance and one per bundled legacy face, each with the
 * digest compiled into the bundle. Every host loads the same list, so adding
 * a family to the manifest adds it everywhere with no other change.
 */
export const VideoFontSet = {
  /** Every shipped font file, sorted, frozen and stable in identity. */
  assets: FONT_SET_ASSETS,
  /**
   * The entries one host loads: all of them, or the curated ones only when
   * the host keeps legacy Figtree unloaded. The same array every call.
   */
  getHostAssets: _getHostAssets,
};
```

- [ ] **Step 4: Run it to see it pass**

Run the Step 2 command. Expected: 3 passing tests.

- [ ] **Step 5: Per-task checks, then commit**

Run the ground-rule checks on both files, then:

```bash
git add src/videoTheme/videoFontRegistry/VideoFontSet
git commit -m "feat(ava-video-producer): list the shipped font set in one module" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: The font-set digest builder

help-me-pick: implement L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Create: `scripts/showcase/buildFontSetDigestFromAssets/buildFontSetDigestFromAssets.ts`
- Test: `scripts/showcase/buildFontSetDigestFromAssets/buildFontSetDigestFromAssets.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { VideoFontSet } from "../../../src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import { buildFontSetDigestFromAssets } from "./buildFontSetDigestFromAssets";

test("the font-set digest is a lowercase hex SHA-256 independent of asset order", () => {
  const digest = buildFontSetDigestFromAssets(VideoFontSet.assets);
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.equal(
    buildFontSetDigestFromAssets([...VideoFontSet.assets].reverse()),
    digest,
  );
});

test("changing one file digest or one metrics digest changes the font-set digest", () => {
  const digest = buildFontSetDigestFromAssets(VideoFontSet.assets);
  const [first, ...rest] = VideoFontSet.assets;
  const changedFile = [{ ...first, assetSha256: "0".repeat(64) }, ...rest];
  const changedMetrics = [{ ...first, metricsSha256: "1".repeat(64) }, ...rest];
  assert.notEqual(buildFontSetDigestFromAssets(changedFile), digest);
  assert.notEqual(buildFontSetDigestFromAssets(changedMetrics), digest);
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/showcase/buildFontSetDigestFromAssets/buildFontSetDigestFromAssets.test.ts`

Expected: FAIL, `Cannot find module './buildFontSetDigestFromAssets'`.

- [ ] **Step 3: Write the module**

```ts
import { createHash } from "node:crypto";
import {
  compareFontDigests,
  makeDigestFromFontAsset,
} from "../../../src/videoTheme/VideoThemeHashes/typographyAssetHelpers";
import { VideoThemeHashes } from "../../../src/videoTheme/VideoThemeHashes/VideoThemeHashes";
import type { FontAssetDependency } from "../../../src/videoTheme/typographyDependencies.types";

/**
 * The lowercase hex SHA-256 of the canonical JSON of each asset's font id,
 * instance id, file digest and metrics digest, sorted, so one value names the
 * whole shipped font set whatever order the assets arrive in. Delivery
 * metadata records it.
 */
export function buildFontSetDigestFromAssets(
  assets: readonly FontAssetDependency[],
): string {
  const digests = assets
    .map((asset) => {
      return makeDigestFromFontAsset(asset);
    })
    .sort(compareFontDigests);
  return createHash("sha256")
    .update(VideoThemeHashes.makeCanonicalJsonFromValue(digests))
    .digest("hex");
}
```

- [ ] **Step 4: Run it to see it pass**

Run the Step 2 command. Expected: 2 passing tests.

- [ ] **Step 5: Per-task checks, then commit**

```bash
git add scripts/showcase/buildFontSetDigestFromAssets
git commit -m "feat(ava-video-producer): add one digest of the shipped font set" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Move `hasProductShotsInStoryboard` out of the closure

help-me-pick: implement L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Create: `src/storyboard/hasProductShotsInStoryboard/hasProductShotsInStoryboard.ts`
- Test: `src/storyboard/hasProductShotsInStoryboard/hasProductShotsInStoryboard.test.ts`
- Modify: `src/showcase/fontDependencies/hostFontDependencyHelpers.ts` (delete the function), `src/storyboard/ThemedStoryFilm.tsx`, `src/showcase/FilmComposition/FilmComposition.tsx`, `src/showcase/GatedLiveFilm/useGatedFilmReadiness.ts` (imports)

- [ ] **Step 1: Write the failing test**

```ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { storyboardSchema, type Storyboard } from "../schema/schema";
import { hasProductShotsInStoryboard } from "./hasProductShotsInStoryboard";

function _loadStoryboard(relativePath: string): Storyboard {
  const file = new URL(`../../../storyboards/${relativePath}`, import.meta.url);
  return storyboardSchema.parse(JSON.parse(readFileSync(file, "utf8")));
}

test("a storyboard with an avandar shot has product shots", () => {
  assert.equal(hasProductShotsInStoryboard(_loadStoryboard("cases.json")), true);
});

test("a continuity beat with product content counts as a product shot", () => {
  const plan = _loadStoryboard("explainers/study-record-to-relationships.json");
  assert.equal(hasProductShotsInStoryboard(plan), true);
});

test("a storyboard of stage scenes only has no product shots", () => {
  assert.equal(
    hasProductShotsInStoryboard(_loadStoryboard("library.json")),
    false,
  );
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/storyboard/hasProductShotsInStoryboard/hasProductShotsInStoryboard.test.ts`

Expected: FAIL, `Cannot find module './hasProductShotsInStoryboard'`.

- [ ] **Step 3: Create the module and delete the old function**

```ts
import type { Storyboard } from "../schema/schema";

/**
 * True when any storyboard shot or continuity beat renders product UI, so its
 * host must also wait for the product's own CSS fonts.
 */
export function hasProductShotsInStoryboard(
  plan: Readonly<Storyboard>,
): boolean {
  return plan.shots.some((shot) => {
    return (
      shot.scene === "avandar" ||
      (shot.scene === "continuity" &&
        shot.props.beats.some((beat) => {
          return beat.content.kind === "product";
        }))
    );
  });
}
```

Delete `hasProductShotsInStoryboard` (the last function) from `src/showcase/fontDependencies/hostFontDependencyHelpers.ts`. In `ThemedStoryFilm.tsx`, `FilmComposition.tsx` and `useGatedFilmReadiness.ts`, import it from the new module (`../storyboard/hasProductShotsInStoryboard/hasProductShotsInStoryboard` style relative paths) and drop it from the closure import. `ThemedStoryFilm.tsx` keeps importing `getFontDependenciesFromStoryboard` from the closure for now.

- [ ] **Step 4: Run it to see it pass, then type-check**

Run the Step 2 command (3 passing), then `pnpm type-check:video-producer` (repository root). Expected: exit 0.

- [ ] **Step 5: Per-task checks, then commit**

```bash
git add src/storyboard src/showcase/fontDependencies/hostFontDependencyHelpers.ts src/showcase/FilmComposition/FilmComposition.tsx src/showcase/GatedLiveFilm/useGatedFilmReadiness.ts
git commit -m "refactor(ava-video-producer): move the product-shot predicate beside the storyboard" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Composition trigger key builder and guard test 7

help-me-pick: implement L2 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Guard test 7 must pass before and after the signature removal. The builder is extracted so the test can hold the hook to "the trigger key carries the whole snapshot".

**Files:**
- Create: `src/continuity/gallery/CompositionViewer/useCompositionTheme/buildCompositionTriggerKey.ts`
- Modify: `src/continuity/gallery/CompositionViewer/useCompositionTheme/useCompositionTheme.ts` (`useThemeRequest`)
- Test: `src/videoThemeEditor/__tests__/nestedOverrideFontChange.integration.test.ts`

- [ ] **Step 1: Write the tests**

```ts
/**
 * Guards that a saved per-preset override that changes a font is still a new
 * preview request in the composition viewer and the stock preview, although
 * it leaves the root theme hash unchanged.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { advanceCompositionRequestRevision } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/advanceCompositionRequestRevision";
import { buildCompositionTriggerKey } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/buildCompositionTriggerKey";
import { ThemeExportState } from "../../continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState";
import {
  makeMixedStoryboardFilm,
  makeMixedStoryboardPlan,
} from "../../showcase/textFit/__tests__/filmTextFit.fixtures";
import { getFilmTextFitReport } from "../../showcase/textFit/getFilmTextFitReport";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { VideoThemeDocument } from "../../videoTheme/videoTheme.types";

type GraphicRole = {
  family: string;
  size: number | string;
  weight: string;
  color: string;
};
type GraphicOverride = Readonly<Record<string, GraphicRole>>;

const THEME_ID = "nested-font-override";
const FONT_WEIGHTS = { regular: 400, medium: 500, semibold: 600, bold: 700 };

function _makeRole(
  weight: keyof typeof FONT_WEIGHTS,
  size: number | string,
): GraphicRole {
  return {
    family: "$atomic.fontFamily.primary",
    size,
    weight: `$atomic.fontWeight.${weight}`,
    color: "$color.text",
  };
}

const BOLD_CHOICE: GraphicOverride = { choice: _makeRole("bold", "$fontSizes.lg") };
const OVERFLOWING_CHOICE: GraphicOverride = {
  choice: _makeRole("medium", 28),
  data: _makeRole("regular", 28),
};

function _makeDocument(override?: GraphicOverride): VideoThemeDocument {
  const overrides = override
    ? {
        overrides: {
          "decision-fork": {
            other: { video: { semantic: { text: { graphic: override } } } },
          },
        },
      }
    : {};
  return {
    schemaVersion: 1,
    id: THEME_ID,
    label: "Nested Font Override",
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: { primary: "figtreeStudio" },
          fontWeight: FONT_WEIGHTS,
        },
      },
    },
    ...overrides,
  };
}

function _makeSnapshot(override?: GraphicOverride): VideoThemeSnapshot {
  return VideoThemeSnapshots.fromLibrary({
    library: makeVideoThemeLibraryFromDocuments([_makeDocument(override)]),
    themeId: THEME_ID,
  });
}

function _getRootHash(
  options: Readonly<{ snapshot: VideoThemeSnapshot; id: string }>,
): string {
  return VideoThemeSnapshots.toResolvedTheme({
    snapshot: options.snapshot,
    overrideIds: [options.id],
  }).hash;
}

test("a nested preset font override keeps the root hash but makes a new composition request", () => {
  const { id } = makeMixedStoryboardPlan();
  const base = _makeSnapshot();
  const overridden = _makeSnapshot(BOLD_CHOICE);
  const hash = _getRootHash({ snapshot: base, id });
  assert.equal(_getRootHash({ snapshot: overridden, id }), hash);
  const first = {
    triggerKey: buildCompositionTriggerKey({
      id,
      snapshot: base,
      appearanceKey: "",
      attempt: 0,
    }),
    revision: 1,
  };
  const second = advanceCompositionRequestRevision({
    current: first,
    triggerKey: buildCompositionTriggerKey({
      id,
      snapshot: overridden,
      appearanceKey: "",
      attempt: 0,
    }),
  });
  assert.equal(second.revision, 2);
  const staleKey = `${id}:r${first.revision}:${hash}:0`;
  const currentKey = `${id}:r${second.revision}:${hash}:0`;
  const stateFor = (requestKey: string) => {
    return ThemeExportState.getThemeExportState({
      isScene: false,
      hasDraftIssues: false,
      expectedHash: hash,
      expectedRequestKey: currentKey,
      requireStrictReadiness: true,
      acknowledgement: {
        hash,
        issues: [],
        requestKey,
        filmFontSignature: "nested-override",
        fitOk: true,
        fontsReady: true,
      },
      isTimedOut: false,
    });
  };
  assert.deepEqual(stateFor(staleKey), { kind: "pending" });
  assert.deepEqual(stateFor(currentKey), { kind: "ready" });
});

test("the player's fit check refuses a nested preset font override that overflows its slot", () => {
  const plan = makeMixedStoryboardPlan();
  const fitting = getFilmTextFitReport({
    film: makeMixedStoryboardFilm({ plan, theme: _makeSnapshot() }),
  });
  const overflowing = getFilmTextFitReport({
    film: makeMixedStoryboardFilm({
      plan,
      theme: _makeSnapshot(OVERFLOWING_CHOICE),
    }),
  });
  assert.equal(fitting.ok, true);
  assert.equal(overflowing.ok, false);
  assert.ok(
    overflowing.issues.some((issue) => {
      return (
        issue.scopePath === "shot:0:shot-fork:stock:decision-fork" &&
        issue.tokenPath === "text.graphic.choice"
      );
    }),
  );
});
```

The `filmFontSignature: "nested-override"` line exists only because strict readiness still requires a signature at this revision. Task 13 deletes that one line.

- [ ] **Step 2: Run them to see the first fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoThemeEditor/__tests__/nestedOverrideFontChange.integration.test.ts`

Expected: FAIL, `Cannot find module .../buildCompositionTriggerKey`.

- [ ] **Step 3: Create the builder and use it in `useThemeRequest`**

```ts
import type { VideoThemeSnapshot } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

/**
 * The key whose change advances a composition's request revision: the film
 * id, the whole posted snapshot, the appearance options and the retry
 * attempt. It carries the whole snapshot, so a saved per-item override that
 * leaves the root theme hash unchanged still makes a new request.
 */
export function buildCompositionTriggerKey(
  options: Readonly<{
    id: string;
    snapshot: VideoThemeSnapshot | undefined;
    appearanceKey: string;
    attempt: number;
  }>,
): string {
  const { id, snapshot, appearanceKey, attempt } = options;
  const snapshotKey = snapshot ? JSON.stringify(snapshot) : "";
  return JSON.stringify([id, snapshotKey, appearanceKey, attempt]);
}
```

In `useCompositionTheme.ts`, `useThemeRequest`: replace
`const triggerKey = JSON.stringify([id, snapshotKey, appearanceKey, attempt]);`
with
`const triggerKey = buildCompositionTriggerKey({ id, snapshot, appearanceKey, attempt });`
and add the import. The produced string is unchanged.

- [ ] **Step 4: Run them to see them pass**

Run the Step 2 command. Expected: 2 passing tests. Then run `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoThemeEditor/__tests__/compositionThemeRegressions.integration.test.ts` and expect it still green.

- [ ] **Step 5: Per-task checks, then commit**

```bash
git add src/continuity/gallery/CompositionViewer/useCompositionTheme src/videoThemeEditor/__tests__/nestedOverrideFontChange.integration.test.ts
git commit -m "test(ava-video-producer): guard nested font overrides in the composition request" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Stock preview request key from a snapshot digest (test 8)

help-me-pick: implement L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Create: `src/gallery/MotionGallery/PreviewDialog/buildStockPreviewRequestKey.ts`
- Modify: `src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts`
- Test: `src/videoThemeEditor/__tests__/nestedOverrideFontChange.integration.test.ts`

- [ ] **Step 1: Add the test**

Append to the Task 5 file. Add the imports at the top, merging `OVERFLOW_FORK_INPUT` into the existing import from `filmTextFit.fixtures` (one import per module) and keeping the groups sorted as oxlint requires:

```ts
import { buildStockPreviewRequestKey } from "../../gallery/MotionGallery/PreviewDialog/buildStockPreviewRequestKey";
import { getStockPreviewFitIdentityFromSnapshot } from "../../gallery/MotionGallery/PreviewDialog/getStockPreviewFitIdentityFromSnapshot";
import { OVERFLOW_FORK_INPUT } from "../../showcase/textFit/__tests__/filmTextFit.fixtures";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { EMPTY_THEME_DRAFT, ThemeDrafts } from "../ThemeDrafts/ThemeDrafts";
import type { StockRequest } from "../../stock/contracts/StockContract.types";

const FORK_REQUEST: StockRequest = {
  preset: "decision-fork",
  schemaVersion: 1,
  input: OVERFLOW_FORK_INPUT,
};

function _makeStockPreviewCheck(override?: GraphicOverride): {
  themeHash: string;
  requestKey: string;
  isFitting: boolean;
} {
  const snapshot = ThemeDrafts.toSnapshot({
    library: makeVideoThemeLibraryFromDocuments([_makeDocument(override)]),
    themeId: THEME_ID,
    draft: EMPTY_THEME_DRAFT,
    itemId: "decision-fork",
  });
  const identity = getStockPreviewFitIdentityFromSnapshot({
    presetId: "decision-fork",
    request: FORK_REQUEST,
    snapshot,
  });
  return {
    themeHash: identity.themeHash,
    requestKey: buildStockPreviewRequestKey({
      presetId: "decision-fork",
      themeHash: identity.themeHash,
      snapshot,
      request: FORK_REQUEST,
    }),
    isFitting: getStockRequestTextFitReport({
      request: FORK_REQUEST,
      theme: snapshot,
      item: "decision-fork",
      overrideIds: identity.outerOverrideIds,
    }).ok,
  };
}

test("a nested preset font override changes the stock preview key while the outer hash stays equal", () => {
  const base = _makeStockPreviewCheck();
  const overflowing = _makeStockPreviewCheck(OVERFLOWING_CHOICE);
  assert.equal(overflowing.themeHash, base.themeHash);
  assert.notEqual(overflowing.requestKey, base.requestKey);
  // A report cached under the first key would claim the overflowing
  // override fits, so the second key must not reuse it.
  assert.deepEqual([base.isFitting, overflowing.isFitting], [true, false]);
});
```

- [ ] **Step 2: Run it to see it fail**

Run the Task 5 Step 2 command. Expected: FAIL, `Cannot find module .../buildStockPreviewRequestKey`.

- [ ] **Step 3: Create the builder**

```ts
import { VideoThemeHashes } from "../../../videoTheme/VideoThemeHashes/VideoThemeHashes";
import type { StockRequest } from "../../../stock/contracts/StockContract.types";
import type { VideoThemeSnapshot } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

/**
 * The identity of one stock preview check: preset, outer-scope theme hash, a
 * digest of the whole fit snapshot and the request. The snapshot digest
 * changes when a saved per-preset override changes, which the outer-scope
 * hash does not see, so the fit report cache, font readiness and the last
 * valid frame never reuse a result from before that edit.
 */
export function buildStockPreviewRequestKey(
  options: Readonly<{
    presetId: string;
    themeHash: string;
    snapshot: VideoThemeSnapshot;
    request: Readonly<StockRequest>;
  }>,
): string {
  const { presetId, themeHash, snapshot, request } = options;
  const snapshotDigest = VideoThemeHashes.fromContent(snapshot);
  return `${presetId}:${themeHash}:${snapshotDigest}:${JSON.stringify(request)}`;
}
```

- [ ] **Step 4: Run it to see it pass**

Expected: 3 passing tests in the file.

- [ ] **Step 5: Wire it into `useStockPreviewFitState`**

In `useStockPreviewFitState`, delete the `contentKey` memo and the template-literal `requestKey`, and add:

```ts
  const requestKey = useMemo(() => {
    return buildStockPreviewRequestKey({
      presetId,
      themeHash: context.themeHash,
      snapshot: context.snapshot,
      request,
    });
  }, [presetId, context.themeHash, context.snapshot, request]);
```

Import `buildStockPreviewRequestKey` from `./buildStockPreviewRequestKey`. Leave everything else (assets, signature) for later tasks.

- [ ] **Step 6: Regression run, per-task checks, commit**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoThemeEditor/__tests__/nestedOverrideFontChange.integration.test.ts src/videoThemeEditor/__tests__/fontFitRegressions.integration.test.ts scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts`. Expected: all pass. Then the per-task checks.

```bash
git add src/gallery/MotionGallery/PreviewDialog src/videoThemeEditor/__tests__/nestedOverrideFontChange.integration.test.ts
git commit -m "feat(ava-video-producer): key stock previews by a digest of the whole fit snapshot" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Load the whole font set on every host

help-me-pick: implement L3 (hours=3 cause=known material=familiar stakes=none verified=no)

High-risk: yes (asynchronous settlement and the Remotion `delayRender` handle balance)

**Files:**
- Rewrite: `src/textMetrics/loading/__tests__/fontReadinessGateTestHarness.ts`
- Create: `src/textMetrics/loading/__tests__/hostFontSet.integration.test.ts`
- Modify: `src/textMetrics/loading/{useDocumentFontReadiness.ts,FontReadinessGate.tsx,fontReadinessHookHelpers.ts,fontReadiness.types.ts,FontHostProvider.tsx}`, `src/textMetrics/loading/__tests__/{fontReadinessLifecycle,fontReadiness}.integration.test.ts`
- Modify hosts: `src/stock/StockClip.tsx`, `src/storyboard/ThemedStoryFilm.tsx`, `src/Root/{TitleStudyClip,MotionLabClip,DemoClip}.tsx`, `src/showcase/FilmComposition/FilmComposition.tsx`, `src/showcase/GatedLiveFilm/useGatedFilmReadiness.ts`, `src/gallery/HelperGallery/HelperPlayer/HelperPlayer.tsx`, `src/gallery/HelperGallery/HelperCard/HelperCardThumbnail/HelperCardThumbnail.tsx`, `src/gallery/MotionGallery/PreviewDialog/useStockPreviewFitState.ts`
- Delete: `src/textMetrics/loading/createFontLoadSequence.ts`, `src/gallery/MotionGallery/StockFontReadinessGate.tsx` (no importer; it would not compile against the new gate)

- [ ] **Step 1: Rewrite the harness**

Replace `fontReadinessGateTestHarness.ts` with:

```ts
/**
 * JSDOM harness for `FontReadinessGate`, `useDocumentFontReadiness` and the
 * host hooks built on it. It serves the real bytes under `public/` for each
 * requested font URL, records every face the loader registers, and can hold,
 * fail or corrupt responses.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { act, createElement, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { FontHostProvider } from "../FontHostProvider";
import { FontReadinessGate } from "../FontReadinessGate";
import type {
  FontFaceLike,
  FontFetchLike,
  FontHostConfig,
  FontHostMode,
} from "../fontReadiness.types";

/** Response behavior of the harness's fake fetch. */
export type FetchBehavior = {
  status?: number;
  gate?: Promise<void>;
  /** Public path, such as `fonts/inter/500.woff2`, served with a flipped byte. */
  corruptPublicPath?: string;
};

/** Host settings and children for one gate render. */
export type RenderGateOptions = {
  mode?: FontHostMode;
  loadBundledLegacyFonts?: boolean;
  waitForProductFonts?: boolean;
  needsProductFonts?: boolean;
  child?: ReactElement;
};

/** One face present in the fake document's font set. */
export type RegisteredFace = { family: string; weight: string; status: string };

/** DOM harness around `FontHostProvider` and `FontReadinessGate`. */
export type GateHarness = {
  container: HTMLElement;
  secondContainer: HTMLElement;
  getHandles: () => readonly number[];
  fetchCount: () => number;
  listFaces: () => RegisteredFace[];
  setFetchBehavior: (behavior: Readonly<FetchBehavior>) => void;
  addProductFace: (gate: Promise<void>) => void;
  renderGate: (options?: Readonly<RenderGateOptions>) => Promise<void>;
  renderSecondGate: (options?: Readonly<RenderGateOptions>) => Promise<void>;
  renderInHost: (
    options: Readonly<{ element: ReactElement; config?: RenderGateOptions }>,
  ) => Promise<void>;
  settleUntil: (isDone: () => boolean) => Promise<void>;
  cleanup: () => Promise<void>;
};

const PUBLIC_ROOT = fileURLToPath(new URL("../../../../public", import.meta.url));
const GLOBAL_KEYS = [
  "window",
  "document",
  "location",
  "fetch",
  "FontFace",
  "IS_REACT_ACT_ENVIRONMENT",
] as const;
const SETTLE_TRIES = 150;

type SavedDescriptor = readonly [string, PropertyDescriptor | undefined];
type HarnessRoot = ReturnType<typeof createRoot>;

/**
 * A minimal stand-in for the DOM `FontFace` constructor. The loader reads
 * family, weight and style and calls load(), so the double provides those
 * and reports `loaded` once load() resolves.
 */
function FakeFontFace(
  family: string,
  _source: ArrayBuffer,
  descriptors?: FontFaceDescriptors,
): FontFaceLike {
  const face: FontFaceLike = {
    family,
    weight: descriptors?.weight ?? "normal",
    style: descriptors?.style ?? "normal",
    status: "unloaded",
    load: async () => {
      face.status = "loaded";
      return face;
    },
  };
  return face;
}

async function _readServedBytes(
  options: Readonly<{ publicPath: string; corruptPublicPath?: string }>,
): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(
    await readFile(path.join(PUBLIC_ROOT, options.publicPath)),
  );
  if (options.publicPath === options.corruptPublicPath) {
    bytes[0] = bytes[0] ^ 0xff;
  }
  return Uint8Array.from(bytes).buffer;
}

function _makeFetchController(): {
  fetchStub: FontFetchLike;
  fetchCount: () => number;
  setFetchBehavior: (behavior: Readonly<FetchBehavior>) => void;
} {
  let count = 0;
  let behavior: FetchBehavior = {};
  const fetchStub: FontFetchLike = async (url) => {
    count += 1;
    const current = behavior;
    if (current.gate) {
      await current.gate;
    }
    const status = current.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      arrayBuffer: () => {
        return _readServedBytes({
          publicPath: url.replace(/^\//, ""),
          corruptPublicPath: current.corruptPublicPath,
        });
      },
    };
  };
  return {
    fetchStub,
    fetchCount: () => {
      return count;
    },
    setFetchBehavior: (nextBehavior) => {
      behavior = nextBehavior;
    },
  };
}

function _installDomGlobals(
  options: Readonly<{ browser: JSDOM; fetchStub: FontFetchLike }>,
): { faces: FontFaceLike[]; handles: number[] } {
  const { browser, fetchStub } = options;
  const faces: FontFaceLike[] = [];
  const handles: number[] = [];
  Object.assign(browser.window, {
    remotion_delayRenderHandles: handles,
    remotion_delayRenderTimeouts: {},
  });
  Object.defineProperty(browser.window.document, "fonts", {
    configurable: true,
    value: {
      add: (face: FontFaceLike) => {
        faces.push(face);
      },
      [Symbol.iterator]: () => {
        return faces[Symbol.iterator]();
      },
    },
  });
  const values: Record<string, unknown> = {
    window: browser.window,
    document: browser.window.document,
    location: browser.window.location,
    fetch: fetchStub,
    FontFace: FakeFontFace,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  Object.entries(values).forEach(([key, value]) => {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  });
  return { faces, handles };
}

function _restoreGlobalDescriptors(saved: readonly SavedDescriptor[]): void {
  saved.forEach(([key, descriptor]) => {
    if (descriptor) {
      Object.defineProperty(globalThis, key, descriptor);
    } else {
      Reflect.deleteProperty(globalThis, key);
    }
  });
}

function _makeConfig(options: Readonly<RenderGateOptions>): FontHostConfig {
  return {
    mode: options.mode ?? "browser",
    loadBundledLegacyFonts: options.loadBundledLegacyFonts ?? false,
    waitForProductFonts: options.waitForProductFonts ?? false,
    urlForAsset: (asset) => {
      return `/${asset.publicPath}`;
    },
  };
}

function _renderInRoot(
  options: Readonly<{
    root: HarnessRoot;
    config: FontHostConfig;
    element: ReactElement;
  }>,
): Promise<void> {
  return act(async () => {
    options.root.render(
      createElement(FontHostProvider, {
        config: options.config,
        children: options.element,
      }),
    );
    await Promise.resolve();
  });
}

function _makeGateElement(options: Readonly<RenderGateOptions>): ReactElement {
  return createElement(FontReadinessGate, {
    needsProductFonts: options.needsProductFonts,
    children: options.child ?? createElement("span", null, "ready-frame"),
  });
}

async function _settleUntil(
  options: Readonly<{ isDone: () => boolean; remainingTries: number }>,
): Promise<void> {
  await act(async () => {
    await new Promise((done) => {
      setTimeout(done, 20);
    });
  });
  if (options.isDone() || options.remainingTries <= 0) {
    return;
  }
  await _settleUntil({ ...options, remainingTries: options.remainingTries - 1 });
}

function _listFaces(faces: readonly FontFaceLike[]): RegisteredFace[] {
  return faces.map((face) => {
    return {
      family: (face.family ?? "").replace(/^['"]|['"]$/g, ""),
      weight: face.weight ?? "normal",
      status: face.status ?? "unloaded",
    };
  });
}

function _makeProductFace(gate: Promise<void>): FontFaceLike {
  const face: FontFaceLike = {
    family: '"Figtree Variable"',
    load: async () => {
      await gate;
      return face;
    },
  };
  return face;
}

/** Creates a JSDOM document with two React roots for font readiness tests. */
export function createFontGateHarness(): GateHarness {
  const browser = new JSDOM(
    "<div id='root'></div><div id='second'></div>",
    { url: "http://127.0.0.1/" },
  );
  const saved: SavedDescriptor[] = GLOBAL_KEYS.map((key) => {
    return [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const;
  });
  const controller = _makeFetchController();
  const scope = _installDomGlobals({ browser, fetchStub: controller.fetchStub });
  const container = browser.window.document.getElementById("root")!;
  const secondContainer = browser.window.document.getElementById("second")!;
  const roots = [createRoot(container), createRoot(secondContainer)] as const;
  return {
    container,
    secondContainer,
    getHandles: () => {
      return scope.handles;
    },
    fetchCount: controller.fetchCount,
    listFaces: () => {
      return _listFaces(scope.faces);
    },
    setFetchBehavior: controller.setFetchBehavior,
    addProductFace: (gate) => {
      scope.faces.push(_makeProductFace(gate));
    },
    renderGate: (options = {}) => {
      return _renderInRoot({
        root: roots[0],
        config: _makeConfig(options),
        element: _makeGateElement(options),
      });
    },
    renderSecondGate: (options = {}) => {
      return _renderInRoot({
        root: roots[1],
        config: _makeConfig(options),
        element: _makeGateElement(options),
      });
    },
    renderInHost: ({ element, config = {} }) => {
      return _renderInRoot({ root: roots[0], config: _makeConfig(config), element });
    },
    settleUntil: (isDone) => {
      return _settleUntil({ isDone, remainingTries: SETTLE_TRIES });
    },
    cleanup: async () => {
      await act(async () => {
        roots.forEach((root) => {
          root.unmount();
        });
      });
      _restoreGlobalDescriptors(saved);
      browser.window.close();
    },
  };
}
```

If `createFontGateHarness` exceeds 45 lines after formatting, move the returned object's render members into a `_makeRenderMembers({ roots })` helper. `makeTestFontAsset` is gone: nothing outside the lifecycle test used it.

- [ ] **Step 2: Write tests 1 and 2**

Create `src/textMetrics/loading/__tests__/hostFontSet.integration.test.ts`:

```ts
/**
 * Every host gate loads the whole shipped font set once per document, so a
 * face used only by a role no hand-kept list names is still loaded.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactNode } from "react";
import { useGatedFilmReadiness } from "../../../showcase/GatedLiveFilm/useGatedFilmReadiness";
import { storyboardSchema } from "../../../storyboard/schema/schema";
import { makeVideoThemeLibraryFromDocuments } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoFontSet } from "../../../videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { createFontGateHarness } from "./fontReadinessGateTestHarness";
import type { Film } from "../../../showcase/showcase.types";
import type { VideoThemeDocument } from "../../../videoTheme/videoTheme.types";
import type { FontHostMode } from "../fontReadiness.types";

type Props = { film: Film };

const CAPTION_SEMIBOLD_THEME: VideoThemeDocument = {
  schemaVersion: 1,
  id: "caption-semibold",
  label: "Caption Semibold",
  extends: "inter-studio",
  other: {
    video: {
      semantic: {
        text: {
          stage: {
            caption: {
              family: "$atomic.fontFamily.primary",
              weight: "$atomic.fontWeight.semibold",
            },
          },
        },
      },
    },
  },
};

/**
 * A storyboard whose only shot is a title card (title and kicker roles) under
 * a theme that puts the caption role, which this film never paints, on an
 * Inter weight no painted role uses.
 */
function _makeTitleOnlyFilm(): Film {
  const plan = storyboardSchema.parse({
    version: 1,
    id: "title-only",
    title: "Title only",
    description: "One title shot",
    sourceNotes: ["Synthetic fixture for whole font set readiness"],
    purpose: "standalone",
    fps: 30,
    width: 1280,
    height: 800,
    delivery: { width: 640, height: 400 },
    captions: false,
    shots: [
      {
        id: "opening",
        scene: "title",
        durationInFrames: 66,
        transitionInFrames: 0,
        props: { name: "Ready", kicker: "Now" },
      },
    ],
  });
  return {
    id: "title-only",
    kind: "storyboard",
    plan,
    source: "apps/ava-video-producer/storyboards/title-only.json",
    frames: 66,
    fps: 30,
    width: 1280,
    height: 800,
    delivery: { width: 640, height: 400 },
    loop: false,
    showCaptions: false,
    theme: VideoThemeSnapshots.fromLibrary({
      library: makeVideoThemeLibraryFromDocuments([CAPTION_SEMIBOLD_THEME]),
      themeId: "caption-semibold",
    }),
  };
}

function ReadinessProbe({ film }: Readonly<Props>): ReactNode {
  const readiness = useGatedFilmReadiness({
    film,
    previewFrames: film.frames,
    captions: false,
  });
  return createElement("span", null, readiness.fontReadiness.status);
}

test("a weight used only by a role outside the old role lists is loaded before the film is ready", async () => {
  const harness = createFontGateHarness();
  try {
    await harness.renderInHost({
      element: createElement(ReadinessProbe, { film: _makeTitleOnlyFilm() }),
      config: { loadBundledLegacyFonts: true },
    });
    await harness.settleUntil(() => {
      return harness.container.textContent === "ready";
    });
    assert.equal(harness.container.textContent, "ready");
    assert.ok(
      harness.listFaces().some((face) => {
        return (
          face.family === "Avandar Screen" &&
          face.weight === "600" &&
          face.status === "loaded"
        );
      }),
    );
  } finally {
    await harness.cleanup();
  }
});

async function _assertHostLoadsFontSetOnce(
  options: Readonly<{
    mode: FontHostMode;
    loadBundledLegacyFonts: boolean;
    expectedCount: number;
  }>,
): Promise<void> {
  const { mode, loadBundledLegacyFonts, expectedCount } = options;
  const expected = VideoFontSet.getHostAssets({ loadBundledLegacyFonts })
    .map((asset) => {
      return `${asset.cssFamily}|${asset.weight}`;
    })
    .sort();
  assert.equal(expected.length, expectedCount);
  const harness = createFontGateHarness();
  try {
    await harness.renderGate({ mode, loadBundledLegacyFonts });
    await harness.settleUntil(() => {
      return (
        harness.container.textContent === "ready-frame" &&
        harness.getHandles().length === 0 &&
        harness.listFaces().length === expectedCount
      );
    });
    const registered = harness
      .listFaces()
      .map((face) => {
        return `${face.family}|${face.weight}`;
      })
      .sort();
    assert.deepEqual(registered, expected);
    const fetched = harness.fetchCount();
    await harness.renderSecondGate({ mode, loadBundledLegacyFonts });
    assert.equal(harness.secondContainer.textContent, "ready-frame");
    assert.equal(harness.getHandles().length, 0);
    assert.equal(harness.fetchCount(), fetched);
    assert.equal(harness.listFaces().length, expectedCount);
  } finally {
    await harness.cleanup();
  }
}

test("a browser host with legacy fonts on registers all 15 faces once per document", async () => {
  await _assertHostLoadsFontSetOnce({
    mode: "browser",
    loadBundledLegacyFonts: true,
    expectedCount: 15,
  });
});

test("a Remotion host with legacy fonts off registers the 14 curated faces once per document", async () => {
  await _assertHostLoadsFontSetOnce({
    mode: "remotion",
    loadBundledLegacyFonts: false,
    expectedCount: 14,
  });
});
```

- [ ] **Step 3: Run tests 1 and 2 to see them fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/textMetrics/loading/__tests__/hostFontSet.integration.test.ts`

Expected: all three FAIL. Test 1 fails on the `Avandar Screen` 600 assertion (the closure loads only Inter 500 and 700, P3). The two host tests fail with a `TypeError` from `getEffectiveHostFontAssets` because the start-revision gate requires an `assets` prop. Save the output to `$EVIDENCE/task7-red.log`.

- [ ] **Step 4: Rewrite the lifecycle tests for the new harness**

In `fontReadinessLifecycle.integration.test.ts`, drop the `makeTestFontAsset` import and every `assets:` and `requestKey:` argument. Import `VideoFontSet`. Replace these tests (keep the play-listener test, `waitForProductFontReadiness`, the Remotion mounted-children test and the `src/fonts` import test, adapting only their `renderGate` arguments; leave the "Demo fixed composition" test untouched until Task 14):

```ts
const CURATED_ASSETS = VideoFontSet.getHostAssets({
  loadBundledLegacyFonts: false,
});

test("a browser font error fetches each face once and does not retry on re-renders", async () => {
  const harness = createFontGateHarness();
  harness.setFetchBehavior({ status: 404 });
  try {
    await harness.renderGate();
    await harness.settleUntil(() => {
      return /HTTP 404/.test(harness.container.textContent ?? "");
    });
    assert.match(harness.container.textContent ?? "", /HTTP 404/);
    assert.equal(harness.fetchCount(), CURATED_ASSETS.length);
    await harness.renderGate();
    await harness.renderGate();
    assert.equal(harness.fetchCount(), CURATED_ASSETS.length);
  } finally {
    await harness.cleanup();
  }
});

test("a corrupt curated file stops the browser gate with a named digest error", async () => {
  const harness = createFontGateHarness();
  harness.setFetchBehavior({ corruptPublicPath: "fonts/inter/500.woff2" });
  try {
    await harness.renderGate();
    await harness.settleUntil(() => {
      return /digest mismatch/i.test(harness.container.textContent ?? "");
    });
    assert.match(
      harness.container.textContent ?? "",
      /SHA-256 digest mismatch for inter\/500/,
    );
  } finally {
    await harness.cleanup();
  }
});

test("parent re-renders while loading do not restart the in-flight fetches", async () => {
  const harness = createFontGateHarness();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ gate });
  try {
    await harness.renderGate();
    await harness.renderGate();
    assert.equal(harness.fetchCount(), CURATED_ASSETS.length);
    release();
    await harness.settleUntil(() => {
      return harness.container.textContent === "ready-frame";
    });
    assert.equal(harness.container.textContent, "ready-frame");
    assert.equal(harness.fetchCount(), CURATED_ASSETS.length);
  } finally {
    await harness.cleanup();
  }
});

test("the Remotion handle stays single across a product-wait toggle and releases once fonts load", async () => {
  const harness = createFontGateHarness();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ gate });
  const remotion = { mode: "remotion", waitForProductFonts: true } as const;
  try {
    await harness.renderGate({ ...remotion, needsProductFonts: false });
    assert.equal(harness.getHandles().length, 1);
    await harness.renderGate({ ...remotion, needsProductFonts: true });
    assert.equal(harness.getHandles().length, 1);
    release();
    await harness.settleUntil(() => {
      return harness.getHandles().length === 0;
    });
    assert.equal(harness.getHandles().length, 0);
  } finally {
    await harness.cleanup();
  }
});

test("a ready settlement without the product wait does not mark a product-wait gate ready", async () => {
  const harness = createFontGateHarness();
  let releaseProduct = () => {};
  harness.addProductFace(
    new Promise<void>((done) => {
      releaseProduct = done;
    }),
  );
  const browser = { waitForProductFonts: true } as const;
  try {
    await harness.renderGate({ ...browser, needsProductFonts: false });
    await harness.settleUntil(() => {
      return harness.container.textContent === "ready-frame";
    });
    await harness.renderGate({ ...browser, needsProductFonts: true });
    assert.equal(harness.container.textContent, "Loading local fonts...");
    releaseProduct();
    await harness.settleUntil(() => {
      return harness.container.textContent === "ready-frame";
    });
    assert.equal(harness.container.textContent, "ready-frame");
  } finally {
    await harness.cleanup();
  }
});

test("document readiness stays false until every verified face loads into the document", async () => {
  const harness = createFontGateHarness();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  harness.setFetchBehavior({ gate });
  try {
    await harness.renderGate();
    const check = { document, assets: CURATED_ASSETS };
    assert.equal(areFontAssetsLoadedInDocument(check), false);
    assert.equal(harness.container.textContent, "Loading local fonts...");
    release();
    await harness.settleUntil(() => {
      return harness.container.textContent === "ready-frame";
    });
    assert.equal(areFontAssetsLoadedInDocument(check), true);
  } finally {
    await harness.cleanup();
  }
});
```

In the kept Remotion mounted-children test, call `harness.renderGate({ mode: "remotion" })`, and after `release()` use `harness.settleUntil(() => harness.getHandles().length === 0)` in place of `_flushMicrotasks()`. In the play-listener test, call `harness.renderGate({ child })`, and after `release()` use `harness.settleUntil(() => player.current !== null)`. Delete `_flushMicrotasks` if nothing uses it. Update the file header to drop "superseded selections" wording if present.

In `fontReadiness.integration.test.ts`, delete "a late success for a superseded selection cannot unblock a newer one" and the `createFontLoadSequence` import. Update its header comment to drop "superseded-request gating".

- [ ] **Step 5: Implement the hook, gate, helpers and types**

`fontReadiness.types.ts`: delete the `FontLoadSequence` type.

`fontReadinessHookHelpers.ts`: delete `getEffectiveHostFontAssets`. Rename `loadHostFontDependencies` to `loadHostFonts` and its options type to `LoadHostFontsOptions` (body unchanged). Header comment: "Pure helper functions for `useDocumentFontReadiness` covering synchronous cache hits, loading, Remotion delay handles, and error state."

`FontReadinessGate.tsx`: props become `needsProductFonts?: boolean; children: ReactNode`, call `useDocumentFontReadiness({ needsProductFonts })`, drop the `FontAssetDependency` import. Doc comment: "Holds rendering of its children until every face of the host's font set is verified and loaded in the active document, plus the product's CSS fonts when the film needs them, preventing fallback first frames across Remotion render entries, live players, helper players, and thumbnails."

`FontHostProvider.tsx`: doc comment "...so compositions load the host's font set through the host's asset URLs and readiness lifecycle." (comment only).

Delete `createFontLoadSequence.ts`. Replace `useDocumentFontReadiness.ts` with:

```ts
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { VideoFontSet } from "../../videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import { FontHostContext } from "./FontHostContext";
import {
  acquireRemotionFontHandle,
  getCurrentFontReadinessState,
  isHostFontReadinessCached,
  loadHostFonts,
  releasePendingFontHandle,
  reportHostFontLoadError,
  type PendingFontHandle,
  type SettledFontReadiness,
} from "./fontReadinessHookHelpers";
import type { FontAssetDependency } from "../../videoTheme/typographyDependencies.types";
import type {
  DocumentFontHost,
  FontHostConfig,
  FontHostMode,
  FontReadinessState,
} from "./fontReadiness.types";

type UseDocumentFontReadinessOptions = {
  needsProductFonts?: boolean;
};

type PendingHandleRef = { current: PendingFontHandle | undefined };

type PreparedFontRequest = {
  config: Readonly<FontHostConfig>;
  documentHost: DocumentFontHost | undefined;
  assets: readonly FontAssetDependency[];
  shouldWaitProduct: boolean;
  effectiveKey: string;
  isAlreadyLoaded: boolean;
};

type StartFontLoadOptions = {
  documentHost: DocumentFontHost;
  assets: readonly FontAssetDependency[];
  config: Readonly<FontHostConfig>;
  effectiveKey: string;
  shouldWaitProduct: boolean;
  pendingHandleRef: PendingHandleRef;
  onSettled: (settledReadiness: Readonly<SettledFontReadiness>) => void;
};

type FontLoadEffectOptions = PreparedFontRequest & {
  isSettledError: boolean;
  pendingHandleRef: PendingHandleRef;
  onSettled: (settledReadiness: Readonly<SettledFontReadiness>) => void;
};

type RemotionContinueEffectOptions = {
  documentHost: DocumentFontHost | undefined;
  mode: FontHostMode;
  status: FontReadinessState["status"];
  effectiveKey: string;
  pendingHandleRef: PendingHandleRef;
};

function usePreparedFontRequest(
  options: Readonly<UseDocumentFontReadinessOptions>,
): PreparedFontRequest {
  const config = useContext(FontHostContext);
  const documentHost: DocumentFontHost | undefined =
    typeof document === "undefined" ? undefined : document;
  const assets = VideoFontSet.getHostAssets({
    loadBundledLegacyFonts: config.loadBundledLegacyFonts,
  });
  const shouldWaitProduct = Boolean(
    config.waitForProductFonts && options.needsProductFonts,
  );
  const effectiveKey = `${shouldWaitProduct ? "p" : "v"}:${config.loadBundledLegacyFonts ? "b" : "c"}`;
  const isAlreadyLoaded = isHostFontReadinessCached({
    documentHost,
    assets,
    shouldWaitProduct,
  });
  return {
    config,
    documentHost,
    assets,
    shouldWaitProduct,
    effectiveKey,
    isAlreadyLoaded,
  };
}

/**
 * Starts one load and returns its cleanup. A cleared `isActive` flag drops
 * the settlement of a load whose effect was superseded, for example when
 * `needsProductFonts` toggles mid-load.
 */
function _startFontLoad(options: Readonly<StartFontLoadOptions>): () => void {
  const { config, effectiveKey, pendingHandleRef, onSettled } = options;
  let isActive = true;
  void loadHostFonts({
    documentHost: options.documentHost,
    assets: options.assets,
    config,
    shouldWaitProduct: options.shouldWaitProduct,
  }).then(
    () => {
      if (isActive) {
        onSettled({ requestKey: effectiveKey, state: { status: "ready" } });
      }
    },
    (error: unknown) => {
      if (isActive) {
        reportHostFontLoadError({
          error,
          mode: config.mode,
          effectiveKey,
          pendingHandleRef,
          onSettled,
        });
      }
    },
  );
  return () => {
    isActive = false;
  };
}

function useFontLoadEffect(options: Readonly<FontLoadEffectOptions>): void {
  const {
    documentHost,
    assets,
    config,
    effectiveKey,
    isAlreadyLoaded,
    isSettledError,
    shouldWaitProduct,
    pendingHandleRef,
    onSettled,
  } = options;
  useEffect(
    function loadHostFontSet() {
      if (!documentHost || isAlreadyLoaded || isSettledError) {
        return undefined;
      }
      return _startFontLoad({
        documentHost,
        assets,
        config,
        effectiveKey,
        shouldWaitProduct,
        pendingHandleRef,
        onSettled,
      });
    },
    [
      documentHost,
      assets,
      config,
      effectiveKey,
      isAlreadyLoaded,
      isSettledError,
      shouldWaitProduct,
      pendingHandleRef,
      onSettled,
    ],
  );
}
```

Keep `useIsomorphicLayoutEffect` and `useRemotionContinueEffect` exactly as they are today (typed with `RemotionContinueEffectOptions`). The exported hook becomes:

```ts
/**
 * Loads the host's font set into the active document and gates capture or
 * browser presentation until every face is verified and loaded, plus the
 * product's CSS fonts when `needsProductFonts` is set on a host that waits
 * for them.
 *
 * In `remotion` host mode it acquires `delayRender`, continues only after the
 * ready subtree commits, and calls `cancelRender` on failure. In `browser`
 * mode it returns loading, ready, or named error state. A document that
 * already holds the set starts in `ready`.
 */
export function useDocumentFontReadiness(
  options: Readonly<UseDocumentFontReadinessOptions> = {},
): FontReadinessState {
  const prepared = usePreparedFontRequest(options);
  const [settled, setSettled] = useState<SettledFontReadiness>(() => {
    return {
      requestKey: prepared.effectiveKey,
      state: prepared.isAlreadyLoaded
        ? { status: "ready" }
        : { status: "loading" },
    };
  });
  const pendingHandleRef = useRef<PendingFontHandle | undefined>(undefined);
  const currentState = getCurrentFontReadinessState({
    isAlreadyLoaded: prepared.isAlreadyLoaded,
    settled,
    effectiveKey: prepared.effectiveKey,
  });
  useFontLoadEffect({
    ...prepared,
    isSettledError:
      settled.requestKey === prepared.effectiveKey &&
      settled.state.status === "error",
    pendingHandleRef,
    onSettled: setSettled,
  });
  useRemotionContinueEffect({
    documentHost: prepared.documentHost,
    mode: prepared.config.mode,
    status: currentState.status,
    effectiveKey: prepared.effectiveKey,
    pendingHandleRef,
  });
  return currentState;
}
```

Expected size: about 180 lines (`wc -l`). Record it.

- [ ] **Step 6: Update every host call site**

- `StockClip.tsx`, `ThemedStoryFilm.tsx`, `FilmComposition.tsx`: remove the `assets=` and `requestKey=` props from `<FontReadinessGate>`. Keep their closure calls for now (they still feed `revision`, removed in Task 11). `ThemedStoryFilm` and `FilmComposition` keep `needsProductFonts`.
- `TitleStudyClip.tsx`, `MotionLabClip.tsx`, `DemoClip.tsx`: delete the `dependencies` memo, the `useMemo` and closure imports, and render `<FontReadinessGate>` with children only. `MotionLabClip` and `DemoClip` keep `makeStarterVideoThemeSourceFromItemId` only if still used; otherwise drop that import.
- `HelperCardThumbnail.tsx`: the gallery and ambient theme sources only fed the closure. Delete them and their imports (`useContext`, `useMemo`, `DEFAULT_VIDEO_THEME_SOURCE`, `useVideoThemeContext`, `ThemeDrafts`, `GalleryVideoThemeContext`, the closure). The body becomes `<FontReadinessGate><Thumbnail ... /></FontReadinessGate>` with the same `Thumbnail` props.
- `useGatedFilmReadiness.ts`: replace the `useDocumentFontReadiness` call with

  ```ts
  const fontReadiness = useDocumentFontReadiness({
    needsProductFonts: Boolean(
      film.plan && hasProductShotsInStoryboard(film.plan),
    ),
  });
  ```

  and delete `EMPTY_FONT_ASSETS` (P8). Keep `fontDependencies` (it still feeds the acknowledgement until Task 13).
- `HelperPlayer.tsx`: `const readiness = useDocumentFontReadiness();`. Keep `dependencies` for the acknowledgement until Task 13.
- `useStockPreviewFitState.ts`: `const fontReadiness = useDocumentFontReadiness();` and delete `EMPTY_FONT_ASSETS`.
- Delete `src/gallery/MotionGallery/StockFontReadinessGate.tsx`.

- [ ] **Step 7: Run the loading tests to see them pass**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/textMetrics/loading/__tests__/hostFontSet.integration.test.ts src/textMetrics/loading/__tests__/fontReadinessLifecycle.integration.test.ts src/textMetrics/loading/__tests__/fontReadiness.integration.test.ts 2>&1 | tee "$EVIDENCE/task7-green.log" | tail -15
```

Expected: every test passes, including the three new ones, the product-wait toggle, the corrupt-file case, and the kept digest-mismatch, 404, retry, bundled CSS face, Remotion handle and cold-load cases.

- [ ] **Step 8: Host regressions**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/showcase/textFit/__tests__/filmTextFit.integration.test.ts src/showcase/GatedLiveFilm/useGateAcknowledgement/useGateAcknowledgement.test.tsx src/videoThemeEditor/__tests__/fontFitStatus.integration.test.ts`. Expected: pass. Then `pnpm type-check:video-producer` (repository root), exit 0, and `rg -n "assets=|requestKey=" src --glob '*.tsx' | rg FontReadinessGate` prints nothing.

- [ ] **Step 9: Per-task checks, then commit**

```bash
git add -A src/textMetrics/loading src/stock/StockClip.tsx src/storyboard/ThemedStoryFilm.tsx src/Root src/showcase/FilmComposition/FilmComposition.tsx src/showcase/GatedLiveFilm/useGatedFilmReadiness.ts src/gallery
git commit -m "feat(ava-video-producer): load the whole font set on every host" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Stage every font file

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Modify: `scripts/lib/stageSelectedPublicAssets.ts`, `scripts/video/stageAssets.ts`, `scripts/video/preview/preview.ts`, `scripts/video/render/render.ts`, `scripts/showcase/renderFilm.ts`, `scripts/showcase/bundleShowcaseFilms.ts`, `scripts/motion/renderMotionRequests.ts`, `scripts/motion/previewMotionRequests.ts`, `tests/PipelineTestFixtures.ts`
- Test: `scripts/video/__tests__/font-staging-and-fingerprint.integration.test.ts`

- [ ] **Step 1: Add the shared fixture helper**

In `tests/PipelineTestFixtures.ts` add (with `import { fileURLToPath } from "node:url";`):

```ts
const APP_FONTS = fileURLToPath(new URL("../public/fonts", import.meta.url));

async function _copyFontSet(root: string): Promise<void> {
  await fs.cp(APP_FONTS, path.join(root, "public/fonts"), { recursive: true });
}
```

and in the exported object:

```ts
  /** Copies the app's `public/fonts` into `<root>/public/fonts`. */
  copyFontSet: _copyFontSet,
```

- [ ] **Step 2: Write the failing staging tests**

In `font-staging-and-fingerprint.integration.test.ts`, replace "stageAssets copies selected curated fonts into nested family subdirectories" and "stageAssets omits unselected font families from the staged public directory" with test 3 and the digest-mismatch test (import `VideoFontSet` from `../../../src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet`):

```ts
async function _flipFirstByte(file: string): Promise<void> {
  const bytes = await fs.readFile(file);
  bytes[0] = bytes[0] ^ 0xff;
  await fs.writeFile(file, bytes);
}

test("stageAssets stages every font file of the font set for a Classic plan", async () => {
  await _withTempDirectory(async (directory) => {
    const workspace = path.join(directory, "workspace");
    const stageDirectory = path.join(directory, "stage");
    await fs.mkdir(stageDirectory, { recursive: true });
    const { plan } = await _makePlanWorkspace({ root: workspace });
    const publicDir = await stageAssets({
      plan,
      directory: stageDirectory,
      workspace,
      fontRoot: APP_ROOT,
    });
    const staged = (await fs.readdir(publicDir, { recursive: true }))
      .filter((entry) => {
        return entry.endsWith(".woff2");
      })
      .sort();
    const expected = VideoFontSet.assets
      .map((asset) => {
        return path.normalize(asset.publicPath);
      })
      .sort();
    assert.deepEqual(staged, expected);
    assert.equal(staged.length, 15);
  });
});

test("stageAssets refuses a font file whose bytes differ from the font set digest", async () => {
  await _withTempDirectory(async (directory) => {
    const workspace = path.join(directory, "workspace");
    const fontRoot = path.join(directory, "font-root");
    const stageDirectory = path.join(directory, "stage");
    await fs.mkdir(stageDirectory, { recursive: true });
    await PipelineTestFixtures.copyFontSet(fontRoot);
    await _flipFirstByte(path.join(fontRoot, "public/fonts/inter/500.woff2"));
    const { plan } = await _makePlanWorkspace({ root: workspace });
    await assert.rejects(
      stageAssets({ plan, directory: stageDirectory, workspace, fontRoot }),
      /SHA-256 digest mismatch for required font asset inter\/500/,
    );
  });
});
```

In the collision and missing-file tests, delete the `theme: _makeCuratedThemeSnapshot(),` argument (the regexes stay; the first missing asset in sorted order is `controlSymbols/400`).

- [ ] **Step 3: Run them to see them fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/video/__tests__/font-staging-and-fingerprint.integration.test.ts`

Expected: the two new tests FAIL. The Classic plan stages fewer than 15 files, and the corrupted Inter file is never staged, so nothing rejects.

- [ ] **Step 4: Stage the whole set**

In `stageSelectedPublicAssets.ts`: delete the `fontAssets` option, `_deduplicateFontAssets` and the `FontAssetDependency` import, import `VideoFontSet` (`../../src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet`), and in the exported function use:

```ts
  const uniqueMedia = [...new Set(options.mediaAssets)].sort();
  const reservedFontPaths = new Set(VideoFontSet.assets.map(prop("publicPath")));
```

and `promiseMapSequential(VideoFontSet.assets, (fontAsset) => { ... })`. Doc comment: "Stages an isolated public directory holding every file of the shipped font set, each verified against its digest, copied from `fontRoot`, and referenced media copied from `mediaRoot`." Keep the rest of the comment.

Callers:
- `stageAssets.ts`: drop `theme` from `StageAssetsOptions` and the destructure, delete the closure call and import, drop `fontAssets`. Doc: "Stages an isolated public directory with every shipped font file from the producer root and the storyboard's referenced media from `workspace`."
- `preview/preview.ts` and `render/render.ts`: drop `theme` from the `stageAssets` call.
- `renderFilm.ts`, `bundleShowcaseFilms.ts`: drop the `fontAssets` argument, its computation and the `getFontDependenciesFromFilm` import.
- `renderMotionRequests.ts` `_stageStockRequestPublicDirectory`: drop `fontAssets` and the closure import. Its `motionRequest` option is then unused: remove it from the options type and from the call near line 229.
- `previewMotionRequests.ts` `_bundleStockRenderer`: drop `fontAssets` and the closure import. If `requests` is then unused in that helper, remove it from its options and from the call near line 210.

- [ ] **Step 5: Run them to see them pass**

Run the Step 3 command. Expected: every test in the file passes. (Task 9 replaces the old "selected WOFF2" fingerprint test.)

- [ ] **Step 6: Per-task checks, then commit**

Type-check (repository root), lint and format every touched file.

```bash
git add scripts/lib/stageSelectedPublicAssets.ts scripts/video scripts/showcase/renderFilm.ts scripts/showcase/bundleShowcaseFilms.ts scripts/motion tests/PipelineTestFixtures.ts
git commit -m "feat(ava-video-producer): stage every shipped font file for isolated renders" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: The plan fingerprint covers every font file

help-me-pick: implement L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Modify: `scripts/lib/planHelpers/fingerprintFontAssetHelpers.ts`, `scripts/lib/planHelpers/fingerprintPlan.ts`, `scripts/lib/planHelpers/planHelpers.types.ts`, `scripts/video/fingerprintThemedPlan.ts`
- Test: `scripts/video/__tests__/font-staging-and-fingerprint.integration.test.ts`, `scripts/lib/planHelpers/__tests__/preview-proof-matches-current-plan-assets.integration.test.ts`

- [ ] **Step 1: Write tests 4 and 5**

In `font-staging-and-fingerprint.integration.test.ts`, delete "fingerprintPlan invalidates cached preview when a selected WOFF2 changes bytes" and `_copyCuratedFontsInto`, and add:

```ts
test("a font file the plan does not use still invalidates the cached preview", async () => {
  await _withTempDirectory(async (directory) => {
    const { plan, planPath } = await _makePlanWorkspace({ root: directory });
    await PipelineTestFixtures.copyFontSet(directory);
    const initial = await fingerprintPlan({
      root: directory,
      filename: planPath,
      plan,
    });
    const manifest = path.join(directory, "preview.json");
    await fs.writeFile(
      manifest,
      JSON.stringify({ complete: true, fingerprint: initial }),
    );
    await _flipFirstByte(path.join(directory, "public/fonts/inter/500.woff2"));
    const mutated = await fingerprintPlan({
      root: directory,
      filename: planPath,
      plan,
    });
    assert.notDeepEqual(mutated.assets, initial.assets);
    await assert.rejects(
      requireMatchingPreview({ filename: manifest, fingerprint: mutated }),
      /changed/i,
    );
  });
});

test("a missing font file stops a plan with no theme", async () => {
  await _withTempDirectory(async (directory) => {
    const { plan, planPath } = await _makePlanWorkspace({ root: directory });
    await PipelineTestFixtures.copyFontSet(directory);
    await fs.rm(path.join(directory, "public/fonts/inter/500.woff2"));
    await assert.rejects(
      fingerprintPlan({ root: directory, filename: planPath, plan }),
      /Missing required font asset inter\/500 \(fonts\/inter\/500\.woff2\)/,
    );
  });
});
```

In "fingerprintPlan covers built-in theme documents beyond the original three files", add `await PipelineTestFixtures.copyFontSet(directory);` after `_makePlanWorkspace`. Delete `_makeCuratedThemeSnapshot`, `STAGE_BOLD`, `STAGE_MEDIUM` and the `VideoThemeDocument` and `VideoThemeSnapshot` type imports, which nothing uses now. Update the file header: "Integration tests for whole-font-set staging, storyboard media collision guards, missing and corrupt font failures, and byte-level fingerprint invalidation across plans and stock requests."

- [ ] **Step 2: Run them to see them fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/video/__tests__/font-staging-and-fingerprint.integration.test.ts`

Expected: test 4 FAILS (`assets` equal: the Classic plan's closure never hashes Inter) and test 5 FAILS (`Missing expected rejection`: the theme-less tolerance skips the file).

- [ ] **Step 3: Hash the font set**

In `fingerprintFontAssetHelpers.ts`, replace `HashSelectedFontAssetsOptions` and `hashSelectedFontAssetsFromPlan` with:

```ts
type HashFontSetOptions = {
  root: string;
  assertNoSourceSymlinks: (filename: string) => Promise<void>;
};

async function _hashFontSetFile(
  options: Readonly<HashFontSetOptions & { fontAsset: Readonly<FontAssetDependency> }>,
): Promise<string> {
  const { root, fontAsset, assertNoSourceSymlinks } = options;
  try {
    await assertNoSourceSymlinks(path.join(root, "public", fontAsset.publicPath));
    const filename = await getPublicAssetPathFromAsset({
      root,
      asset: fontAsset.publicPath,
    });
    return await getSha256FromFile(filename);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new Error(
        `Missing required font asset ${fontAsset.fontId}/${fontAsset.instanceId} (${fontAsset.publicPath})`,
      );
    }
    throw error;
  }
}

/**
 * Hashes the actual bytes of every file of the shipped font set under
 * `root/public`. A missing file stops every plan with a named error.
 */
export async function hashFontSetFromRoot(
  options: Readonly<HashFontSetOptions>,
): Promise<PlanFingerprint["assets"]> {
  return promiseMapSequential(VideoFontSet.assets, async (fontAsset) => {
    return {
      path: fontAsset.publicPath,
      sha256: await _hashFontSetFile({ ...options, fontAsset }),
    };
  });
}
```

Imports: drop `isDefined`, the closure import and the `Storyboard` and `VideoThemeSnapshot` types; add `VideoFontSet` and `type FontAssetDependency` (`../../../src/videoTheme/typographyDependencies.types`). Header comment: "Helpers for hashing every shipped font file and built-in theme documents into storyboard plan fingerprints."

In `fingerprintPlan.ts`: import `hashFontSetFromRoot` in place of `hashSelectedFontAssetsFromPlan`, call `hashFontSetFromRoot({ root, assertNoSourceSymlinks: _assertNoSourceSymlinks })` in `_hashPlanAssets`, and delete `theme` from `HashPlanAssetsOptions`, `_hashPlanAssets`, `fingerprintPlan` and the `_hashPlanAssets` call. Delete the `VideoThemeSnapshot` import if unused. Doc comments: "Each referenced media asset's and every shipped font file's path and byte hash." and "...every referenced media asset and every shipped font file's actual bytes...". In `planHelpers.types.ts`, delete `theme` from `FingerprintPlanOptions` and its import if unused.

`fingerprintThemedPlan.ts` becomes:

```ts
import { VideoThemeSnapshots } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { fingerprintPlan } from "../lib/planHelpers/fingerprintPlan";
import { ROOT } from "./video.constants";
import type { Storyboard } from "../../src/storyboard/schema/schema";
import type { VideoThemeSnapshot } from "../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { PlanFingerprint } from "../lib/planHelpers/planHelpers.types";

/**
 * The plan fingerprint, which covers every shipped font file, plus the
 * resolved theme hash, so a preview only unlocks a render of the same theme
 * and the same font files.
 */
export async function fingerprintThemedPlan({
  plan,
  filename,
  workspace,
  theme,
}: Readonly<{
  plan: Storyboard;
  filename: string;
  workspace: string;
  theme: VideoThemeSnapshot;
}>): Promise<PlanFingerprint & { themeHash: string }> {
  return {
    ...(await fingerprintPlan({
      root: ROOT,
      filename,
      plan,
      assetRoot: workspace,
    })),
    themeHash: VideoThemeSnapshots.toResolvedTheme({
      snapshot: theme,
      overrideIds: [plan.id],
    }).hash,
  };
}
```

- [ ] **Step 4: Give the preview-proof tests real font files**

In `preview-proof-matches-current-plan-assets.integration.test.ts`, call `await PipelineTestFixtures.copyFontSet(root)` inside `_createPreviewProofFiles` (before it fingerprints) and inside `_withWorkspaceSources` for every root that a test passes as `root:` to `fingerprintPlan`. Do not change `PipelineTestFixtures.temporary`.

- [ ] **Step 5: Run the fingerprint and preview tests**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/video/__tests__/font-staging-and-fingerprint.integration.test.ts scripts/lib/planHelpers/__tests__/preview-proof-matches-current-plan-assets.integration.test.ts
```

Expected: all pass. A "Missing required font asset" failure names a root that still lacks `copyFontSet`.

- [ ] **Step 6: Find other fingerprint callers that build a bare root**

Run: `rg -ln "fingerprintPlan\(|fingerprintThemedPlan\(" scripts tests src --glob '*test*'`. Run each listed test file not already run. Any failing with "Missing required font asset" gets `PipelineTestFixtures.copyFontSet(<root>)`; list each such file in the commit body.

- [ ] **Step 7: Per-task checks, then commit**

```bash
git add scripts/lib/planHelpers scripts/video tests
git commit -m "feat(ava-video-producer): fingerprint every shipped font file in video previews" -m "Changing any font file now invalidates every cached video preview, and fingerprints taken earlier no longer match." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Delivery metadata records one font-set digest

help-me-pick: implement L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Modify: `src/showcase/showcase.types.ts` (`DeliveryThemeMetadata`), `scripts/showcase/getDeliveryThemeFromFilm/getDeliveryThemeFromFilm.ts`, `scripts/showcase/server/handleApiRequest.ts`
- Test: `scripts/showcase/getDeliveryThemeFromFilm/getDeliveryThemeFromFilm.test.ts`, `scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts`

- [ ] **Step 1: Write test 6 and rewrite the closure assertions**

In `getDeliveryThemeFromFilm.test.ts`: import `buildFontSetDigestFromAssets` (`../buildFontSetDigestFromAssets/buildFontSetDigestFromAssets`), `VideoFontSet` and `PipelineTestFixtures` (`../../../tests/PipelineTestFixtures`); delete the closure import. Move the helper film literal of "helper films resolve delivery themeHash under film.helper" into `_makeHelperFilm(theme?: Film["theme"]): Film` and use it there. Add:

```ts
const FONT_SET_DIGEST = buildFontSetDigestFromAssets(VideoFontSet.assets);

function _makeStoryboardFilm(): Film {
  const plan = PipelineTestFixtures.fixture();
  return {
    id: plan.id,
    kind: "storyboard",
    plan,
    source: "apps/ava-video-producer/storyboards/pipeline-test.json",
    frames: 60,
    fps: plan.fps,
    width: plan.width,
    height: plan.height,
    delivery: plan.delivery,
    loop: false,
    showCaptions: false,
  };
}

test("every film records the same font-set digest and no per-film font list", () => {
  [_makeStockFilm(), _makeStoryboardFilm(), _makeHelperFilm()].forEach(
    (film) => {
      const delivery = getDeliveryThemeFromFilm(film);
      assert.equal(delivery.fontSetDigest, FONT_SET_DIGEST, film.id);
      assert.equal("filmFontSignature" in delivery, false, film.id);
      assert.equal("fontInstanceDigests" in delivery, false, film.id);
    },
  );
});
```

Rewrite the first test as "a film without a theme records classic, its hash, and the font-set digest", with expected `{ themeId: "classic", themeHash: <unchanged expression>, fontSetDigest: FONT_SET_DIGEST }`. Rename "delivery records nested preset font changes while keeping If-Match saved file hash independent" to "delivery themeHash stays independent of the saved file's If-Match hash" and keep only `assert.notEqual(created.hash, delivery.themeHash)`. Header comment: "Tests for delivery theme metadata: saved theme, draft marking, the resolved hash, the font-set digest, and `If-Match` independence."

In `stockPreviewDeliveryParity.integration.test.ts`, delete both `assert.equal(browserIdentity.dependencies.filmFontSignature, delivery.filmFontSignature)` assertions (keep the `themeHash` assertions inside `withThemesDirectoryCopy`), and make the header say "`themeHash` matches".

- [ ] **Step 2: Run them to see them fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/showcase/getDeliveryThemeFromFilm/getDeliveryThemeFromFilm.test.ts`

Expected: test 6 and the rewritten first test FAIL (`fontSetDigest` is undefined; `filmFontSignature` is present).

- [ ] **Step 3: Implement**

`showcase.types.ts`:

```ts
/** Delivery metadata for the theme of a film and the font set it rendered with. */
export type DeliveryThemeMetadata = {
  themeId: string;
  themeHash: string;
  themeDraft?: true;
  /** One SHA-256 over every shipped font file's digests, the same for every film. */
  fontSetDigest: string;
};
```

Delete the `FontInstanceDigest` import if nothing else in the file uses it.

`getDeliveryThemeFromFilm.ts`: delete the closure import and `dependencies`; import `buildFontSetDigestFromAssets` and `VideoFontSet`; return

```ts
  return {
    themeId: _savedThemeId(film.theme),
    themeHash: resolved.hash,
    ...(hasDraft ? { themeDraft: true as const } : {}),
    fontSetDigest: buildFontSetDigestFromAssets(VideoFontSet.assets),
  };
```

Doc comment: "The theme and font set an export rendered with, for its `delivery.json`: the saved theme it started from, the top-level resolved hash (which matches the hash the live player acknowledged for the same draft), optional `themeDraft: true`, and `fontSetDigest`, one digest of every shipped font file. Staging verifies the same digests against the bytes it copies."

`handleApiRequest.ts` `_startExport`: delete `fontDependencies` and the closure import; the key becomes

```ts
  const key =
    fingerprint?.configurationHash ??
    JSON.stringify({ generation: context.getGeneration(), film });
```

- [ ] **Step 4: Run them to see them pass**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/showcase/getDeliveryThemeFromFilm/getDeliveryThemeFromFilm.test.ts scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts
```

Expected: all pass.

- [ ] **Step 5: Per-task checks, then commit**

```bash
git add src/showcase/showcase.types.ts scripts/showcase
git commit -m "feat(ava-video-producer): record one font-set digest in delivery metadata" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Remove the fit report signature and `revision`, and the signature cache

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

This is a type-driven removal. The tree must type-check at the end; the conversion gate (Task 17) proves no fit result changed.

**Files:** the textFit modules, hosts and callers in the Files table rows for Task 11, plus the tests named below. Delete `src/showcase/textFit/getCachedStockFontSignature.ts`.

- [ ] **Step 1: Write the test change first**

In `src/showcase/textFit/__tests__/filmTextFit.integration.test.ts`, add to "getStockRequestTextFitReport normalizes omitted stock input identically for fit layout and font signature" (renamed "...identically for fit layout") an assertion that the film-level report carries neither field:

```ts
  assert.equal("filmFontSignature" in omittedInputReport, false);
  assert.equal("revision" in omittedInputReport, false);
```

and delete its signature equality assertion. Delete "getStoryboardTextFitReport hashes filmFontSignature using the supplied overrideIds scope" and the `getFontDependenciesFromFilm` import. Remove the `revision:` arguments at the "rev-live" and "cont-1" calls.

- [ ] **Step 2: Run it to see it fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/showcase/textFit/__tests__/filmTextFit.integration.test.ts`. Expected: the renamed test FAILS (`filmFontSignature` is present).

- [ ] **Step 3: Remove the fields and options**

- `filmTextFit.types.ts`: delete `revision` and `filmFontSignature` from `FilmTextFitReport`, and `revision` from `StockRequestTextFitOptions`, `StoryboardTextFitOptions` and `FilmTextFitOptions`.
- `getFilmTextFitReport.ts`:

  ```ts
  import { getStockRequestTextFitReport } from "./getStockRequestTextFitReport";
  import { getStoryboardTextFitReport } from "./getStoryboardTextFitReport";
  import type {
    FilmTextFitOptions,
    FilmTextFitReport,
  } from "./filmTextFit.types";

  /**
   * Computes the unified pure themed text-fit report for any showcase `Film`
   * using the same themed plan, resolved scopes, normalized stock props and
   * canvas as playback and export rendering.
   */
  export function getFilmTextFitReport(
    options: Readonly<FilmTextFitOptions>,
  ): FilmTextFitReport {
    const { film, frameCoverage } = options;
    if (film.kind === "stock") {
      return getStockRequestTextFitReport({
        request: film,
        theme: film.theme,
        frameCoverage,
        item: film.id,
        overrideIds: [film.id],
      });
    }
    if (film.kind === "storyboard" && film.plan) {
      return getStoryboardTextFitReport({
        plan: film.plan,
        theme: film.theme,
        frameCoverage,
        showCaptions: film.showCaptions,
        item: film.id,
        overrideIds: [film.id],
      });
    }
    return {
      frameCoverage: frameCoverage ?? "sampled",
      ok: true,
      item: film.id,
      captionBand: 0,
      captions: [],
      layouts: {},
      issues: [],
    };
  }
  ```

- `getStockRequestTextFitReport.ts`: delete `FontSignatureOptions`, `_getFilmFontSignature` and the imports of `propEq`, the closure and `getCachedStockFontSignature`; drop `revision` from the destructure, from the `evaluateStockRequestTextFit` call and from the returned report; drop `filmFontSignature` from the report.
- `evaluateStockRequestTextFit.ts`: delete `normalizedRequest` and `fontSlots` from `StockFitEvaluation`, `revision` from `EvaluateStockRequestOptions` and `ParsedStockSlotsOptions` and from both destructures. In `_evaluateParsedStockSlots` call `getStockFitFromParsedRequest({ request: normalizedRequest, outerSource, revision: "0", frameCoverage })` (the literal is transitional, P2), take only `report`, and return `{ layouts, issues }`. Delete the `TextSlot` import if unused.
- `continuityTextFitHelpers.ts`: delete `revision` from both option types, the destructure and every pass-through.
- `getStoryboardTextFitReport.ts`: delete `revision` from `ShotEvaluationOptions`, `EvaluatePlanShotsOptions`, `_evaluateShot`, the exported destructure, `_evaluatePlanShots` call and the report; in `_prepareThemedPlanContext` delete the closure call and `filmFontSignature` (return `{ themedPlan, planSource }`); delete the closure import.
- Delete `src/showcase/textFit/getCachedStockFontSignature.ts`, and in `src/videoThemeEditor/catalogFitReport/__tests__/catalogRevisionCache.integration.test.ts` delete "font signatures are reused only for matching slot identities and sources" and its import.
- Hosts: `StockClip.tsx` (delete `dependencies`, the closure import and `revision`), `ThemedStoryFilm.tsx` (delete `nextDependencies` and the closure import; the memo returns `themedPlan` only), `FilmComposition.tsx` (the memo just runs `assertTextFitReport(getFilmTextFitReport({ film }))`; delete the closure import), `useGatedFilmReadiness.ts` (`getFilmTextFitReport({ film: effectiveFilm })`, drop `requestKey` and the signature from that memo's dependencies; keep `fontDependencies` for Task 13), `useStockPreviewFitState.ts` (`_getCachedStockFitReport` loses its `requestKey` option and the `revision` argument; update its call).
- Callers that pass `revision`: delete the argument in `scripts/video/validate.ts` (and its `revision` option and default), `scripts/video/runVideoCommand.ts`, `scripts/video/preview/preview.ts`, `scripts/video/render/render.ts`, `scripts/video/render/runPictureRender.ts` (and its `revision` option), `scripts/showcase/renderFilm.ts`, `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts` (two calls), `scripts/showcase/server/handleApiRequest.ts` (delete the `revision` constant), `scripts/MotionRequests/MotionRequests.ts`, `scripts/motion/previewMotionRequests.ts`, `scripts/motion/renderMotionRequests.ts`, `scripts/textFit/comparePaintMeasured.mts`, `PreviewDialogContent.tsx` ("proposed-fix-check"), `catalogFixtureHelpers.ts` (the `getStockRequestTextFitReport` call only; the catalog's own `revision` stays).
- Tests that pass `revision` to film-level reports: `studioFontAdmission.integration.test.ts`, `proposedFitFixes.integration.test.ts` (three calls), `fontPickerAndMessages.integration.test.ts` (the "avandar-inter" call), `themedTextPreflight.integration.test.ts` ("rev-1" twice, "rev-stock"). In `themedTextPreflight`, also delete "showcase server computes filmFontSignature matching getFontDependenciesFromFilm" and the closure import. In `ownBoxStockTextFit.integration.test.tsx`, delete `assert.notEqual(published.filmFontSignature, "");`.

Leave `makeCatalogFitFixturesFromContracts` callers alone: the catalog keeps its revision.

- [ ] **Step 4: Type-check until clean, then run the tests**

Run `pnpm type-check:video-producer` (repository root) and fix every remaining `revision` or `filmFontSignature` error on a fit report by deleting the argument or field. Then:

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/showcase/textFit/__tests__/filmTextFit.integration.test.ts src/showcase/textFit/__tests__/stageAttribution.integration.test.ts scripts/video/__tests__/themedTextPreflight.integration.test.ts src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx src/stock/textFit/getStockFitFromParsedRequest.test.ts src/videoThemeEditor/catalogFitReport/__tests__/catalogRevisionCache.integration.test.ts src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts src/videoThemeEditor/__tests__/proposedFitFixes.integration.test.ts src/videoThemeEditor/__tests__/fontPickerAndMessages.integration.test.ts src/videoThemeEditor/__tests__/nestedOverrideFontChange.integration.test.ts
```

Expected: all pass, including the renamed test.

- [ ] **Step 5: Confirm what is left**

Run: `rg -n "filmFontSignature" src/showcase/textFit scripts/video scripts/showcase/renderFilm.ts scripts/showcase/ShowcaseFilms src/stock`. Expected: no output.

- [ ] **Step 6: Per-task checks, then commit**

```bash
git add -A src scripts
git commit -m "refactor(ava-video-producer): drop the signature and revision from film fit reports" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Remove the expected typography signature input

help-me-pick: implement L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** `src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.ts`, `.test.ts`, `src/videoTheme/makeSnapshotFromThemeRequest.ts`, `scripts/videoTheme/loadVideoThemeSnapshot/loadVideoThemeSnapshot.ts`, `src/showcase/showcase.types.ts` (`FilmThemeOption`), `scripts/showcase/ShowcaseFilms/ShowcaseFilmOptions.ts`, `src/showcase/FilmThemeMessages/filmThemeMessageSchemas.ts` (`snapshotSchema`), and tests in `filmTextFit.integration.test.ts`, `compositionThemeRegressions.integration.test.ts`, `fontPickerAndMessages.integration.test.ts`.

- [ ] **Step 1: Write the rejection tests (P12)**

In `filmTextFit.integration.test.ts`, replace "ShowcaseFilms.load accepts matching theme.expectedTypographySignature at the effective root scope" and "ShowcaseFilms.load rejects a stale theme.expectedTypographySignature at the effective root scope" with:

```ts
test("ShowcaseFilms.load rejects a theme option that still sends expectedTypographySignature", async () => {
  const baseline = await ShowcaseFilms.load({ id: "stock-decision-fork" });
  const matching = VideoThemeSnapshots.toResolvedTheme({
    snapshot: baseline.theme,
    overrideIds: ["stock-decision-fork"],
  }).typographySignature;
  await assert.rejects(
    ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: {
        theme: { id: "classic", expectedTypographySignature: matching },
      },
    }),
  );
});
```

It sends the matching signature, which the start revision accepts, so the test is red for the right reason: the field is still part of the request schema.

In `fontPickerAndMessages.integration.test.ts`, replace "FilmThemeMessages.parseVideoThemeSnapshot preserves optional expectedTypographySignature" with:

```ts
test("FilmThemeMessages.parseVideoThemeSnapshot rejects the removed expectedTypographySignature field", () => {
  assert.throws(() => {
    FilmThemeMessages.parseVideoThemeSnapshot({
      themeId: "classic",
      documents: [],
      patches: [],
      expectedTypographySignature: "sig-123",
    });
  });
});
```

Keep each file's existing imports for `ShowcaseFilms` and `FilmThemeMessages`.

- [ ] **Step 2: Run them to see them fail**

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/showcase/textFit/__tests__/filmTextFit.integration.test.ts src/videoThemeEditor/__tests__/fontPickerAndMessages.integration.test.ts`. Expected: both new tests FAIL (`Missing expected rejection` and `Missing expected exception`): the schemas still accept the field.

- [ ] **Step 3: Remove the input**

- `VideoThemeSnapshots.ts`: delete `expectedTypographySignature` from `VideoThemeSnapshot` (and its comment), `FromLibraryOptions`, `_fromLibrary`, `AddPatchesOptions`, `_addPatches` (which becomes `if (patches.length === 0) { return snapshot; }` and returns `{ themeId, documents, patches: [...snapshot.patches, ...patches] }`) and `_toResolvedTheme`. Delete `_assertExpectedSignature` and the `VideoThemeError` import if unused. Rewrite the doc comments: `addPatches` "A snapshot with more draft patches applied after its own." and `toResolvedTheme` "The resolved theme of one item rendered from a snapshot. An undefined snapshot resolves `classic`." Keep `ResolvedVideoTheme.typographySignature` untouched (M3-D9).
- `makeSnapshotFromThemeRequest.ts`, `loadVideoThemeSnapshot.ts`: delete the option and its pass-through.
- `showcase.types.ts` `FilmThemeOption`: delete the field.
- `ShowcaseFilmOptions.ts`: delete the schema line.
- `filmThemeMessageSchemas.ts` `snapshotSchema`: delete the line.
- Tests: in `VideoThemeSnapshots.test.ts` delete "a matching expected typography signature resolves without error", "a stale expected typography signature throws a reload diagnostic", "adding a font-changing patch clears an inherited expected typography signature" and "addPatches enforces an explicit replacement expected typography signature", and rename "older snapshots without an expected typography signature resolve legacy font ids" to "an older snapshot resolves legacy font ids". In `compositionThemeRegressions.integration.test.ts` delete "snapshot with expectedTypographySignature enables export without deadlocking" and any import only it used.

- [ ] **Step 4: Run them to see them pass**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/showcase/textFit/__tests__/filmTextFit.integration.test.ts src/videoThemeEditor/__tests__/fontPickerAndMessages.integration.test.ts src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.test.ts src/videoThemeEditor/__tests__/compositionThemeRegressions.integration.test.ts scripts/showcase/getDeliveryThemeFromFilm/getDeliveryThemeFromFilm.test.ts
```

Expected: all pass. Then `rg -n expectedTypographySignature src scripts tests` prints nothing and the type check passes.

- [ ] **Step 5: Per-task checks, then commit**

```bash
git add -A src scripts
git commit -m "refactor(ava-video-producer): remove the expected typography signature input" -m "A request that still sends theme.expectedTypographySignature now fails schema validation." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: The preview acknowledgement without a signature

help-me-pick: implement L2 (hours=2 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** the protocol, export state, composition viewer, gate acknowledgement, helper player and stock preview files in the Files table rows for Task 13, and the editor tests.

- [ ] **Step 1: Guard test 9 first**

In `useGateAcknowledgement.test.tsx`, add (it passes at this revision):

```ts
test("posts the ready acknowledgement echoing the request key when fit passes and fonts are ready", async (context) => {
  const { root, post } = _mountGate(context);
  await act(() => {
    root.render(
      <GateHarness
        filmId="helper-film"
        themeHash="hash-1"
        requestKey="request-1"
        filmFontSignature="helper-faces"
        fitOk
        fitIssues={[]}
        fontStatus="ready"
        shouldPostToParent
      />,
    );
  });
  assert.equal(post.mock.callCount(), 1);
  assert.deepEqual(
    {
      ...(post.mock.calls[0].arguments[0] as Record<string, unknown>),
      filmFontSignature: undefined,
    },
    {
      type: "film-theme",
      id: "helper-film",
      hash: "hash-1",
      requestKey: "request-1",
      fitOk: true,
      fontsReady: true,
      filmFontSignature: undefined,
    },
  );
});

test("posts font-load-failed echoing the request key when fonts fail", async (context) => {
  const { root, post } = _mountGate(context);
  await act(() => {
    root.render(
      <GateHarness
        filmId="helper-film"
        themeHash="hash-1"
        requestKey="request-1"
        filmFontSignature="helper-faces"
        fitOk
        fitIssues={[]}
        fontStatus="error"
        shouldPostToParent
      />,
    );
  });
  const message = post.mock.calls[0].arguments[0] as Record<string, unknown>;
  assert.equal(message.type, "film-theme-error");
  assert.equal(message.requestKey, "request-1");
  assert.deepEqual(message.issues, [{ path: "", message: "font-load-failed" }]);
});
```

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/showcase/GatedLiveFilm/useGateAcknowledgement/useGateAcknowledgement.test.tsx`. Expected: all pass (guard). These are the two messages `HelperPlayer` builds by hand today.

- [ ] **Step 2: Remove the field from the protocol and the export state**

- `filmThemeMessageSchemas.ts`: delete `filmFontSignature` from both acknowledgement shapes, then `signatureSchema` and `MAX_SIGNATURE_LENGTH`.
- `FilmThemeMessages.ts`: delete `filmFontSignature` from `ReadyAcknowledgementOptions`, `FitErrorOptions`, `FontLoadErrorOptions` and the three builders' messages.
- `ThemeExportState.ts`: delete `filmFontSignature` from `ThemeAcknowledgement`, `expectedFilmFontSignature` from `ThemeExportStateInput`, and `shared` from `_receiveThemeAcknowledgement` (with the `filmFontSignature` destructure). `_matchesExpectedReadiness` becomes:

  ```ts
  function _matchesExpectedReadiness(
    input: Readonly<ThemeExportStateInput>,
  ): boolean {
    const { acknowledgement, expectedHash } = input;
    return (
      acknowledgement !== undefined &&
      _isForExpectedRequest(input) &&
      acknowledgement.hash === expectedHash &&
      acknowledgement.fontsReady !== false &&
      (!input.requireStrictReadiness ||
        (acknowledgement.fitOk === true && acknowledgement.fontsReady === true))
    );
  }
  ```

- `useCompositionTheme.types.ts`: delete `filmFontSignature` from `DraftRevisionIdentity`.
- `makeCompositionThemeStateFromReplies.ts`: delete it from `acknowledgedIdentity`, `expectedFilmFontSignature` from the options and from the `getThemeExportState` call.
- `receiveCompositionPlayerReply.ts`: strict readiness becomes `typeof hash === "string" && hash.length > 0 && fitOk === true && fontsReady === true && ...` (delete the two signature lines); delete the signature from the identity it builds and from `lastValidRevision`; the valid-revision check keeps only `acknowledgement.hash === current.currentRevision.themeHash`.
- `usePlayerReplies.ts`: delete the signature comparisons in `sameRevision` and `hasRevisionDrift`.
- `useCompositionTheme.ts`: delete `expectedFilmFontSignature` from `Options`, the destructure, `currentRevision` and the state call.
- `CompositionSettings.tsx`: delete the `data-acknowledged-font-signature` attribute.

- [ ] **Step 3: Remove it from the players and the stock preview**

- `useGateAcknowledgement.ts`: delete `filmFontSignature` from the options type, the builder, the memo and every key (`fit-error:${requestKey ?? ""}:${themeHash ?? ""}`, and the same shape for `font-error:` and `ready:`).
- `useGatedFilmReadiness.ts`: delete `fontDependencies`, `getFontDependenciesFromFilm` and the `FontDependencies` type import; `useGatedFilmReports` returns `{ effectiveFilm, fitReport }`; `validKey` becomes `${requestKey ?? ""}:${themeHash ?? ""}:${previewFrames}:${captions}`; drop the signature from the acknowledgement call.
- `HelperPlayer.tsx`: delete `HelperAckOptions`, `_buildHelperAcknowledgement`, `useHelperThemeAcknowledgement` and the closure, `FilmThemeMessages`, `useEffect`, `useMemo` and `useRef` imports. The body becomes:

  ```tsx
  const EMPTY_FIT_ISSUES: FilmTextFitIssue[] = [];

  /**
   * The live player for a helper preview: a looping Remotion player with
   * frame controls, autoplaying unless the viewer prefers reduced motion. It
   * acknowledges posted themes through the shared gate acknowledgement once
   * the host's font set is ready. Helpers have no text fit check.
   */
  export function HelperPlayer({ film }: Readonly<Props>): ReactNode {
    const { theme, themeHash, requestKey } = useHelperFilmTheme(film);
    const readiness = useDocumentFontReadiness();
    useGateAcknowledgement({
      filmId: film.id,
      themeHash,
      requestKey,
      fitOk: true,
      fitIssues: EMPTY_FIT_ISSUES,
      fontStatus: readiness.status,
      shouldPostToParent: true,
    });
    return (
      <div className="liveFilm">
        <HelperPlayerStage film={film} theme={theme} readiness={readiness} />
      </div>
    );
  }
  ```

  Imports: `type ReactNode` from react, `useGateAcknowledgement` from `../../../showcase/GatedLiveFilm/useGateAcknowledgement/useGateAcknowledgement`, `useDocumentFontReadiness`, `HelperPlayerStage`, `useHelperFilmTheme`, and the types `Film` and `FilmTextFitIssue` (`../../../showcase/textFit/filmTextFit.types`).
- `getStockPreviewFitIdentityFromSnapshot.ts`: delete `dependencies`, the closure import and the `FontDependencies` import. Doc comment: "Resolves a stock preview's outer film scope (`stock-<presetId>`) so client fit checks and `themeHash` match server export delivery (`ShowcaseFilms.load` + `getDeliveryThemeFromFilm`)."
- `useStockPreviewFitState.ts`: delete `filmFontSignature` from `StockPreviewFitState` and the return, `dependencies` from `StockFitContext` and `useStockFitContext`, and the `FontDependencies` import.
- `PreviewDialogContent.tsx`: delete the `data-acknowledged-font-signature` entry.

- [ ] **Step 4: Rewrite the tests**

- `useGateAcknowledgement.test.tsx`: delete every `filmFontSignature` option (the existing `ERROR_CASES` test and both Step 1 tests). In the ready test, compare the message directly against `{ type: "film-theme", id: "helper-film", hash: "hash-1", requestKey: "request-1", fitOk: true, fontsReady: true }` without the spread.
- `nestedOverrideFontChange.integration.test.ts`: delete the `filmFontSignature: "nested-override",` line.
- `fontFitStatus.integration.test.ts`: delete `filmFontSignature` from `REV_A`, `REV_B`, `REV_B_FIXED` and `_makeReadyAcknowledgement`, and every `expectedFilmFontSignature`. Rename "download stays disabled until revision, hash, signature, fit, and fonts all match" to "download stays disabled until request key, hash, fit, and fonts all match" and delete its `wrongSig` case. Delete any remaining signature fields.
- `fontFitRegressions.integration.test.ts`: delete `expectedFilmFontSignature` from `BASE_EXPORT_INPUT`, `filmFontSignature` from `REV_A1`, `REV_B`, `REV_A2` and the acknowledgements, and delete "ThemeExportState keeps download pending when nested font signature differs" (new test 7 replaces it).
- `compositionThemeRegressions.integration.test.ts`: delete `filmFontSignature` from `AcknowledgedRepliesOptions`, `_makeAcknowledgedReplies` and its callers.
- `fontPickerAndMessages.integration.test.ts`: delete `filmFontSignature` from the ready acknowledgement in "FilmThemeMessages.isFilmThemeAcknowledgement accepts matching ready acknowledgements and rejects mismatched ids"; rename "ThemeExportState strict readiness requires requestKey, hash, font signature, fitOk, and fontsReady" to "ThemeExportState strict readiness requires requestKey, hash, fitOk, and fontsReady", delete its `expectedFilmFontSignature`, signature field and the stale-signature case.

- [ ] **Step 5: Run the protocol and editor tests**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/showcase/GatedLiveFilm/useGateAcknowledgement/useGateAcknowledgement.test.tsx src/videoThemeEditor/__tests__/fontFitStatus.integration.test.ts src/videoThemeEditor/__tests__/fontFitRegressions.integration.test.ts src/videoThemeEditor/__tests__/compositionThemeRegressions.integration.test.ts src/videoThemeEditor/__tests__/fontPickerAndMessages.integration.test.ts src/videoThemeEditor/__tests__/nestedOverrideFontChange.integration.test.ts src/continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState.test.ts scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts src/textMetrics/loading/__tests__/hostFontSet.integration.test.ts
```

Expected: all pass. The stale-export cases still hold: A to B to A needs a fresh reply, a late A success does not unblock B, download stays disabled until everything matches.

- [ ] **Step 6: Type-check and confirm**

`pnpm type-check:video-producer` (repository root), exit 0. `rg -n "filmFontSignature|expectedFilmFontSignature|_buildHelperAcknowledgement|useHelperThemeAcknowledgement" src scripts` prints only `src/showcase/fontDependencies/` and `src/showcase/__tests__/filmFontDependencies*` lines.

- [ ] **Step 7: Per-task checks, then commit**

```bash
git add -A src scripts
git commit -m "refactor(ava-video-producer): acknowledge previews without a film font signature" -m "The helper player now posts through the shared gate acknowledgement." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: Delete the closure and what only served it

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** delete `src/showcase/fontDependencies/**`, `src/showcase/__tests__/filmFontDependencies.integration.test.ts`, `src/showcase/__tests__/filmFontDependencies.fixtures.ts`; modify `src/showcase/textFit/__tests__/filmTextFit.fixtures.ts`, `filmTextFit.integration.test.ts`, `fontReadinessLifecycle.integration.test.ts`, `src/videoTheme/VideoThemeHashes/typographyDependencyHelpers.ts`, `src/videoTheme/typographyDependencies.types.ts`, `src/stock/textFit/getStockFitFromParsedRequest.ts`, `.test.ts`, `src/showcase/textFit/evaluateStockRequestTextFit.ts`.

- [ ] **Step 1: Record the theme hashes (P15)**

Create the ignored scratch file `.temp/theme-hash-guard.ts`:

```ts
import { BUILT_IN_VIDEO_THEMES } from "../src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

const rows = [...BUILT_IN_VIDEO_THEMES.keys()].sort().flatMap((themeId) => {
  return [[], ["decision-fork"], ["demo"], ["title-study"]].map((overrideIds) => {
    const resolved = VideoThemeSnapshots.toResolvedTheme({
      snapshot: { themeId, documents: [], patches: [] },
      overrideIds,
    });
    return `${themeId} ${overrideIds.join(",") || "-"} ${resolved.hash} ${resolved.typographySignature}`;
  });
});
console.log(rows.join("\n"));
```

Run: `node --import tsx --import ./scripts/yaml/registerYaml.ts .temp/theme-hash-guard.ts > "$EVIDENCE/theme-hashes-before.txt"; wc -l "$EVIDENCE/theme-hashes-before.txt"`. Expected: one line per theme and scope.

- [ ] **Step 2: Move the fixtures the fit tests still use**

Move `ANCHOR`, `FONT_WEIGHTS`, `CONTINUITY_SHOT`, `makeThemePatch` and `makeContinuityNestedFilm` from `src/showcase/__tests__/filmFontDependencies.fixtures.ts` into `src/showcase/textFit/__tests__/filmTextFit.fixtures.ts` verbatim (adjust the relative import paths by one level: `../../../stock/...`, `../../../videoTheme/...`, `../../showcase.types`). In `filmTextFit.integration.test.ts`, import them from `./filmTextFit.fixtures`. Check `wc -l` stays under 400.

- [ ] **Step 3: Delete the closure and its tests**

```bash
git rm -r src/showcase/fontDependencies src/showcase/__tests__/filmFontDependencies.integration.test.ts src/showcase/__tests__/filmFontDependencies.fixtures.ts
```

In `fontReadinessLifecycle.integration.test.ts`, delete "Demo fixed composition collects derived appBody semibold and bold weights" and the imports only it used (`prop`, the closure, `VideoThemeSnapshots`). Update the file header to drop "`Demo` derived `appBody` weights".

- [ ] **Step 4: Trim the typography helpers**

In `typographyDependencyHelpers.ts`:
- Delete `makeFontDependenciesFromCollected` and the imports only it used (`VideoThemeHashes`, `compareFontAssets`, `compareFontDigests`, `makeDigestFromFontAsset`, `FontDependencies`, `FontAssetDependency`).
- Rename `getFontDependenciesFromTypeStyle` to the private `_getRoleBindingFromTypeStyle`, returning `FontRoleBinding`. `_getClassicRoleDependencies` becomes `_getClassicRoleBinding` returning only the binding (it still calls `makeAssetFromBundledFont` for `assetSha256` and `instanceId`). `_getCuratedRoleDependencies` becomes `_getCuratedRoleBinding` returning only the binding (it still uses `fallbacks.digests`). Delete `RoleDependencyResult` and the `makeAssetFromCuratedInstance` import.
- `getRoleDependenciesFromResolvedTiers` calls `_getRoleBindingFromTypeStyle(...)` directly (no `.binding`).
- Header: "Shared helpers that map resolved type styles and theme tiers into canonical typography bindings for hashing into `ResolvedVideoTheme`."

In `typographyDependencies.types.ts`, delete `FontDependencies` and make the header "Mutable domain types describing scoped typography bindings and local font assets derived from resolved video themes." Keep `FontAssetDependency`, `FontRoleBinding`, `FontInstanceDigest` and `TextRenderingFeatures`.

- [ ] **Step 5: Simplify the stock fit entry point**

First change its test (`getStockFitFromParsedRequest.test.ts`): delete `revision: "one"` from `options` and the `revision: "two"` argument, and replace `assert.equal(repeated.report.revision, "two");` with `assert.equal(repeated.report, all.report);` (a cache hit returns the cached report itself). Run it: it FAILS (a hit returns a restamped copy).

Then replace the module body:

```ts
import { getRenderedTextFitReport } from "./getRenderedTextFitReport/getRenderedTextFitReport";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { StockRequest } from "../contracts/StockContract.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitFrameCoverage } from "./getRenderedTextFitReport/getRenderedTextFitReport";

type Options = {
  request: StockRequest;
  outerSource: VideoThemeSource;
  frameCoverage?: TextFitFrameCoverage;
};

type Fit = { report: TextFitReport };
type CacheEntry = { key: string; fit: Fit };

const LAST_RENDER = new WeakMap<
  VideoThemeSource,
  Partial<Record<TextFitFrameCoverage, CacheEntry>>
>();
```

Keep `buildRenderedFitCacheKey` as is, and:

```ts
function _getRenderedFit({
  request,
  outerSource,
  frameCoverage,
}: Readonly<Options>): Fit {
  const key = buildRenderedFitCacheKey({ request, frameCoverage });
  const coverage = frameCoverage ?? "sampled";
  const entries = LAST_RENDER.get(outerSource) ?? {};
  const cached = entries[coverage];
  if (cached?.key === key) {
    return cached.fit;
  }
  const fit = {
    report: getRenderedTextFitReport({ request, outerSource, frameCoverage }),
  };
  entries[coverage] = { key, fit };
  LAST_RENDER.set(outerSource, entries);
  return fit;
}

/** Evaluates stock text fit by rendering the graphic at the covered frames. */
export function getStockFitFromParsedRequest(options: Readonly<Options>): Fit {
  return _getRenderedFit(options);
}
```

In `evaluateStockRequestTextFit.ts`, delete the transitional `revision: "0",` line (P2).

- [ ] **Step 6: Run the affected tests and the theme-hash guard**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/stock/textFit/getStockFitFromParsedRequest.test.ts src/showcase/textFit/__tests__/filmTextFit.integration.test.ts src/textMetrics/loading/__tests__/fontReadinessLifecycle.integration.test.ts src/videoTheme/VideoThemeHashes/VideoThemeHashes.test.ts src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots.test.ts src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx
node --import tsx --import ./scripts/yaml/registerYaml.ts .temp/theme-hash-guard.ts > "$EVIDENCE/theme-hashes-after.txt"; diff "$EVIDENCE/theme-hashes-before.txt" "$EVIDENCE/theme-hashes-after.txt" && echo "theme hashes unchanged"; rm -f .temp/theme-hash-guard.ts
```

Expected: all tests pass and `theme hashes unchanged`.

- [ ] **Step 7: Occurrence check (source and scripts)**

```bash
rg -n filmFontSignature src scripts tests --glob '!e2e/**'
rg -n "fontDependencies/|getFontDependenciesFrom|expectedFilmFontSignature|expectedTypographySignature|getCachedStockFontSignature|StockFontReadinessGate|createFontLoadSequence" src scripts tests --glob '!e2e/**'
rg -n "makeFontDependenciesFromCollected|\bFontDependencies\b|fontInstanceDigests|hashSelectedFontAssetsFromPlan|useLatestFontLoadInputs|getEffectiveHostFontAssets|FontLoadSequence|fontSlots|normalizedRequest" src scripts tests --glob '!e2e/**'
```

Expected: no output from any of the three. Then `pnpm type-check:video-producer` (repository root), exit 0.

- [ ] **Step 8: Per-task checks, then commit**

```bash
git add -A src
git commit -m "refactor(ava-video-producer): delete the per-film font closure" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 15: End-to-end flow update and design-token specs

help-me-pick: agents-following-long-procedures L2 (hours=1.5 cause=known material=familiar stakes=none verified=no)

High-risk: no

**Files:** `tests/e2e/design-tokens/runFontDraftFlow.ts`, `tests/e2e/design-tokens/DesignTokenDownloads.ts`, and `playwright.motion.config.ts` only if Step 1 requires it.

- [ ] **Step 1: Check that the design-token specs are discoverable**

```bash
pnpm exec playwright test --config playwright.motion.config.ts --list tests/e2e/design-tokens/design-tokens.fit.spec.ts tests/e2e/design-tokens/design-tokens.editing.spec.ts 2>&1 | tail -5
```

If it lists the tests, change nothing. If it reports no tests (the config's `testMatch` still names the deleted `design-tokens.spec.ts`), replace that entry with `"design-tokens.fit.spec.ts", "design-tokens.editing.spec.ts",`, rerun the listing, and record this one-line change outside M3's files for the final report.

- [ ] **Step 2: Update the delivery assertions**

In `DesignTokenDownloads.ts`:
- `DeliveryCheckResult` becomes `{ themeId: string; themeHash: string; themeDraft?: true; fontSetDigest: string }`.
- The eval script line becomes `'assertTextFitReport(getFilmTextFitReport({ film }));'`.
- `_assertDeliveryMatchesAcknowledgedDraft` drops `acknowledgedFontSignature` from its options and asserts:

  ```ts
  expect(delivery.themeDraft).toBe(true);
  expect(delivery.themeHash).toBe(options.acknowledgedHash);
  expect(delivery.fontSetDigest).toMatch(/^[0-9a-f]{64}$/);
  ```

- Delete the `propEq` import if unused.

- [ ] **Step 3: Read only the hash, and add the loaded-face check (P16)**

In `runFontDraftFlow.ts`, delete `acknowledgedFontSignature` (its read, its assertion and its argument). Add:

```ts
const CURATED_FACES = [
  ...["400", "500", "600", "700"].flatMap((weight) => {
    return [
      `Avandar Grove|${weight}`,
      `Avandar Screen|${weight}`,
      `Avandar Circuit|${weight}`,
    ];
  }),
  "Avandar Symbols|400",
  "Avandar Control Symbols|400",
].sort();

async function _listLoadedPlayerFaces(page: Page): Promise<string[]> {
  const handle = await page.locator("iframe").first().elementHandle();
  const frame = await handle?.contentFrame();
  if (!frame) {
    throw new Error("Expected the live player iframe");
  }
  return frame.evaluate(() => {
    return [...document.fonts]
      .filter((face) => {
        return face.status === "loaded";
      })
      .map((face) => {
        return `${face.family.replace(/^['"]|['"]$/g, "")}|${face.weight}`;
      });
  });
}

async function _assertEveryCuratedFaceLoaded(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      const loaded = new Set(await _listLoadedPlayerFaces(page));
      return CURATED_FACES.filter((face) => {
        return loaded.has(face);
      });
    })
    .toEqual(CURATED_FACES);
}
```

Call `await _assertEveryCuratedFaceLoaded(page);` in `_assertFixedFontDraftExport` right after `await expect(download).toBeEnabled({ timeout: 15000 });`. The draft uses Figtree Studio only, so the `Avandar Screen` and `Avandar Circuit` faces prove load-all in a real browser.

- [ ] **Step 4: Type-check and lint the e2e files**

`pnpm type-check:video-producer` (repository root) and the per-task lint and format checks on the two (or three) files.

- [ ] **Step 5: Serve the showcase on port 4183**

```bash
lsof -nP -iTCP:4183 -sTCP:LISTEN || echo "port 4183 free"
```

If 4183 is taken, stop and ask the controller. Never use 4273. Start the server in the background and wait:

```bash
pnpm showcase --port 4183 > "$EVIDENCE/showcase-4183.log" 2>&1 &
echo $! > "$EVIDENCE/showcase-4183.pid"
```

Poll `curl -sf -o /dev/null http://127.0.0.1:4183/motion.html && echo up` (use a Monitor or an until-loop, not foreground sleep) until it prints `up`. Then run `mm serve 4183` and record the Tailscale link `https://avandarmini.velociraptor-parrotfish.ts.net:4183/` for the report.

- [ ] **Step 6: Run the five design-token tests one at a time**

Each run is headless with the config's 45 s limit. Never pass `--timeout` above 45000.

```bash
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.fit.spec.ts -g "selecting an overflowing measured face" --workers=1 2>&1 | tee "$EVIDENCE/e2e-1-font-draft.log" | tail -5
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.editing.spec.ts -g "a download waits for the player to acknowledge the theme" --workers=1 2>&1 | tee "$EVIDENCE/e2e-2-download-ack.log" | tail -5
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.editing.spec.ts -g "an item override changes only that item" --workers=1 2>&1 | tee "$EVIDENCE/e2e-3-item-override.log" | tail -5
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.fit.spec.ts -g "switching to JetBrains Mono in a motion modal" --workers=1 2>&1 | tee "$EVIDENCE/e2e-4-jetbrains-modal.log" | tail -5
pnpm exec playwright test --config playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.fit.spec.ts -g "changing graphic font family on the Avandar theme" --workers=1 2>&1 | tee "$EVIDENCE/e2e-5-avandar-graphic.log" | tail -5
```

Run each line as its own command, waiting for one before the next. Expected: `1 passed` each. On a failure, keep the log, use `superpowers:systematic-debugging`, and never raise the timeout.

- [ ] **Step 7: Stop the server**

```bash
kill "$(cat "$EVIDENCE/showcase-4183.pid")"; mm serve stop 4183
```

- [ ] **Step 8: Full occurrence check**

```bash
rg -n filmFontSignature src scripts tests
rg -n "fontDependencies/|getFontDependenciesFrom|expectedFilmFontSignature|expectedTypographySignature|getCachedStockFontSignature|StockFontReadinessGate|createFontLoadSequence|fontInstanceDigests|data-acknowledged-font-signature" src scripts tests
```

Expected: no output.

- [ ] **Step 9: Commit**

```bash
git add tests/e2e/design-tokens playwright.motion.config.ts
git commit -m "test(ava-video-producer): check every curated face loads in the font draft flow" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

If `playwright.motion.config.ts` changed, add to the body: "playwright.motion.config.ts names the two current design-token specs in testMatch; the old design-tokens.spec.ts entry matched nothing."

---

### Task 16: Docs

help-me-pick: implement L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Edit only these passages, so the branch merges with M2's parallel doc edits. Markdown has no formatter here; keep table cells padded to their column width.

**Files:** `docs/video-theme.md`, `docs/video-pipeline.md`, `docs/shared-scene-library.md`.

- [ ] **Step 1: `docs/video-theme.md`**

Replace the "Dedicated product entry caption fallback" bullet (line 90) with:

```markdown
- **Dedicated product entry caption fallback:** On macOS arm64, `avandar-entry` loads product `Figtree Variable` for the product DOM while its producer caption falls back to host `.SF NS`, because the product entry's host policy does not load bundled legacy fonts; the showcase entry loads both faces. Every host registers every curated face, verified against its manifest digest, once per document before the first frame.
```

In "Author diagnostics and export gating" (line 98), replace the closing words "until the player acknowledges matching `requestKey`, `themeHash`, `filmFontSignature`, `fitOk: true`, and `fontsReady: true`." with "until the player acknowledges matching `requestKey`, `themeHash`, `fitOk: true`, and `fontsReady: true`."

In step 4's `delivery.json` bullet (line 123), replace the last sentence with: "Every export's `delivery.json` records the saved theme it started from as `themeId`, its resolved `themeHash`, `"themeDraft": true` when unsaved edits were applied, and `fontSetDigest`: one digest of the shipped font set, the same for every film."

- [ ] **Step 2: `docs/video-pipeline.md`**

In "Preview and render proof", replace "Only the plan's referenced public assets are copied into the temporary preview bundle." with "Every font file the producer ships and the plan's referenced public assets are copied into the temporary preview bundle." Replace fingerprint item 2 with "2. The SHA-256 of every referenced media asset and of every font file the producer ships. A missing font file stops the preview with a named error." In the `avandar` scene paragraph (P17), replace "Both preview and final rendering stage only the plan's referenced public assets." with "Both preview and final rendering stage every font file the producer ships plus the plan's referenced public assets."

- [ ] **Step 3: `docs/shared-scene-library.md` (M3-D11, one row)**

Replace the description cell of the `fonts.ts` row (line 171) with "Exports `FACE`, `TYPE` and `MONO` and loads nothing. Fonts load through the host font gate (`FontReadinessGate`)", padded to the existing column width.

- [ ] **Step 4: Check the docs**

```bash
rg -n "filmFontSignature|fontInstanceDigests|fonts\.ts.*Loads the bundled" docs
git diff --stat -- docs
```

Expected: the `rg` prints nothing; the diff touches only the three files.

- [ ] **Step 5: Commit**

```bash
git add docs/video-theme.md docs/video-pipeline.md docs/shared-scene-library.md
git commit -m "docs(ava-video-producer): describe whole font set loading, staging and delivery" -m "docs/shared-scene-library.md: the fonts.ts row was stale; it is outside the M2 and M3 doc split and is listed for the coordinator." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 17: Conversion gate on every recorded preset

help-me-pick: agents-following-long-procedures L1 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no

Runs once, after the last code change to stock fit (Task 14). About 40 minutes. Nothing else heavy runs meanwhile.

**Files:** none.

- [ ] **Step 1: Copy the baselines to scratch**

```bash
GATE="$EVIDENCE/gate"; SOURCE=/Users/pablo/jpsyx-downloads/font-paint-measured-worktree-evidence/font-paint-measured-bulk/paint-measured/task-17-evidence/baselines
rm -rf "$GATE/records"; mkdir -p "$GATE/records"; cp "$SOURCE"/*.baseline.json "$GATE/records/"
ls "$GATE/records" | sed -n 's/\.baseline\.json$//p' | paste -sd, - > "$GATE/presets.txt"; tr ',' '\n' < "$GATE/presets.txt" | wc -l
```

Expected: `170`. Never write into `$SOURCE`.

- [ ] **Step 2: Run the gate**

```bash
PRESETS="$(cat "$GATE/presets.txt")" RECORD_DIR="$GATE/records" node --import tsx --import ./scripts/yaml/registerYaml.ts scripts/textFit/comparePaintMeasured.mts > "$GATE/gate.log" 2>&1; echo "exit=$?"
```

Run in the background and wait for completion.

- [ ] **Step 3: Read the summary**

```bash
node -e 'const lines=require("fs").readFileSync(process.argv[1],"utf8").trim().split("\n"); const s=JSON.parse(lines[lines.length-1]).summary; const bad=Object.entries(s).filter(([,v])=>v.failures>0); console.log(Object.keys(s).length,"presets,",bad.length,"with failures",JSON.stringify(bad))' "$GATE/gate.log"
```

Expected: `exit=0`, `170 presets, 0 with failures`. A failure is investigated with `superpowers:systematic-debugging`, never waived.

No commit.

---

### Task 18: Classic parity compare across the Atlas

help-me-pick: agents-following-long-procedures L2 (hours=1.5 cause=known material=familiar stakes=none verified=no)

High-risk: no

**Files:** none.

- [ ] **Step 1: Compare**

```bash
pnpm theme:parity compare --theme classic --all > "$EVIDENCE/parity-compare.log" 2>&1; echo "exit=$?"; tail -20 "$EVIDENCE/parity-compare.log"
```

Run in the background and wait. Expected: `exit=0`, every target with `unexplainedPixels: 0` and `missingFrames: 0`, and the same target count as Task 1 Step 2.

- [ ] **Step 2: On any difference**

Keep `out/theme-parity/diff/`, copy the differing diff PNGs to `/Users/pablo/jpsyx-downloads/fs-m3-parity-diffs/`, and investigate (legacy Figtree now registers on every host that allows it, M3-D2). Report it to the controller; never waive it.

No commit.

---

### Task 19: Full suite, type checks, strict lint, formatting

help-me-pick: agents-following-long-procedures L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none unless a check fails.

- [ ] **Step 1: Full producer suite (alone, about 13 minutes)**

```bash
pnpm test > "$EVIDENCE/final-producer-suite.log" 2>&1; echo "exit=$?"; grep -E "ℹ (tests|pass|fail|cancelled|skipped|todo) " "$EVIDENCE/final-producer-suite.log"
```

Expected: `exit=0`, `ℹ fail 0`. A timing-sensitive failure is rerun alone with the focused command; report both results.

- [ ] **Step 2: Type checks**

Run: `pnpm typecheck`. Expected: exit 0.

- [ ] **Step 3: Strict lint (repository root)**

Run: `pnpm lint`. Expected: oxlint 0 errors with unused disable directives as errors, stylelint passes. The trailing react-doctor step is advisory.

- [ ] **Step 4: Formatting of every touched TypeScript file (repository root)**

```bash
git diff --name-only 1284906ff291cd07028afcd7a5d1ad5bc7058ef7..HEAD --diff-filter=AM -- '*.ts' '*.tsx' '*.mts' | xargs pnpm format:oxfmt --check
```

Expected: all formatted.

- [ ] **Step 5: If any check forced a change**

Commit the fix on its own. If it touched stock fit code, rerun Task 17. If it touched loading, staging or hosts, rerun Task 18 and the Task 15 e2e tests.

---

### Task 20: Font gates condition and the measured line change

help-me-pick: agents-following-long-procedures L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none.

- [ ] **Step 1: Font gates are not rerun unless a font input changed**

```bash
git diff --name-only 1284906ff291cd07028afcd7a5d1ad5bc7058ef7..HEAD -- public/fonts src/textMetrics/data scripts/fonts tests/font-generation tests/font-oracle
```

Expected: no output, so `fonts:verify`, `fonts:test` and `fonts:oracle` are not rerun (the roadmap's font gate constraint). If anything is listed, stop and ask the controller: the gates and an admission record in `docs/font-system/font-assets.md` are then required.

- [ ] **Step 2: Measure the line change (repository root)**

```bash
S=1284906ff291cd07028afcd7a5d1ad5bc7058ef7
echo "all:   $(git diff --shortstat $S..HEAD)"
echo "code:  $(git diff --shortstat $S..HEAD -- ':(glob)apps/ava-video-producer/src/**' ':(glob)apps/ava-video-producer/scripts/**' ':(exclude,glob)**/__tests__/**' ':(exclude,glob)**/*.test.ts' ':(exclude,glob)**/*.test.tsx' ':(exclude,glob)**/*.md')"
echo "tests: $(git diff --shortstat $S..HEAD -- ':(glob)**/__tests__/**' ':(glob)**/*.test.ts' ':(glob)**/*.test.tsx' ':(glob)apps/ava-video-producer/tests/**')"
echo "docs:  $(git diff --shortstat $S..HEAD -- ':(glob)**/*.md')"
echo "other: $(git diff --shortstat $S..HEAD -- . ':(exclude,glob)apps/ava-video-producer/src/**' ':(exclude,glob)apps/ava-video-producer/scripts/**' ':(exclude,glob)apps/ava-video-producer/tests/**' ':(exclude,glob)**/*.md')"
```

(The pathspecs were checked against the M10 range, where they reproduce M10's reported test and docs counts.) Record all five lines and the net code-plus-tests deletion against the spec's estimate (about 2,650 deleted, within 400).

- [ ] **Step 3: Collect the report facts**

Final revision, start revision, the spec and plan paths, each command above with its result, `$EVIDENCE` file names, the Task 7 hook size, any file changed outside the Files table with a one-sentence reason (for example `playwright.motion.config.ts`), and every plan decision P1 to P18 that changed during implementation.

---

## Final review

help-me-pick: bug-hunting-and-code-review L3 (hours=2 cause=unknown material=familiar stakes=none verified=no)

Review the branch from `1284906ff` to HEAD after Task 20. Then run `super-wrapper`'s "Finishing a plan" sequence (`avandar-code-review`, then the full `review-prep`), which the controller owns.

| Check | How |
| --- | --- |
| One list of font files | Loading, staging, the fingerprint and the delivery digest all read `VideoFontSet`; `rg "CuratedFontInstances.all" scripts src --glob '!**/VideoFontSet/**'` shows no new consumer building its own list |
| Remotion handle balance | `useRemotionContinueEffect` unchanged; the toggle and mounted-children tests pass; no `delayRender` without a matching `continueRender` or `cancelRender` path |
| Stale exports still blocked | Strict readiness requires the current `requestKey`, `hash`, `fitOk: true` and `fontsReady: true`; the A to B to A and late-success tests pass; nested override test 7 passes |
| Nested override detected in the stock preview | `buildStockPreviewRequestKey` feeds the fit cache key, `useDocumentFontReadiness`-adjacent state and the last valid frame; test 8 passes |
| Missing or corrupt font stops every film | Staging digest test, fingerprint tests 4 and 5, the loader corrupt-file test, the M1 manifest digest test |
| Theme hash unchanged | Task 14 guard diff empty; parity compare clean |
| No fit result changed | Conversion gate 170 presets, 0 failures |
| Occurrence check | Task 15 Step 8 prints nothing |
| Docs travel with the code | The five doc edits match the spec's table plus P17; M2-owned passages untouched |
| Repository rules | Functions of 45 lines or fewer, files of 400 or fewer, `_` prefixes, block-bodied arrows, no loops, no em dashes, comments with no plan or task references, Conventional Commit subjects with the trailer |

## Spec coverage

| Spec item | Task |
| --- | --- |
| Section 1, one font set, one list | 2 |
| Section 2, loading on every host, `StockFontReadinessGate` deleted, predicate moved | 4, 7 |
| Section 3, what remains of font readiness | 7 |
| Section 4, staging every font file | 8 |
| Section 5, plan fingerprint over every font file | 9 |
| Section 6, one font-set digest in delivery, export job key | 3, 10 |
| Section 7, acknowledgement without a signature, trigger key, stock preview key, helper player | 5, 6, 13 |
| Section 8, preview-to-export flow keeps blocking stale exports | 5, 13, 15 |
| Section 9, the stock fit entry point | 11, 14 |
| Section 10, fit report fields nothing reads | 11 |
| Section 11, expected-signature inputs | 12, 13 |
| Section 12, missing or corrupt font file | 7, 8, 9 |
| Section 13, removal inventory and occurrence check | 7, 11, 12, 13, 14, 15 |
| End-to-end flow update and `testMatch` | 15 |
| Docs to update (plus P17, D11) | 16 |
| New tests 1 and 2 | 7 |
| New tests 3, 4, 5 | 8, 9 |
| New test 6 | 10 |
| Guard tests 7, 8, 9 | 5, 6, 13 |
| Rewritten and deleted tests | 7, 9, 10, 11, 12, 13, 14 |
| Verification: parity reference and compare | 1, 18 |
| Verification: conversion gate, all presets | 17 |
| Verification: full suite, type check, strict lint | 19 |
| Verification: design-token e2e | 15 |
| Verification: font gates condition | 20 |
| Verification: line change | 20 |
