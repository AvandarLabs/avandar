# Font System M11: Studio Themes State Only What Differs from Classic. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task, with `super-wrapper` choosing the execution mode. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a theme that extends another (and any item override or draft) state one field of a composite token, then trim `figtree-studio` and `inter-studio` (with `inter-studio`'s four item overrides) to `family` plus the fields that really differ from what they extend, without changing any resolved theme or hash.

**Architecture:** One schema rule: `isComplete` is threaded from `_nodeSchema` through `_leafSchema` into `_compositeSchema`, so a composite's required fields bind only the complete schema (a theme without `extends`). The existing post-merge `Missing` check keeps every merged theme complete. The two Studio files are trimmed by a deterministic script kept outside the repository, and a one-off capture of all 35 resolved scopes (hashes included) proves nothing resolves differently. A new integration test (test 10) is the durable guard that both Studio themes follow a later change to `classic`'s sizes, weights and colours.

**Tech Stack:** Node `node:test` with `tsx`, zod 4, TypeScript, oxlint and oxfmt, Playwright (motion config, headless).

**Spec:** [`docs/superpowers/specs/2026-12-10-font-system-m11-studio-themes-design.md`](../specs/2026-12-10-font-system-m11-studio-themes-design.md) (commits `80814c165` and `0a076fe61`, approved by the coordinator; M11-D1 every composite kind, M11-D4 the editor writer is left as it is, M11-D6 one-off capture plus test 10, D7 the font gates rerun once at the final head). **Start revision:** `718834cc83277fd5b86746a5984e4fe6410a2b40`.

---

## Ground rules

- **Paths and working directory.** Paths are relative to `apps/ava-video-producer` unless they start with `docs/superpowers`, `docs/roadmaps` or the step says "(repository root)". The worktree is `/Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes`, branch `feat/fs-m11-studio-themes`.
- **Start every command block with the shared setup.** Agent shells keep no variables or directory between calls:

  ```bash
  cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes/apps/ava-video-producer
  EVIDENCE=/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m11-evidence
  START=718834cc83277fd5b86746a5984e4fe6410a2b40
  ```

- **Evidence folder.** `$EVIDENCE` already holds the controller's `baseline.json` and `capture.mts`. Never edit, move or overwrite either file. Every capture, log and helper script this plan writes goes into `$EVIDENCE` beside them, never into the repository. `capture.mts` imports this worktree's resolver by absolute path and reads `themes/` relative to the working directory, so run it only from `apps/ava-video-producer`.
- **Node.** Run `node --version` once per session. It must print `v24.x` (this host's default was `v24.19.0` on 2026-12-10). If it prints `v26`, prefix every node, pnpm and playwright command with `PATH="$HOME/.nvm/versions/node/v24.18.0/bin:$PATH"`.
- **Focused test command.** `node --import tsx --import ./scripts/yaml/registerYaml.ts --test <file> [<file>...]` from `apps/ava-video-producer`. Spell file lists out in full on each command: the shell is zsh, which does not split an unquoted variable into words.
- **Per-task checks.** After a task's focused tests, from the repository root: `pnpm type-check:video-producer`, then `./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error <every touched .ts file>` and `pnpm format:oxfmt --check <same files>` (paths prefixed with `apps/ava-video-producer/`). Both oxlint and the format check print nothing or a short summary and must exit 0. On a format difference run `pnpm format:oxfmt <files>` and recheck. Markdown and JSON are not checked by oxfmt here.
- **File length.** Oxlint's `max-lines` is 400 for every `.ts` file, tests included. `makeResolvedVideoThemeFromLibrary.test.ts` measured 397 lines after this plan's additions and oxfmt. If a formatter run takes it over 400, stop and ask the controller. Never add a `max-lines` disable.
- **Full suite.** The full producer suite runs only in Task 5, alone in the worktree (about 15 to 18 minutes).
- **One heavy run at a time.** Never run two test runs, builds, type checks, lint runs, gate runs or end-to-end runs at once in this worktree. M5 runs on this machine at the same time: keep heavy runs serial. If a spawned script needs more than 10 seconds to start, time `node --import tsx -e "1"` and, when it is slow, clear the tsx cache with `find /tmp/tsx-501 -type f -delete`.
- **Ports.** A showcase server runs from the coordinator checkout on port 4273: never stop, restart or load it. Port 4183 is M5's (and the motion config's default base URL): never use it. This plan serves on 4193 only (Task 6).
- **Credentials.** Never open, print, copy or create `.env.local` or `.env.video-producer.local`. Never add a skip-licence variable. Every executable entry point keeps the licence guard.
- **No Supabase.** Never run a command that rebuilds, resets or reseeds a database.
- **Commits.** One commit per task that changes files, on `feat/fs-m11-studio-themes`, Conventional Commit subject with the `ava-video-producer` scope. Each commit ends with a `Co-Authored-By` trailer naming the model that wrote the commit. The commands below show `Claude Opus 5.5`; replace it when another model commits. Never push, merge or rebase. Never put session or Slack links in commits.
- **Writing.** No em dashes in code, comments, docs or commit messages. Functions of 45 lines or fewer, `_` prefixes on private helpers, block-bodied arrows, no `for` or `while` loops in TypeScript, explicit return types on helpers. Comments describe the code as it is, never this plan, its task numbers or what the code used to do.
- **Scope.** Change only the files in the Files table. Any other file needs the controller's approval first and is listed in the final report with a one-sentence reason. M5 may edit `docs/video-theme.md` on its own branch; this plan's edits touch other paragraphs.
- **Nothing resolves differently.** If any capture comparison reports a differing scope, stop and ask the controller. Never edit `baseline.json` to make it match.

## Plan decisions

Where the spec left a choice to the plan, or a detail it did not fix. Every measured value was read on 2026-12-10 by applying this plan's code to a scratch copy of the start revision in this worktree, running it, and reverting (the tree was clean afterwards).

| ID | Decision | Reason |
| --- | --- | --- |
| P1 | Tests 1 to 9 and the schema change form one task (Task 2): the nine tests are written and run RED first, then the schema is changed and they run GREEN, and one commit holds both | A test-only commit would leave the branch red, and a `super-wrapper` unit ends on a passing behaviour test. Writing every red test before the schema edit keeps the red evidence the spec's table asks for (tests 2 to 7 cannot be red once the schema changes) |
| P2 | Test 10 and the trim form one task (Task 3), with test 10 RED before the trim | Same reason; the spec's staged order puts test 10 immediately before the trim |
| P3 | Measured RED set for Task 2: 9 of the 68 tests in the four edited files fail (1a, 1b, 1c, 2, 3, 4, 5, 6, 7); 1d, 1e, 8 and 9 pass | Matches the spec's "Red before?" column |
| P4 | Test 1b states `text.graphic.title: { letterSpacing: "$atomic.letterSpacing.slight" }` in a `word-reveal` override and requires the parsed document to equal the input | One field in an override, as the spec asks; deep equality also proves nothing was stripped |
| P5 | Tests 1a to 1c require `parseVideoThemeDocument` to return the input unchanged; tests 1d and 1e require the issue paths to be exactly `["other.video.semantic.text.graphic.body"]` | Measured: today's complete schema reports exactly that one path for a `classic` copy whose body is `{ family }`, through either document schema |
| P6 | Tests 8 and 9 edit `text.graphic.body.size` to `$fontSizes.4xl` (22 px) through `setCompositeFieldOnRolesInDraft` over `DraftThemeResolution`'s merged patch | Measured to resolve cleanly on the custom one-field theme (Arial 22 px) and on `inter-studio` (Inter 22 px). A size edit leaves the font capability checks untouched |
| P7 | Test 8 states the expected saved role as a literal (`classic`'s body references, the theme's `lineHeight`, the edited size) | Shows "inherited fields included" in the test itself instead of deriving it from the code under test |
| P8 | Test 10 compares resolved `fontSize`, `fontWeight` and `color` of all 49 roles of both Studio themes with the moved `classic`, and reports every frozen field by name | Spec test 10. The list makes a red run name each restated field |
| P9 | The trim script (`$EVIDENCE/trimStudioThemes.mjs`) trims only `other.video.semantic.text` and exits non-zero if a theme or override sets any other semantic composite | The Studio themes and overrides set no other composite (checked). Leaves outside composites are kept whole, as the spec's trim rule says |
| P10 | The trim result is pinned by digest: start `figtree-studio` `9649c97f27c2dc34dfdf15958aad9a8a14dfb7ee455f942fa23552f111b6285b`, `inter-studio` `8f30be30c611c891bc61071a2a9fc1d6ad06357cc2bb385ed04b0a7a16e3386a`; trimmed `figtree-studio` `ccd65a03f44b24edaa8be226a8a6e6cd12d829d3ca6bfcccda4d8755b42fc4a1`, `inter-studio` `55a561613d88b35670e9598ada8367de3e4f531a2039f45fbe415c399a42a8fb` | Measured with the script on copies of the start files. Equal digests prove the script ran deterministically and nothing else edited the files |
| P11 | The capture comparison is saved once as `$EVIDENCE/compareCaptures.cjs` (the spec's one-liner, formatted) and exits non-zero unless all 35 scopes match | One command per comparison instead of a pasted one-liner |
| P12 | Docs are edited by a script (`$EVIDENCE/editM11Docs.py`) that asserts each anchor occurs once and pads the new row of the `docs/video-theme.md` Checks table to its column widths (219 and 921 characters inside the pipes) | The Checks table pads every cell; a hand edit drifts. Dry-run on copies of both docs on 2026-12-10 |
| P13 | Task 1 builds the ignored test prerequisites once (`pnpm test --test-shard=1/100000`) | Measured: `src/gallery/theme-colors.json` is missing in this worktree, and `builtInVideoThemes.test.ts` (a Task 3 guard) imports it |
| P14 | The two design-token spec files are each run whole, one file per command (Task 6) | The spec's end-to-end row names the files, and each file's tests run one at a time (`workers: 1`) under the base config's 45 second limit |
| P15 | Font gates (D7) use M1's provisioning arguments for `fonts:verify` | This worktree has no `scripts/fonts/.inputs`; M1's plan passes `--source-dir` and `--python` explicitly |
| P16 | The line change is split into code, tests, theme JSON and docs | The spec's Verification row asks for the theme JSON split as well as the controller brief's code, tests and docs |

### Open decisions for the coordinator

None.

## Files

| File | Change | Task |
| --- | --- | --- |
| `src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.ts` | Thread `isComplete` into `_compositeSchema`; four docstrings | 2 |
| `src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts` | Tests 1a to 1e | 2 |
| `src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts` | Tests 2 to 4 | 2 |
| `scripts/showcase/createThemeStore/createThemeStore.test.ts` | Tests 5 and 6 | 2 |
| `src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts` | Tests 7 to 9 | 2 |
| `src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts` | New: test 10 | 3 |
| `themes/figtree-studio.theme.json`, `themes/inter-studio.theme.json` | Trimmed by script | 3 |
| `docs/video-theme.md`, `docs/theme-coverage/README.md` | Inventory edits | 4 |

Outside the repository, in `$EVIDENCE`: `compareCaptures.cjs` (Task 1), `trimStudioThemes.mjs` and `checkTrim.cjs` (Task 3), `editM11Docs.py` (Task 4), `playwright.m11.config.mts` (Task 6), and every capture and log.

## Commands for the controller

For `relay.py prepare` and the per-unit checks. Run from the worktree as shown.

| Purpose | Command | Baseline |
| --- | --- | --- |
| Focused tests | `cd apps/ava-video-producer && node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts scripts/showcase/createThemeStore/createThemeStore.test.ts src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts` | Exits 0 at the start revision |
| Full tests | `cd apps/ava-video-producer && pnpm test` | Alone in the worktree, about 15 to 18 minutes |
| Strict lint and types | `pnpm lint && pnpm type-check:video-producer` (repository root) | Exits 0 at the start revision; react-doctor's trailing step is advisory |

---

### Task 1: Evidence check, start capture and test prerequisites

help-me-pick: agents-following-long-procedures L1 (hours=0.3 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none in the repository. Writes `$EVIDENCE/compareCaptures.cjs`, `$EVIDENCE/start.json` and `$EVIDENCE/prerequisites.log`.

- [ ] **Step 1: Confirm no code differs from the start revision**

```bash
git -C ../.. diff --name-only "$START" HEAD; git status --short; node --version
```

Expected: only `docs/superpowers/specs/2026-12-10-font-system-m11-studio-themes-design.md` and `docs/superpowers/plans/2026-12-10-font-system-m11-studio-themes.md` listed, a clean status, and `v24.x`. Stop and report if any other file differs.

- [ ] **Step 2: Check the evidence copies**

```bash
shasum -a 256 "$EVIDENCE/baseline.json" "$EVIDENCE/capture.mts"
```

Expected exactly:

```text
6885e559b558c2ff465505e2f369f4299c88cc36af1f5ed975b54df2fef71f71  /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m11-evidence/baseline.json
25511bd35cebc2e8fa7c1080c2c01dd623a119e5e7b99c22fc3a29744e2f1cee  /Users/pablo/jpsyx-downloads/font-system-roadmap-run/m11-evidence/capture.mts
```

If either file is missing or its digest differs, stop and ask the controller (the spec's risk "Evidence in a scratch folder": the baseline is then recreated from a checkout of the start revision and that is recorded).

- [ ] **Step 3: Write the comparison script**

Create `$EVIDENCE/compareCaptures.cjs` (outside the repository) with exactly:

```js
// Compares two capture files scope by scope, hash included.
// Usage: node compareCaptures.cjs <expected.json> <actual.json>
const { isDeepStrictEqual } = require("node:util");
const expected = require(process.argv[2]);
const actual = require(process.argv[3]);
const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
const differing = [...keys].filter((key) => {
  return !isDeepStrictEqual(expected[key], actual[key]) || expected[key]?.hash !== actual[key]?.hash;
});
console.log(keys.size, "cases", differing.length, "differ", differing.join(" "));
process.exitCode = differing.length === 0 && keys.size === 35 ? 0 : 1;
```

- [ ] **Step 4: Capture at the start and compare**

```bash
node --import tsx "$EVIDENCE/capture.mts" "$EVIDENCE/start.json" > "$EVIDENCE/start-capture.log" 2>&1; echo "capture exit=$?"
node "$EVIDENCE/compareCaptures.cjs" "$EVIDENCE/baseline.json" "$EVIDENCE/start.json"; echo "compare exit=$?"
```

Expected: `capture exit=0`, then `35 cases 0 differ` and `compare exit=0` (this host reproduces the recording; measured on 2026-12-10). The log lists every scope with its hash, ending with `starter| 1ea33c3c0e01f50cbd6d98622839`.

- [ ] **Step 5: Build the test prerequisites once**

```bash
pnpm test --test-shard=1/100000 > "$EVIDENCE/prerequisites.log" 2>&1; echo "exit=$?"; ls src/gallery/theme-colors.json
```

Expected: `exit=0` and the palette file exists. This runs the licence guard, the product build, the palette writer and one test file. `git status --short` stays clean (the outputs are ignored).

No commit (nothing in the repository changed).

---

### Task 2: Sparse composite tokens: tests 1 to 9, then the schema rule

help-me-pick: implement L2 (hours=1.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Modify: `src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts`
- Modify: `src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts`
- Modify: `scripts/showcase/createThemeStore/createThemeStore.test.ts`
- Modify: `src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts`
- Modify: `src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.ts`

Write all nine tests first and run them RED before touching `VideoThemeSchemas.ts` (P1).

- [ ] **Step 1: Tests 1a to 1e (`VideoThemeSchemas.test.ts`)**

Replace the import block at the top of the file:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import classicTheme from "../../../themes/classic.theme.json";
import { TokenCatalog } from "../tokenCatalog/TokenCatalog/TokenCatalog";
import { VideoThemeSchemas } from "./VideoThemeSchemas";
```

with:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { omit } from "@avandar/utils";
import { ZodError } from "zod";
import classicTheme from "../../../themes/classic.theme.json";
import { TokenCatalog } from "../tokenCatalog/TokenCatalog/TokenCatalog";
import {
  VideoThemeSchemas,
  videoThemeDocumentSchema,
} from "./VideoThemeSchemas";

const BODY_ISSUE_PATH = "other.video.semantic.text.graphic.body";
```

Append to the end of the file:

```ts

test("a theme that extends another may state one field of a text role", () => {
  const document = _sparse({
    semantic: {
      text: { graphic: { body: { lineHeight: "$lineHeights.lg" } } },
    },
  });
  assert.deepEqual(
    VideoThemeSchemas.parseVideoThemeDocument(document),
    document,
  );
});

test("an item override may state one field of a text role", () => {
  const document = {
    ..._sparse({}),
    overrides: {
      "word-reveal": {
        other: {
          video: {
            semantic: {
              text: {
                graphic: {
                  title: { letterSpacing: "$atomic.letterSpacing.slight" },
                },
              },
            },
          },
        },
      },
    },
  };
  assert.deepEqual(
    VideoThemeSchemas.parseVideoThemeDocument(document),
    document,
  );
});

test("a theme that extends another may state one field of a camera preset", () => {
  const document = _sparse({
    semantic: {
      camera: { presets: { brisk: { speed: "$atomic.cameraSpeed.whip" } } },
    },
  });
  assert.deepEqual(
    VideoThemeSchemas.parseVideoThemeDocument(document),
    document,
  );
});

function _makeClassicWithOneFieldBody(): Record<string, unknown> {
  const classic = omit(classicTheme, ["overrides"]);
  const { semantic } = classic.other.video;
  return {
    ...classic,
    other: {
      ...classic.other,
      video: {
        ...classic.other.video,
        semantic: {
          ...semantic,
          text: {
            ...semantic.text,
            graphic: {
              ...semantic.text.graphic,
              body: { family: "$atomic.fontFamily.arial" },
            },
          },
        },
      },
    },
  };
}

function _getIssuePathsFromParse(value: unknown): string[] {
  try {
    VideoThemeSchemas.parseVideoThemeDocument(value);
  } catch (error) {
    if (error instanceof ZodError) {
      return error.issues.map((issue) => {
        return issue.path.join(".");
      });
    }
    throw error;
  }
  return [];
}

test("a theme without extends still needs every required field of a text role", () => {
  assert.deepEqual(_getIssuePathsFromParse(_makeClassicWithOneFieldBody()), [
    BODY_ISSUE_PATH,
  ]);
});

test("the composed document schema refuses a theme without extends whose text role lacks a required field", () => {
  const result = videoThemeDocumentSchema.safeParse(
    _makeClassicWithOneFieldBody(),
  );
  assert.deepEqual(
    result.error?.issues.map((issue) => {
      return issue.path.join(".");
    }),
    [BODY_ISSUE_PATH],
  );
});
```

- [ ] **Step 2: Tests 2 to 4 (`makeResolvedVideoThemeFromLibrary.test.ts`)**

Replace these three import lines:

```ts
import { VideoThemeError } from "../VideoThemeError";
import { makeResolvedVideoThemeFromLibrary } from "./makeResolvedVideoThemeFromLibrary";
import type { VideoThemeDocument, VideoThemePatch } from "../videoTheme.types";
```

with:

```ts
import { VideoThemeError } from "../VideoThemeError";
import { VideoThemeSchemas } from "../VideoThemeSchemas/VideoThemeSchemas";
import { makeResolvedVideoThemeFromLibrary } from "./makeResolvedVideoThemeFromLibrary";
import type {
  VideoThemeDocument,
  VideoThemeLibrary,
  VideoThemePatch,
} from "../videoTheme.types";
```

Append to the end of the file (the file ends with `});` and no blank line; keep it that way, as the existing tests are not separated by blank lines):

```ts
const ONE_FIELD_BODY = {
  text: { graphic: { body: { lineHeight: "$lineHeights.lg" } } },
};
function _makeParsedLibrary(
  documents: readonly VideoThemeDocument[],
): VideoThemeLibrary {
  return makeVideoThemeLibraryFromDocuments(
    documents.map(VideoThemeSchemas.parseVideoThemeDocument),
  );
}
// Parses a sparse child of a theme that sets a text role and a camera preset to
// references, then resolves the child and returns its issues.
function _resolveOverLinkedParent(semantic: object): string {
  const library = _makeParsedLibrary([
    _extending({
      id: "linked",
      extra: _semantic({
        text: { graphic: { body: "$text.graphic.heading" } },
        camera: { presets: { brisk: "$camera.presets.whip" } },
      }),
    }),
    {
      ..._extending({ id: "child", extra: _semantic(semantic) }),
      extends: "linked",
    },
  ]);
  return _issuesOf(() => {
    return makeResolvedVideoThemeFromLibrary({ library, themeId: "child" });
  });
}
test("a theme that states one field of a text role resolves to its parent's role with that field changed", () => {
  const library = _makeParsedLibrary([
    _extending({ id: "loose", extra: _semantic(ONE_FIELD_BODY) }),
  ]);
  const getBody = (themeId: string) => {
    return makeResolvedVideoThemeFromLibrary({ library, themeId }).semantic.text
      .graphic.body;
  };
  assert.deepEqual(getBody("loose"), {
    ...getBody("classic"),
    lineHeight: 1.35,
  });
});
test("a one-field text role over a parent's reference is refused at resolve time, naming each missing field", () => {
  assert.equal(
    _resolveOverLinkedParent(ONE_FIELD_BODY),
    [
      "text.graphic.body.family: Missing",
      "text.graphic.body.size: Missing",
      "text.graphic.body.weight: Missing",
      "text.graphic.body.color: Missing",
    ].join("\n"),
  );
});
test("a one-field camera preset over a parent's reference is refused at resolve time, naming each missing field", () => {
  assert.equal(
    _resolveOverLinkedParent({
      camera: { presets: { brisk: { speed: "$atomic.cameraSpeed.gentle" } } },
    }),
    [
      "camera.presets.brisk.shutter: Missing",
      "camera.presets.brisk.easing: Missing",
    ].join("\n"),
  );
});
```

`_extending`, `_semantic` and `_issuesOf` already exist at the top of this file.

- [ ] **Step 3: Tests 5 and 6 (`createThemeStore.test.ts`)**

Append to the end of the file (`prop`, `WARM`, `_withStore` and `ThemeStoreError` are already imported or defined there):

```ts

const ONE_FIELD_BODY_THEME = {
  ...WARM,
  id: "loose",
  label: "Loose",
  other: {
    video: {
      semantic: {
        text: { graphic: { body: { lineHeight: "$lineHeights.lg" } } },
      },
    },
  },
};

async function _getRejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return undefined;
}

test("a theme that states one field of a text role is created", () => {
  return _withStore(async (store) => {
    await store.create(ONE_FIELD_BODY_THEME);
    assert.deepEqual(
      (await store.read("loose")).document,
      ONE_FIELD_BODY_THEME,
    );
  });
});

test("a one-field text role over a parent's reference is refused with each missing field's token path", () => {
  return _withStore(async (store) => {
    await store.create({
      ...WARM,
      other: {
        video: {
          semantic: { text: { graphic: { body: "$text.graphic.heading" } } },
        },
      },
    });
    const error = await _getRejection(
      store.create({ ...ONE_FIELD_BODY_THEME, extends: "warm" }),
    );
    assert.ok(error instanceof ThemeStoreError);
    assert.deepEqual(
      {
        status: error.status,
        message: error.message,
        paths: error.issues.map(prop("path")),
      },
      {
        status: 400,
        message: "The theme has token errors",
        paths: [
          "text.graphic.body.family",
          "text.graphic.body.size",
          "text.graphic.body.weight",
          "text.graphic.body.color",
        ],
      },
    );
  });
});
```

- [ ] **Step 4: Tests 7 to 9 (`ThemeDrafts.saving.test.ts`)**

Replace the import lines after `import test from "node:test";`:

```ts
import { getValueAtPath } from "../../../videoTheme/getValueAtPath";
import { DRAFT_THEME_ID } from "../../../videoTheme/makeDraftThemeTargetFromLibrary/makeDraftThemeTargetFromLibrary";
import { EMPTY_THEME_DRAFT, ThemeDrafts } from "../ThemeDrafts";
import { THEME, ITEM, HEADING, STUDIO, LIBRARY } from "./themeDraftFixtures";
import type { VideoThemeDocument } from "../../../videoTheme/videoTheme.types";
```

with:

```ts
import { getValueAtPath } from "../../../videoTheme/getValueAtPath";
import { DRAFT_THEME_ID } from "../../../videoTheme/makeDraftThemeTargetFromLibrary/makeDraftThemeTargetFromLibrary";
import { makeResolvedVideoThemeFromLibrary } from "../../../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import {
  BUILT_IN_VIDEO_THEMES,
  makeVideoThemeLibraryFromDocuments,
} from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSchemas } from "../../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { DraftThemeResolution } from "../../DraftThemeResolution/DraftThemeResolution";
import { setCompositeFieldOnRolesInDraft } from "../../FontFitStatus/proposedFitFixes/proposedFitFixDraftHelpers";
import {
  EMPTY_THEME_DRAFT,
  type ThemeDraft,
  ThemeDrafts,
} from "../ThemeDrafts";
import { THEME, ITEM, HEADING, STUDIO, LIBRARY } from "./themeDraftFixtures";
import type {
  ResolvedTypeStyle,
  VideoThemeDocument,
  VideoThemeLibrary,
} from "../../../videoTheme/videoTheme.types";
```

Append to the end of the file:

```ts

const BODY_PATH = ["other", "video", "semantic", "text", "graphic", "body"];
/** A custom theme whose body text role states only its line height. */
const ONE_FIELD_BODY_THEME: VideoThemeDocument = {
  schemaVersion: 1,
  id: "loose",
  label: "Loose",
  extends: "classic",
  other: {
    video: {
      semantic: {
        text: { graphic: { body: { lineHeight: "$lineHeights.lg" } } },
      },
    },
  },
};
type DraftSource = Readonly<{ library: VideoThemeLibrary; themeId: string }>;

// Edits the body role's size the way the editor's field controls and one-click
// fixes do: onto the role the unedited draft resolves.
function _makeBodySizeDraft(source: DraftSource): ThemeDraft {
  const unedited = DraftThemeResolution.makeDraftThemeResultFromDraft({
    ...source,
    draft: EMPTY_THEME_DRAFT,
    scope: THEME,
  });
  const draft = setCompositeFieldOnRolesInDraft({
    draft: EMPTY_THEME_DRAFT,
    scope: THEME,
    merged: unedited.merged,
    rolePaths: ["text.graphic.body"],
    fieldName: "size",
    getFieldValue: () => {
      return "$fontSizes.4xl";
    },
  });
  assert.ok(draft);
  return draft;
}
function _getPreviewedBody(
  source: DraftSource & Readonly<{ draft: ThemeDraft }>,
): ResolvedTypeStyle {
  const preview = DraftThemeResolution.makeDraftThemeResultFromDraft({
    ...source,
    scope: THEME,
  });
  assert.ok(preview.ok);
  return preview.theme.semantic.text.graphic.body;
}
function _getSavedBody(document: VideoThemeDocument): ResolvedTypeStyle {
  const parsed = VideoThemeSchemas.parseVideoThemeDocument(document);
  return makeResolvedVideoThemeFromLibrary({
    library: makeVideoThemeLibraryFromDocuments([parsed]),
    themeId: parsed.id,
  }).semantic.text.graphic.body;
}
test("saving a custom theme keeps a one-field text role the draft does not touch", () => {
  const saved = ThemeDrafts.toSavedDocument({
    document: ONE_FIELD_BODY_THEME,
    draft: ThemeDrafts.setTokenInDraft({
      draft: EMPTY_THEME_DRAFT,
      scope: THEME,
      tokenPath: "color.accent",
      value: "$atomic.swatch.orange",
    }),
  });
  assert.deepEqual(
    getValueAtPath({
      source: VideoThemeSchemas.parseVideoThemeDocument(saved),
      path: BODY_PATH,
    }),
    { lineHeight: "$lineHeights.lg" },
  );
});
test("a one-field edit to a sparse text role saves the whole role the preview resolved", () => {
  const source = {
    library: makeVideoThemeLibraryFromDocuments([ONE_FIELD_BODY_THEME]),
    themeId: "loose",
  };
  const draft = _makeBodySizeDraft(source);
  const saved = ThemeDrafts.toSavedDocument({
    document: ONE_FIELD_BODY_THEME,
    draft,
  });
  // The merged role: classic's body references and the theme's line height,
  // with the edited size.
  assert.deepEqual(getValueAtPath({ source: saved, path: BODY_PATH }), {
    family: "$atomic.fontFamily.arial",
    size: "$fontSizes.4xl",
    weight: "$atomic.fontWeight.regular",
    color: "$color.text",
    lineHeight: "$lineHeights.lg",
  });
  assert.deepEqual(
    _getSavedBody(saved),
    _getPreviewedBody({ ...source, draft }),
  );
});
test("Save as new theme from inter-studio after a one-field text role edit writes a theme that parses and resolves to the previewed role", () => {
  const source = { library: BUILT_IN_VIDEO_THEMES, themeId: "inter-studio" };
  const draft = _makeBodySizeDraft(source);
  const created = ThemeDrafts.makeNewDocumentFromBase({
    base: BUILT_IN_VIDEO_THEMES.get("inter-studio")!,
    draft,
    id: "inter-larger",
    label: "Inter larger",
  });
  assert.deepEqual(
    _getSavedBody(created),
    _getPreviewedBody({ ...source, draft }),
  );
});
```

- [ ] **Step 5: Format the four test files and check the resolver test's length (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes && pnpm format:oxfmt apps/ava-video-producer/src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts apps/ava-video-producer/src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts apps/ava-video-producer/scripts/showcase/createThemeStore/createThemeStore.test.ts apps/ava-video-producer/src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts && wc -l apps/ava-video-producer/src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts
```

Expected: `397` (measured). Stop and ask the controller if it is above 400.

- [ ] **Step 6: Run the nine tests RED**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts scripts/showcase/createThemeStore/createThemeStore.test.ts src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts > "$EVIDENCE/task2-red.log" 2>&1; echo "exit=$?"; grep -E "^ℹ (tests|pass|fail) |^✖ " "$EVIDENCE/task2-red.log" | sort -u
```

Expected: `exit=1`, `ℹ tests 68`, `ℹ pass 59`, `ℹ fail 9`, and exactly these nine failures:

| Test | Why it fails today |
| --- | --- |
| a theme that extends another may state one field of a text role | `ZodError` at `other.video.semantic.text.graphic.body` |
| an item override may state one field of a text role | `ZodError`: the patch schema needs every role field |
| a theme that extends another may state one field of a camera preset | `ZodError` at `other.video.semantic.camera.presets.brisk` |
| a theme that states one field of a text role resolves to its parent's role with that field changed | parsing throws a `ZodError` |
| a one-field text role over a parent's reference is refused at resolve time, naming each missing field | parsing the child throws a `ZodError` |
| a one-field camera preset over a parent's reference is refused at resolve time, naming each missing field | parsing the child throws a `ZodError` |
| a theme that states one field of a text role is created | 400 "The theme does not match the theme schema" |
| a one-field text role over a parent's reference is refused with each missing field's token path | 400 with message "The theme does not match the theme schema" and path `other.video.semantic.text.graphic.body` |
| saving a custom theme keeps a one-field text role the draft does not touch | parsing the saved document throws a `ZodError` |

The two root-rule guards (1d, 1e) and tests 8 and 9 pass. Any other failure: stop and debug with `superpowers:systematic-debugging` before going on.

- [ ] **Step 7: Thread `isComplete` into `_compositeSchema` (`VideoThemeSchemas.ts`)**

Replace `_compositeSchema` with:

```ts
/**
 * A composite token: an object of its fields, or a reference. Only a complete
 * theme must state each required field; a sparse one may state any of them.
 */
function _compositeSchema({
  kind,
  tier,
  isComplete,
}: Readonly<{
  kind: CompositeTokenKind;
  tier: SchemaTier;
  isComplete: boolean;
}>): z.ZodType {
  const spec = COMPOSITE_TOKEN_FIELDS[kind];
  const required = new Set<string>(spec.required);
  const fields: Readonly<Record<string, FieldSpec>> = spec.fields;
  const shape = makeObjectFromEntries(
    Object.entries(fields).map(([name, field]) => {
      const schema = _fieldSchema({
        field,
        tier,
      });
      return [
        name,
        isComplete && required.has(name) ? schema : schema.optional(),
      ];
    }),
  );
  return _union([z.strictObject(shape), tokenReferenceSchema]);
}
```

In `_leafSchema`, add `isComplete` to the parameters and pass it on:

```ts
function _leafSchema({
  definition,
  tier,
  isComplete,
}: Readonly<{
  definition: TokenDefinition;
  tier: SchemaTier;
  isComplete: boolean;
}>): z.ZodType {
```

and, further down in the same function:

```ts
  if (TokenDefinitions.isCompositeTokenKind(definition.kind)) {
    return _compositeSchema({
      kind: definition.kind,
      tier,
      isComplete,
    });
  }
```

In `_nodeSchema`, pass `isComplete` to both `_leafSchema` calls:

```ts
  if (TokenDefinitions.isTokenDefinition(node)) {
    return _leafSchema({
      definition: node,
      tier,
      isComplete,
    }).meta(_tokenMeta(node));
  }
  return TokenDefinitions.isTokenScale(node)
    ? z.record(
        scaleKeySchema,
        _leafSchema({
          definition: node.scale,
          tier,
          isComplete,
        }).meta(_tokenMeta(node.scale)),
      )
```

- [ ] **Step 8: Update the four docstrings (`VideoThemeSchemas.ts`)**

Replace `/** A sparse fragment: what a per-item override or an unsaved draft holds. */` (above `videoThemePatchSchema`) with:

```ts
/**
 * A sparse fragment: what a per-item override or an unsaved draft holds. A
 * composite token in it may state any of its fields, such as only a text
 * role's `letterSpacing`.
 */
```

Replace the docstring above `videoThemeDocumentSchema` with:

```ts
/**
 * A theme file as a schema, for composing into larger messages. It applies
 * the same rule as `parseVideoThemeDocument`: a theme with `extends` may state
 * one field of a composite token, and a theme without it must define every
 * token and every required field of each composite.
 */
```

Replace the docstring above `_parseVideoThemeDocument` with:

```ts
/**
 * Validates a theme file. A theme that names `extends` may be sparse, down to
 * one field of a composite token such as a text role's `lineHeight`. A theme
 * without it must define every token and every required field of each
 * composite, so it can stand alone. Resolving refuses a merged theme whose
 * composite still lacks a required field, naming each missing field. Throws a
 * `ZodError` whose issue paths name the offending tokens. Use it before
 * resolving or saving any theme that did not come from this process.
 */
```

Replace the docstring above `_makeJsonSchema` with:

```ts
/**
 * The JSON Schema for theme files, with every token's label, description,
 * unit, surface, and editor control. Served to theme generators such as
 * `/impeccable` so they can write valid themes without reading this code. It
 * describes a sparse theme, so every composite field is optional in it, and it
 * cannot express that a theme without `extends` states each composite in full.
 */
```

Nothing else in the file changes (M11-D2). `COMPOSITE_TOKEN_FIELDS` and the resolver are not touched (M11-D3).

- [ ] **Step 9: Run the nine tests GREEN**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts scripts/showcase/createThemeStore/createThemeStore.test.ts src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts > "$EVIDENCE/task2-green.log" 2>&1; echo "exit=$?"; grep -E "^ℹ (tests|pass|fail) " "$EVIDENCE/task2-green.log"
```

Expected: `exit=0`, `ℹ tests 68`, `ℹ pass 68`, `ℹ fail 0` (measured).

- [ ] **Step 10: Run the schema guards**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/mergeVideoThemeLayers/mergeVideoThemeLayers.test.ts src/videoTheme/mergeVideoThemeLayers/mergeVideoThemePatches/mergeVideoThemePatches.test.ts src/videoTheme/mergeVideoThemeLayers/getExtendsChainFromThemeId/getExtendsChainFromThemeId.test.ts scripts/showcase/handleThemeRequest/handleThemeRequest.test.ts src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.edits.test.ts src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.export.test.ts src/videoThemeEditor/DraftThemeResolution/DraftThemeResolution.test.ts src/videoThemeEditor/buildThemeJsonFromDraft/buildThemeJsonFromDraft.test.ts src/videoThemeEditor/__tests__/capabilityGuidanceIgnoresWording.integration.test.ts src/videoThemeEditor/TokenRow/TokenRow.test.tsx > "$EVIDENCE/task2-guards.log" 2>&1; echo "exit=$?"; grep -E "^ℹ (tests|pass|fail) " "$EVIDENCE/task2-guards.log"
```

Expected: `exit=0`, `ℹ fail 0`. The existing test "saving replaces a composite token instead of merging its fields" and the JSON Schema description test stay green.

- [ ] **Step 11: Capture after the schema change**

```bash
node --import tsx "$EVIDENCE/capture.mts" "$EVIDENCE/after-schema.json" > "$EVIDENCE/after-schema-capture.log" 2>&1; echo "capture exit=$?"
node "$EVIDENCE/compareCaptures.cjs" "$EVIDENCE/baseline.json" "$EVIDENCE/after-schema.json"; echo "compare exit=$?"
```

Expected: `35 cases 0 differ`, `compare exit=0` (measured). Any differing scope: stop and ask the controller.

- [ ] **Step 12: Per-task checks (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes && pnpm type-check:video-producer > "$EVIDENCE/task2-typecheck.log" 2>&1; echo "typecheck exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes && ./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error apps/ava-video-producer/src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.ts apps/ava-video-producer/src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts apps/ava-video-producer/src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts apps/ava-video-producer/scripts/showcase/createThemeStore/createThemeStore.test.ts apps/ava-video-producer/src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts; echo "oxlint exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes && pnpm format:oxfmt --check apps/ava-video-producer/src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.ts apps/ava-video-producer/src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts apps/ava-video-producer/src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts apps/ava-video-producer/scripts/showcase/createThemeStore/createThemeStore.test.ts apps/ava-video-producer/src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts; echo "format exit=$?"
```

Run them one after the other. Expected: all three `exit=0` (measured: type check about 35 seconds).

- [ ] **Step 13: Commit**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes
git add apps/ava-video-producer/src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.ts apps/ava-video-producer/src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts apps/ava-video-producer/src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts apps/ava-video-producer/scripts/showcase/createThemeStore/createThemeStore.test.ts apps/ava-video-producer/src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts
git commit -m "feat(ava-video-producer): let a theme that extends another state one field of a composite token" -m "A composite's required fields now bind only a theme without extends. Item overrides, drafts and themes that extend another may state any field, and resolving still refuses a merged composite that lacks one, naming each missing field." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Trim the Studio themes: test 10, then the trim script

help-me-pick: implement L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:**
- Create: `src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts`
- Modify (by script only): `themes/figtree-studio.theme.json`, `themes/inter-studio.theme.json`

Never edit the two theme files by hand. Task 2 must be committed first: the trimmed files are refused by the start revision's schema, and `BUILT_IN_VIDEO_THEMES` parses them at module load.

- [ ] **Step 1: Write test 10**

Create `src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts` (it sits beside `studioFontAdmission.integration.test.ts`, which also spans several modules):

```ts
/**
 * The Studio themes state only what differs from `classic` in each text role,
 * so a change to a `classic` role's size, weight or colour reaches both.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getValueAtPath } from "../../getValueAtPath";
import { makeResolvedVideoThemeFromLibrary } from "../../makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { BUILT_IN_VIDEO_THEMES } from "../../makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { mergeVideoThemePatches } from "../../mergeVideoThemeLayers/mergeVideoThemePatches/mergeVideoThemePatches";
import type {
  ResolvedTypeStyle,
  VideoThemeDocument,
  VideoThemeLibrary,
} from "../../videoTheme.types";

type RoleFields = Readonly<Record<string, string>>;

const STUDIO_THEME_IDS = ["figtree-studio", "inter-studio"] as const;
const TEXT_GROUPS = ["graphic", "stage"] as const;
const COMPARED_FIELDS = ["fontSize", "fontWeight", "color"] as const;
// Two valid references per field. A moved role takes the one it does not
// hold, so every role moves and stays valid.
const FIELD_MOVES = [
  ["size", "$fontSizes.md", "$fontSizes.lg"],
  ["weight", "$atomic.fontWeight.medium", "$atomic.fontWeight.semibold"],
  ["color", "$color.accent", "$color.highlight"],
] as const;

function _moveRole(role: RoleFields): RoleFields {
  return Object.fromEntries(
    FIELD_MOVES.map(([field, first, second]) => {
      return [field, role[field] === first ? second : first];
    }),
  );
}
function _moveRoles(
  roles: Readonly<Record<string, RoleFields>>,
): Readonly<Record<string, RoleFields>> {
  return Object.fromEntries(
    Object.entries(roles).map(([name, role]) => {
      return [name, _moveRole(role)];
    }),
  );
}
// The built-in library with every `classic` text role's size, weight and
// colour moved to another valid reference.
function _makeLibraryWithMovedClassic(): VideoThemeLibrary {
  const classic = BUILT_IN_VIDEO_THEMES.get("classic");
  assert.ok(classic);
  const text = Object.fromEntries(
    TEXT_GROUPS.map((group) => {
      const roles = getValueAtPath({
        source: classic,
        path: ["other", "video", "semantic", "text", group],
      }) as Readonly<Record<string, RoleFields>>;
      return [group, _moveRoles(roles)];
    }),
  );
  const moved: VideoThemeDocument = {
    ...classic,
    other: mergeVideoThemePatches(
      { other: classic.other },
      { other: { video: { semantic: { text } } } },
    ).other,
  };
  return new Map<string, VideoThemeDocument>([
    ...BUILT_IN_VIDEO_THEMES,
    ["classic", moved],
  ]);
}
// Each Studio text role field that does not equal the same `classic` field.
function _listFieldsThatDifferFromClassic(
  library: VideoThemeLibrary,
): string[] {
  const classic = makeResolvedVideoThemeFromLibrary({
    library,
    themeId: "classic",
  }).semantic.text;
  return STUDIO_THEME_IDS.flatMap((themeId) => {
    const studio = makeResolvedVideoThemeFromLibrary({ library, themeId })
      .semantic.text;
    return TEXT_GROUPS.flatMap((group) => {
      const studioRoles: Readonly<Record<string, ResolvedTypeStyle>> =
        studio[group];
      return Object.entries(classic[group]).flatMap(([name, classicRole]) => {
        return COMPARED_FIELDS.filter((field) => {
          return studioRoles[name]?.[field] !== classicRole[field];
        }).map((field) => {
          return `${themeId} text.${group}.${name}.${field}`;
        });
      });
    });
  });
}

test("both Studio themes take every text role's size, weight and colour from classic", () => {
  assert.deepEqual(
    _listFieldsThatDifferFromClassic(_makeLibraryWithMovedClassic()),
    [],
  );
});
```

The expected values come from resolving the moved `classic`, never from hard-coded pixels. `lineHeight`, `numeric` and `family` are left out on purpose: the Studio themes set them.

- [ ] **Step 2: Format and run test 10 RED**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes && pnpm format:oxfmt apps/ava-video-producer/src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes/apps/ava-video-producer && node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts > "$EVIDENCE/task3-red.log" 2>&1; echo "exit=$?"; grep -E "^ℹ (tests|pass|fail) |figtree-studio text.graphic.eyebrow" "$EVIDENCE/task3-red.log" | head -6
```

(The second line needs the shared setup's `EVIDENCE` variable: run the shared setup first.) Expected: `exit=1`, `ℹ tests 1`, `ℹ fail 1`, and the failure lists frozen fields starting with `'figtree-studio text.graphic.eyebrow.fontSize'`, `'figtree-studio text.graphic.eyebrow.fontWeight'`, `'figtree-studio text.graphic.eyebrow.color'` (measured; the spec's prototype counted 146 of 147 fields frozen per theme).

- [ ] **Step 3: Check the start digests of the two theme files**

```bash
shasum -a 256 themes/figtree-studio.theme.json themes/inter-studio.theme.json
```

Expected:

```text
9649c97f27c2dc34dfdf15958aad9a8a14dfb7ee455f942fa23552f111b6285b  themes/figtree-studio.theme.json
8f30be30c611c891bc61071a2a9fc1d6ad06357cc2bb385ed04b0a7a16e3386a  themes/inter-studio.theme.json
```

Any other digest: stop and ask the controller.

- [ ] **Step 4: Write the trim script outside the repository**

Create `$EVIDENCE/trimStudioThemes.mjs` with exactly:

```js
// Trims the Studio themes' text roles to the fields that differ from the
// merged layers below them. Kept outside the repository. Usage:
//   node trimStudioThemes.mjs <themes directory>
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

const TARGETS = ["figtree-studio", "inter-studio"];
const DOCUMENT_ONLY_KEYS = ["$schema", "schemaVersion", "id", "label", "extends", "overrides"];
const directory = process.argv[2];
if (!directory) {
  throw new Error("Usage: node trimStudioThemes.mjs <themes directory>");
}
const files = new Map(
  readdirSync(directory)
    .filter((name) => name.endsWith(".theme.json"))
    .map((name) => {
      const text = readFileSync(join(directory, name), "utf8");
      return [JSON.parse(text).id, { name, text }];
    }),
);
const documents = new Map([...files].map(([id, file]) => [id, JSON.parse(file.text)]));
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
// The same rule as mergeVideoThemePatches: objects merge, anything else replaces.
const merge = (base, patch) => ({
  ...base,
  ...Object.fromEntries(
    Object.entries(patch).map(([key, value]) => [
      key,
      isObject(value) && isObject(base[key]) ? merge(base[key], value) : value,
    ]),
  ),
});
const toPatch = (document) =>
  Object.fromEntries(Object.entries(document).filter(([key]) => !DOCUMENT_ONLY_KEYS.includes(key)));
const chainOf = (id) => {
  const document = documents.get(id);
  return document.extends ? [...chainOf(document.extends), document] : [document];
};
const mergeLayers = (layers) => layers.reduce((merged, layer) => merge(merged, layer), {});
const textOf = (patch) => patch?.other?.video?.semantic?.text ?? {};
// Every key a layer sets outside `other.video.semantic.text` is kept whole.
const assertOnlyTextComposites = (patch, label) => {
  const semantic = patch?.other?.video?.semantic ?? {};
  const extra = Object.keys(semantic).filter((key) => key !== "text");
  if (extra.length > 0) {
    throw new Error(`${label} sets composites outside text: ${extra.join(", ")}`);
  }
};
// Drops each role field whose raw value deep-equals the same field below.
const trimText = (text, below) => {
  let dropped = 0;
  const trimmed = Object.fromEntries(
    Object.entries(text).map(([group, roles]) => [
      group,
      Object.fromEntries(
        Object.entries(roles).flatMap(([role, value]) => {
          const lower = below[group]?.[role];
          if (!isObject(value) || !isObject(lower)) {
            return [[role, value]];
          }
          const kept = Object.entries(value).filter(([field, fieldValue]) => !isDeepStrictEqual(fieldValue, lower[field]));
          dropped += Object.keys(value).length - kept.length;
          return kept.length > 0 ? [[role, Object.fromEntries(kept)]] : [];
        }),
      ),
    ]),
  );
  return { trimmed, dropped };
};
const withText = (patch, text) => ({
  ...patch,
  other: { ...patch.other, video: { ...patch.other.video, semantic: { ...patch.other.video.semantic, text } } },
});
TARGETS.forEach((id) => {
  const document = documents.get(id);
  const chain = chainOf(id);
  const classic = documents.get("classic");
  const lowerLayers = [classic, ...chain.slice(0, -1).filter((layer) => layer !== classic)].map(toPatch);
  assertOnlyTextComposites(document, id);
  const theme = trimText(textOf(document), textOf(mergeLayers(lowerLayers)));
  const themeMerged = mergeLayers([...lowerLayers, toPatch(document)]);
  let overrideDropped = 0;
  const overrides = document.overrides
    ? Object.fromEntries(
        Object.entries(document.overrides).map(([itemId, override]) => {
          assertOnlyTextComposites(override, `${id} override ${itemId}`);
          const result = trimText(textOf(override), textOf(themeMerged));
          overrideDropped += result.dropped;
          return [itemId, withText(override, result.trimmed)];
        }),
      )
    : undefined;
  const trimmedDocument = {
    ...withText(document, theme.trimmed),
    ...(overrides ? { overrides } : {}),
  };
  const output = `${JSON.stringify(trimmedDocument, null, 2)}\n`;
  const file = files.get(id);
  writeFileSync(join(directory, file.name), output);
  const lines = (text) => text.split("\n").length - 1;
  console.log(`${id} theme fields dropped ${theme.dropped} override fields dropped ${overrideDropped} lines ${lines(file.text)} -> ${lines(output)}`);
});
```

It applies the spec's trim rule (design 3): a theme's own role fields are compared with `classic` merged with the `extends` chain; an override's role fields with that merge plus the theme itself (the theme's own overrides are the only ones that apply, as `mergeVideoThemeLayers` does). Comparison is on raw values. Key order is preserved and files are written as `JSON.stringify(document, null, 2)` plus a newline, the format both files use today.

- [ ] **Step 5: Run the trim**

```bash
node "$EVIDENCE/trimStudioThemes.mjs" themes | tee "$EVIDENCE/trim.log"; shasum -a 256 themes/figtree-studio.theme.json themes/inter-studio.theme.json; git status --short
```

Expected (measured on copies):

```text
figtree-studio theme fields dropped 166 override fields dropped 0 lines 374 -> 208
inter-studio theme fields dropped 166 override fields dropped 18 lines 458 -> 274
ccd65a03f44b24edaa8be226a8a6e6cd12d829d3ca6bfcccda4d8755b42fc4a1  themes/figtree-studio.theme.json
55a561613d88b35670e9598ada8367de3e4f531a2039f45fbe415c399a42a8fb  themes/inter-studio.theme.json
```

and `git status --short` lists only the two theme files and the new test file. Any other result: restore both files with `git checkout -- themes/figtree-studio.theme.json themes/inter-studio.theme.json` and ask the controller.

- [ ] **Step 6: Check the trim against the spec's table**

Create `$EVIDENCE/checkTrim.cjs` with exactly:

```js
// Prints each Studio theme's text roles grouped by the fields they keep, then
// inter-studio's overrides. Usage: node checkTrim.cjs <themes directory>
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const directory = process.argv[2];
["figtree-studio", "inter-studio"].forEach((id) => {
  const document = JSON.parse(readFileSync(join(directory, `${id}.theme.json`), "utf8"));
  const groups = new Map();
  Object.entries(document.other.video.semantic.text).forEach(([group, roles]) => {
    Object.entries(roles).forEach(([role, value]) => {
      const key = JSON.stringify(value);
      groups.set(key, [...(groups.get(key) ?? []), `${group}.${role}`]);
    });
  });
  console.log(`${id}: ${Object.keys(document.other.video.semantic).join(",")}`);
  [...groups].forEach(([key, roles]) => {
    console.log(`  ${key} => ${roles.join(" ")}`);
  });
  if (document.overrides) {
    Object.entries(document.overrides).forEach(([itemId, override]) => {
      console.log(`  override ${itemId}: ${JSON.stringify(override.other.video.semantic.text)}`);
    });
  }
});
```

Run:

```bash
node "$EVIDENCE/checkTrim.cjs" themes | tee "$EVIDENCE/trim-check.log"
```

Expected exactly (measured; it matches design 3's table and its four one-field overrides):

```text
figtree-studio: text
  {"family":"$atomic.fontFamily.primary"} => graphic.eyebrow graphic.heading graphic.body graphic.label graphic.caption graphic.display graphic.title graphic.panelTitle graphic.cardTitle graphic.itemLabel graphic.choice graphic.secondary graphic.note graphic.smallCaption graphic.mark stage.subtitle stage.evidence stage.sharedObject stage.thesisEmphasis stage.floatingLabel stage.kicker stage.caption stage.sceneBody stage.cardTitle stage.windowHeadline stage.barLabel stage.appTitle stage.appBody stage.wordmark
  {"family":"$atomic.fontFamily.code","lineHeight":"$lineHeights.lg"} => graphic.detail graphic.meta graphic.field graphic.code stage.command stage.windowSubtitle
  {"family":"$atomic.fontFamily.code","lineHeight":"$lineHeights.lg","numeric":"tabular-nums"} => graphic.pill graphic.footnote graphic.lineNumber
  {"family":"$atomic.fontFamily.primary","lineHeight":"$lineHeights.122"} => graphic.question stage.heading stage.thesis stage.title stage.sceneHeading stage.badge
  {"family":"$atomic.fontFamily.primary","numeric":"tabular-nums"} => graphic.data graphic.figure graphic.value
  {"family":"$atomic.fontFamily.primary","lineHeight":"$lineHeights.sm","numeric":"tabular-nums"} => stage.figure stage.heroFigure
inter-studio: text
  {"family":"$atomic.fontFamily.primary"} => graphic.eyebrow graphic.heading graphic.body graphic.label graphic.caption graphic.display graphic.title graphic.panelTitle graphic.cardTitle graphic.itemLabel graphic.choice graphic.secondary graphic.note graphic.smallCaption graphic.mark stage.subtitle stage.evidence stage.sharedObject stage.thesisEmphasis stage.floatingLabel stage.kicker stage.caption stage.sceneBody stage.cardTitle stage.windowHeadline stage.barLabel stage.appTitle stage.appBody stage.wordmark
  {"family":"$atomic.fontFamily.code","lineHeight":"$lineHeights.lg"} => graphic.detail graphic.meta graphic.field graphic.code stage.command stage.windowSubtitle
  {"family":"$atomic.fontFamily.code","lineHeight":"$lineHeights.lg","numeric":"tabular-nums"} => graphic.pill graphic.footnote graphic.lineNumber
  {"family":"$atomic.fontFamily.primary","lineHeight":"$lineHeights.122"} => graphic.question stage.heading stage.thesis stage.title stage.sceneHeading stage.badge
  {"family":"$atomic.fontFamily.primary","numeric":"tabular-nums"} => graphic.data graphic.figure graphic.value
  {"family":"$atomic.fontFamily.primary","lineHeight":"$lineHeights.sm","numeric":"tabular-nums"} => stage.figure stage.heroFigure
  override word-reveal: {"graphic":{"title":{"letterSpacing":"$atomic.letterSpacing.wordReveal"}}}
  override status-cycle: {"graphic":{"secondary":{"letterSpacing":"$atomic.letterSpacing.slight"}}}
  override sealed-handoff: {"graphic":{"data":{"letterSpacing":"$atomic.letterSpacing.headline"}}}
  override publication-snapshot-slice: {"graphic":{"data":{"family":"$atomic.fontFamily.compact"}}}
```

Also confirm with `git diff -- themes/` that only text role fields and override fields were removed: `fontFamily`, `fontFamilyMonospace`, `headings`, `atomic`, `components` and the document keys are unchanged.

- [ ] **Step 7: Run test 10 GREEN and the Studio guards**

```bash
node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts src/videoTheme/builtInVideoThemes/__tests__/studioFontAdmission.integration.test.ts src/videoTheme/builtInVideoThemes/builtInVideoThemes.test.ts src/videoTheme/TextContrast/TextContrast.test.ts src/textMetrics/theme/getTextStyleFromTypeStyle/__tests__/getTextStyleFromTypeStyle.themes.test.ts src/__tests__/curated-fonts-follow-a-sentinel-theme.integration.test.tsx scripts/videoTheme/__tests__/every-token-has-a-reader/every-token-has-a-reader.integration.test.tsx src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts src/videoThemeEditor/TokenRow/TokenRow.test.tsx > "$EVIDENCE/task3-green.log" 2>&1; echo "exit=$?"; grep -E "^ℹ (tests|pass|fail) " "$EVIDENCE/task3-green.log"
```

Expected: `exit=0`, `ℹ fail 0`. Test 9 now runs against the trimmed `inter-studio`. If `builtInVideoThemes.test.ts` fails with `ERR_MODULE_NOT_FOUND` for `src/gallery/theme-colors.json`, rerun Task 1 Step 5 and this step.

- [ ] **Step 8: Capture after the trim**

```bash
node --import tsx "$EVIDENCE/capture.mts" "$EVIDENCE/after-trim.json" > "$EVIDENCE/after-trim-capture.log" 2>&1; echo "capture exit=$?"
node "$EVIDENCE/compareCaptures.cjs" "$EVIDENCE/baseline.json" "$EVIDENCE/after-trim.json"; echo "compare exit=$?"
```

Expected: `35 cases 0 differ`, `compare exit=0` (measured). This covers `classic` and its 26 overrides, `avandar`, `starter`, `figtree-studio`, `inter-studio` and the four `inter-studio` overrides, hashes included. Any differing scope: stop and ask the controller.

- [ ] **Step 9: Per-task checks (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes && pnpm type-check:video-producer > "$EVIDENCE/task3-typecheck.log" 2>&1; echo "typecheck exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes && ./node_modules/.bin/oxlint --report-unused-disable-directives-severity=error apps/ava-video-producer/src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts; echo "oxlint exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes && pnpm format:oxfmt --check apps/ava-video-producer/src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts; echo "format exit=$?"
```

Expected: all three `exit=0`.

- [ ] **Step 10: Commit**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes
git add apps/ava-video-producer/themes/figtree-studio.theme.json apps/ava-video-producer/themes/inter-studio.theme.json apps/ava-video-producer/src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts
git commit -m "refactor(ava-video-producer): trim the Studio themes to the fields that differ from classic" -m "Each figtree-studio and inter-studio text role now states its family and only the line height and numeric style that differ from classic, and inter-studio's four item overrides state one field each. Every built-in theme and override scope resolves to the same values and hash as before. A new test checks both themes follow classic's sizes, weights and colours." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Docs: sparse composites, the trimmed Studio themes and the new guard

help-me-pick: technical-writing L2 (hours=0.5 cause=known material=familiar stakes=none verified=no)

High-risk: no

**Files:**
- Modify: `docs/video-theme.md` (lines 75, 80, after 125, 159, and the Checks table after 174)
- Modify: `docs/theme-coverage/README.md` (line 26 and the "How the guards work" table after line 40)

- [ ] **Step 1: Write the doc edit script outside the repository**

Create `$EVIDENCE/editM11Docs.py` with exactly:

```python
"""Applies the M11 doc edits. Run from apps/ava-video-producer."""
from pathlib import Path

THEME_DOC = Path("docs/video-theme.md")
COVERAGE_DOC = Path("docs/theme-coverage/README.md")


def replace_once(text, old, new):
    count = text.count(old)
    if count != 1:
        raise SystemExit(f"expected one match, found {count}: {old[:70]}")
    return text.replace(old, new)


def padded_row(guard, proves, widths):
    cells = [f" {guard} ".ljust(widths[0]), f" {proves} ".ljust(widths[1])]
    if any(len(cell) > width for cell, width in zip(cells, widths)):
        raise SystemExit("a new cell is wider than its column")
    return f"|{cells[0]}|{cells[1]}|"


theme = THEME_DOC.read_text()
theme = replace_once(
    theme,
    "- A theme that names `extends` may be sparse. One without it must define every token.",
    "- A theme that names `extends` may be sparse, down to one field of a composite token: a text role may state only its `lineHeight`. Item overrides and unsaved drafts follow the same rule. A theme without `extends` must define every token and every required field of each composite token (`family`, `size`, `weight`, and `color` for a text role). The merged theme must still give each composite its required fields: a sparse role placed over a role its parent sets to a reference replaces that reference, so the theme fails to resolve and each missing field is reported at its path, such as `text.graphic.body.size`.",
)
theme = replace_once(
    theme,
    "route every graphic and stage role to those curated static faces, declare supported line heights (`>= 1.22` for primary roles, `1.25` for `stage.figure`/`stage.heroFigure`, `1.35` for JetBrains Mono roles whose metric minimum is `1.32em`), set `numeric: \"tabular-nums\"` on numeric/counter roles, and set `DecisionFork.lineGap: 6`. `inter-studio` also declares scoped tracking overrides for `word-reveal` (`-0.045em`), `status-cycle` (`-0.01em`), and `sealed-handoff` (`-0.02em`).",
    "and each text role states only what differs from `classic`: its `family`, which routes every graphic and stage role to those curated static faces, a supported line height where one is needed (`>= 1.22` for primary roles, `1.25` for `stage.figure`/`stage.heroFigure`, `1.35` for JetBrains Mono roles whose metric minimum is `1.32em`), and `numeric: \"tabular-nums\"` on numeric/counter roles. Sizes, weights, and colours follow `classic`. Both also set `DecisionFork.lineGap: 6`. `inter-studio` also declares four one-field item overrides: tracking for `word-reveal` (`-0.045em`), `status-cycle` (`-0.01em`), and `sealed-handoff` (`-0.02em`), and the `atomic.fontFamily.compact` face (Figtree Studio) for `text.graphic.data` in `publication-snapshot-slice`.",
)
theme = replace_once(
    theme,
    "A new theme made from a custom theme is a full copy with the draft folded in, overrides included.\n",
    "A new theme made from a custom theme is a full copy with the draft folded in, overrides included.\n"
    "   - Editing one field of a text role, or of any other composite token, saves the whole token as the preview resolved it, inherited fields included, so that token stops following the theme it extends. Tokens the draft does not touch are saved as the file states them: a role that states only its `lineHeight` still states only that.\n",
)
theme = replace_once(
    theme,
    "Keep graphic text on measured fonts and every text role at WCAG AA against its ground.",
    "Keep graphic text on measured fonts and every text role at WCAG AA against its ground. A composite token may state only the fields that differ from what it extends, such as a text role's `lineHeight`. The JSON Schema marks every composite field optional, and cannot express that a theme without `extends` must state each composite in full.",
)
anchor = next(
    line
    for line in theme.split("\n")
    if line.startswith("| `src/videoTheme/TextContrast/TextContrast.test.ts` and ")
)
widths = [len(cell) for cell in anchor.split("|")[1:3]]
row = padded_row(
    "`src/videoTheme/builtInVideoThemes/__tests__/studioThemesFollowClassic.integration.test.ts`",
    "Every `figtree-studio` and `inter-studio` text role takes its size, weight, and colour from `classic`: when every `classic` text role moves to another size, weight, and colour, each Studio role resolves to the moved values. A Studio theme that restates one of those fields fails it",
    widths,
)
theme = replace_once(theme, anchor + "\n", anchor + "\n" + row + "\n")
THEME_DOC.write_text(theme)

coverage = COVERAGE_DOC.read_text()
coverage = replace_once(
    coverage,
    "A renderer must read it in the same change, or the reader audit fails.",
    "A renderer must read it in the same change, or the reader audit fails. A new text role also needs its `family`, and any field a curated face needs such as a supported `lineHeight`, in `themes/figtree-studio.theme.json` and `themes/inter-studio.theme.json`. Those themes state only what differs from `classic`, and the Studio admission test fails until both route the new role to a curated face.",
)
font_gate_row = next(
    line
    for line in coverage.split("\n")
    if line.startswith("| Font asset, oracle, and studio admission gates ")
)
coverage = replace_once(
    coverage,
    font_gate_row + "\n",
    font_gate_row
    + "\n"
    + "| Studio themes follow `classic` (`studioThemesFollowClassic`) | A `figtree-studio` or `inter-studio` text role that restates a `classic` role's size, weight, or colour, so a later change to that `classic` role would not reach it |\n",
)
COVERAGE_DOC.write_text(coverage)
print("docs edited")
```

- [ ] **Step 2: Run it and review the diff**

```bash
python3 "$EVIDENCE/editM11Docs.py"; git diff --stat -- docs/; git diff -- docs/ | grep -c "$(printf '\342\200\224')"
```

Expected: `docs edited`; `docs/video-theme.md` with 5 insertions and 3 deletions and `docs/theme-coverage/README.md` with 2 insertions and 1 deletion (measured on copies); `0` (the last command counts em dashes, U+2014). If the script stops with "expected one match", M5 or another change moved an anchor: stop and ask the controller rather than editing by hand.

Read the rendered changes against the spec's "Docs to update" table:

| Spec row | Where it landed |
| --- | --- |
| `docs/video-theme.md:75` sparse rule | Line 75 |
| `docs/video-theme.md:80` Studio themes, including `publication-snapshot-slice` (M11-D13) | Line 80 |
| Editor save note | New sub-bullet after line 125 |
| `/impeccable` step 2 | Line 160 |
| Checks table, test 10 | New row after the `TextContrast` / `studioFontAdmission` row |
| `docs/theme-coverage/README.md` "How the guards work" | New row after the font gate row |
| `docs/theme-coverage/README.md:26` step 3 | Line 26 |

`apps/ava-video-producer/AGENTS.md` and `docs/video-producer-nomenclature.md` do not change (spec).

- [ ] **Step 3: Commit**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes
git add apps/ava-video-producer/docs/video-theme.md apps/ava-video-producer/docs/theme-coverage/README.md
git commit -m "docs(ava-video-producer): describe sparse composite tokens and the trimmed Studio themes" -m "The theme rules say a theme that extends another may state one field of a composite token, the Studio paragraph lists what each text role still states and all four inter-studio overrides, the editor notes say an edited role saves whole, and both guard tables list the new Studio follows classic test." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Checkpoint: full suite, type check, strict lint, formatting

help-me-pick: agents-following-long-procedures L1 (hours=0.75 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none unless a check fails.

- [ ] **Step 1: Full producer suite (alone, about 15 to 18 minutes)**

```bash
pnpm test > "$EVIDENCE/final-producer-suite.log" 2>&1; echo "exit=$?"; grep -E "ℹ (tests|pass|fail|cancelled|skipped|todo) " "$EVIDENCE/final-producer-suite.log"
```

Run it in the background if the shell limit is shorter, and wait for it. Expected: `exit=0`, `ℹ fail 0`. A timing-sensitive failure is rerun alone with the focused command; report both results.

- [ ] **Step 2: Type check and strict lint (repository root, one after the other)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes && pnpm type-check:video-producer > "$EVIDENCE/final-typecheck.log" 2>&1; echo "typecheck exit=$?"
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes && pnpm lint > "$EVIDENCE/final-lint.log" 2>&1; echo "lint exit=$?"; tail -15 "$EVIDENCE/final-lint.log"
```

Expected: both `exit=0`; oxlint reports no errors with unused disable directives as errors, and stylelint passes. The trailing react-doctor step is advisory. The root `pnpm type-check` (`tsc -b`) is not run: no file outside the app changes, and it runs out of memory on this host.

- [ ] **Step 3: Formatting of every touched TypeScript file (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes && git diff --name-only 718834cc83277fd5b86746a5984e4fe6410a2b40..HEAD --diff-filter=AMR -- '*.ts' '*.tsx' '*.mts' | xargs pnpm format:oxfmt --check
```

Expected: all six files formatted.

- [ ] **Step 4: If any check forced a change**

Fix it in its own commit, rerun the failing check, and report the failure, the fix and the rerun. If the fix touched a theme file or `VideoThemeSchemas.ts`, rerun Task 3 Step 8's capture comparison.

---

### Task 6: Design-token end-to-end specs on port 4193

help-me-pick: agents-following-long-procedures L2 (hours=1 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none in the repository. Writes `$EVIDENCE/playwright.m11.config.mts` and logs.

- [ ] **Step 1: Write the temporary Playwright config**

Create `$EVIDENCE/playwright.m11.config.mts` (the `.mts` extension is required: a `.ts` file there loads as CommonJS and fails) with exactly:

```ts
import base from "/Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes/apps/ava-video-producer/playwright.motion.config.ts";

export default {
  ...base,
  testDir: "/Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes/apps/ava-video-producer/tests/e2e",
  use: { ...base.use, baseURL: "http://127.0.0.1:4193" },
};
```

It keeps the committed config's 45 second test timeout, one worker, headless mode and `testMatch`, and changes only the base URL. Never pass `--timeout` above 45000 and never use `--headed`.

- [ ] **Step 2: Serve the showcase on port 4193**

```bash
lsof -nP -iTCP:4193 -sTCP:LISTEN || echo "port 4193 free"
```

Expected: `port 4193 free` (it was on 2026-12-10). If 4193 is taken, stop and ask the controller. Never use 4273 or 4183. Start the server in the background:

```bash
pnpm showcase --port 4193 > "$EVIDENCE/showcase-4193.log" 2>&1 &
echo $! > "$EVIDENCE/showcase-4193.pid"
```

Wait with a Monitor or an until-loop (never a foreground sleep) until `curl -sf -o /dev/null http://127.0.0.1:4193/motion.html && echo up` prints `up`. Then run `mm serve 4193` and record the Tailscale link `https://avandarmini.velociraptor-parrotfish.ts.net:4193/` for the report.

- [ ] **Step 3: Run the editing spec file alone**

```bash
pnpm exec playwright test -c "$EVIDENCE/playwright.m11.config.mts" tests/e2e/design-tokens/design-tokens.editing.spec.ts 2>&1 | tee "$EVIDENCE/e2e-editing.log" | tail -15
```

Wait for it to finish before the next command. Expected: `7 passed`. Record each test's duration from the list reporter. On a failure, keep the log, use `superpowers:systematic-debugging`, and never raise the timeout.

- [ ] **Step 4: Run the fit spec file alone**

```bash
pnpm exec playwright test -c "$EVIDENCE/playwright.m11.config.mts" tests/e2e/design-tokens/design-tokens.fit.spec.ts 2>&1 | tee "$EVIDENCE/e2e-fit.log" | tail -20
```

Expected: `7 passed`, including "save as new theme writes a theme file, and saving it in place then editing shows no changed-on-disk notice". The fourth test, "switching to JetBrains Mono in a motion modal marks background cards stale without crashing the page", may fail only on its stale `[data-catalog-fit-report="true"]` assertion (W16, `tests/e2e/design-tokens/design-tokens.fit.spec.ts` line 129, predates M11 and is out of scope). If it fails, confirm from the log that the failing expectation is that locator, record it as known, and do not fix it: M11 does not touch the spec file. Any other failure is reported as a failure with its log.

- [ ] **Step 5: Stop the server and confirm a clean tree**

```bash
kill "$(cat "$EVIDENCE/showcase-4193.pid")"; mm serve stop 4193; git status --short
```

Expected: `git status --short` prints nothing (the save test removes its temporary `themes/e2e-temporary-*.theme.json` in `finally`). If a temporary theme file remains, delete only that file and report it.

No commit.

---

### Task 7: Font gates, the font input check and the measured line change

help-me-pick: agents-following-long-procedures L1 (hours=0.5 cause=known material=familiar stakes=none verified=yes)

High-risk: no

**Files:** none.

- [ ] **Step 1: Confirm no font input changed**

```bash
git -C ../.. diff --name-only "$START"..HEAD -- apps/ava-video-producer/public/fonts apps/ava-video-producer/src/textMetrics/data apps/ava-video-producer/scripts/fonts apps/ava-video-producer/tests/font-generation apps/ava-video-producer/tests/font-oracle
```

Expected: no output. If anything is listed, stop and ask the controller.

- [ ] **Step 2: Rerun the three font gates once at this head (D7), one after the other**

```bash
RUN_DIR="/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning"; { time pnpm fonts:verify --source-dir "$RUN_DIR/inputs" --python "$RUN_DIR/venv/bin/python" ; } > "$EVIDENCE/fonts-verify.log" 2>&1; echo "exit=$?"; tail -n 4 "$EVIDENCE/fonts-verify.log"
{ time pnpm fonts:test ; } > "$EVIDENCE/fonts-test.log" 2>&1; echo "exit=$?"; grep -E "ℹ (tests|pass|fail|cancelled|skipped|todo) " "$EVIDENCE/fonts-test.log"; tail -n 1 "$EVIDENCE/fonts-test.log"
{ time pnpm fonts:oracle ; } > "$EVIDENCE/fonts-oracle.log" 2>&1; echo "exit=$?"; grep -E "ℹ (tests|pass|fail|cancelled|skipped|todo) " "$EVIDENCE/fonts-oracle.log"; tail -n 1 "$EVIDENCE/fonts-oracle.log"
```

Run each line as its own command. `fonts:oracle` took about 7 minutes at M1: give the call a 600000 ms timeout or run it in the background and wait. Expected: each `exit=0`, `fonts:verify` ends with `Verified 14 pinned font instances.`, and the other two report `ℹ fail 0`. Record the counts and durations. Report that no font asset, metric record, manifest or generator changed (M11-D7). A failure is reported with its log; never loosen a gate.

- [ ] **Step 3: Measure the line change (repository root)**

```bash
cd /Users/pablo/src/worktrees/avandar/feat/fs-m11-studio-themes
S=718834cc83277fd5b86746a5984e4fe6410a2b40
echo "all:    $(git diff --shortstat $S..HEAD)"
echo "code:   $(git diff --shortstat $S..HEAD -- ':(glob)apps/ava-video-producer/src/**' ':(glob)apps/ava-video-producer/scripts/**' ':(exclude,glob)**/__tests__/**' ':(exclude,glob)**/*.test.ts' ':(exclude,glob)**/*.test.tsx' ':(exclude,glob)**/*.md')"
echo "tests:  $(git diff --shortstat $S..HEAD -- ':(glob)**/__tests__/**' ':(glob)**/*.test.ts' ':(glob)**/*.test.tsx')"
echo "themes: $(git diff --shortstat $S..HEAD -- ':(glob)apps/ava-video-producer/themes/**')"
echo "docs:   $(git diff --shortstat $S..HEAD -- ':(glob)**/*.md')"
```

Expected, from the measured prototype: code `1 file changed, 31 insertions(+), 7 deletions(-)`; tests `5 files changed, 482 insertions(+), 4 deletions(-)`; themes `2 files changed, 102 insertions(+), 452 deletions(-)` (net -350, matching the spec); docs the spec, this plan and the two inventory edits. Record all five lines as measured, and compare with the spec's size estimate.

- [ ] **Step 4: Collect the report facts**

Final revision, start revision, the spec and plan paths, each command above with its result, the `$EVIDENCE` file names (including `task2-red.log`, `task2-green.log`, `task3-red.log`, `trim.log`, `trim-check.log`, `start.json`, `after-schema.json` and `after-trim.json` with their `35 cases 0 differ` results), the end-to-end durations, the W16 outcome and the Tailscale link from Task 6, any file changed outside the Files table with a one-sentence reason, and any plan decision P1 to P16 that changed during implementation.

---

## Run by the controller, not a task

- **Finishing a plan.** `avandar-code-review`, then the full `review-prep`, in sequence, per `super-wrapper`. The walkthrough is copied to `docs/code-walkthroughs/<date>_font-system-m11-studio-themes.md` from the reviewed revision, and records the three capture comparisons (35 scopes, hashes included) as the acceptance proof (M11-D6).
- **Not run, with reason (spec):** the conversion gate and the theme parity tool. Every resolved theme scope, `classic` and its 26 overrides included, is identical with identical hashes, and resolved themes are the only theme input drawing reads (M11-D12).

## Final review

help-me-pick: bug-hunting-and-code-review L3 (hours=1.5 cause=unknown material=familiar stakes=none verified=no)

Review the branch from `718834cc8` to HEAD after Task 7.

| Check | How |
| --- | --- |
| One schema rule, nothing else | `VideoThemeSchemas.ts` differs only in the `isComplete` parameter threaded through `_nodeSchema`, `_leafSchema` and `_compositeSchema`, the required test `isComplete && required.has(name)`, and four docstrings. `COMPOSITE_TOKEN_FIELDS` and the resolver have no diff |
| Root rule kept | Tests 1d and 1e passed before and after Task 2 (`task2-red.log`, `task2-green.log`); a theme without `extends` still needs every required composite field through both document schemas |
| Merged themes stay complete | Tests 3, 4 and 6 assert exact `Missing` issues at each field's path for a text role and a camera preset; no new resolver code |
| The editor writer is unchanged (M11-D4) | No file under `src/videoThemeEditor/` other than the saving test differs; tests 7 to 9 pass; "saving replaces a composite token instead of merging its fields" is unchanged |
| Trim is exactly the spec's rule | `trim.log` counts (166 and 166 theme fields, 18 override fields), the trimmed digests of P10, `trim-check.log` equal to design 3's table, and `git diff -- themes/` touching only text role and override fields |
| Nothing resolves differently | `start.json`, `after-schema.json` and `after-trim.json` each compare `35 cases 0 differ` with `baseline.json`, whose digest matched at Task 1 |
| The durable guard fails for the right reason | `task3-red.log` lists frozen size, weight and colour fields before the trim; it passes after |
| Docs travel with the code | The seven spec doc rows land as Task 4 Step 2's table says; no doc still says a sparse theme must restate a text role |
| Repository rules | Test names state their claim, files of 400 lines or fewer (the resolver test at 397), `_` prefixes, block-bodied arrows, no loops, no em dashes, comments with no plan, task or history references, Conventional Commit subjects with the trailer |

## Spec coverage

| Spec item | Task |
| --- | --- |
| Design 1, one rule for every composite kind (M11-D1, M11-D2), docstrings, empty composite accepted (M11-D10), JSON Schema follows the sparse schema (M11-D9) | 2 |
| Design 2, merged theme stays complete with the existing check (M11-D3) | 2 (tests 3, 4, 6) |
| Design 3, trim rule on raw values against the merged layers below (M11-D5), the expected table, the four one-field overrides | 3 |
| Design 4, the editor writer left as it is (M11-D4) | 2 (tests 7 to 9), 6 (save spec) |
| Design 5, capture proof (M11-D6) | 1, 2, 3 |
| New tests 1a to 1e, 2 to 9 | 2 |
| New test 10 | 3 |
| Guards that must stay green | 2 Step 10, 3 Step 7, 5 |
| Docs to update (M11-D13 included) | 4 |
| Verification: evidence copy, start capture | 1 |
| Verification: focused tests, captures after the schema change and after the trim, trim result | 2, 3 |
| Verification: producer type check, strict lint, full suite | 2, 3, 5 |
| Verification: design-token end-to-end specs on 4193, W16 known | 6 |
| Verification: line change | 7 |
| Font gates rerun once at the final head (M11-D7) | 7 |
| No reason code for missing fields (M11-D8), Classic parity by capture (M11-D12), no new end-to-end test (M11-D11) | none (decisions kept: no code) |
| Out of scope list | Ground rule "Scope" |
