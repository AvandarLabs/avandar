# AVA-727 guided rules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use
> superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enforce the phase 4 guided conventions for function length, file
length, named exports, identifier names, handler names, function style, object
type style, explicit `any`, module-boundary types, collection loops, classes,
one component per file and test assertions, so each is reported by
`pnpm lint`, documented on demand, and marked covered in the catalog.

**Architecture:** Oxlint's built-in rules own the conventions they already
express exactly. Conventions whose valid exceptions follow a deterministic
pattern get a custom `avandar/*` rule in `@avandar/lint-typescript/oxlint`
that encodes the pattern, so the codebase carries a reasoned inline disable
only for exceptions no rule can decide. Custom rules print the shared guided
message from `buildDiagnosticMessage`.

**Tech Stack:** Oxlint 1.93 built-in rules and JavaScript plugins,
`oxlint-plugin-eslint`, ESLint `Linter` for custom-rule unit tests, Vitest,
pnpm workspaces.

**Supersedes:** Task 2 of
`docs/superpowers/plans/2026-11-22-oxlint-phase-4-guided-diagnostics.md`.
PR #342 already removed the existing violations. This plan turns the rules on.

## Decisions this plan encodes

| ID | Decision |
| --- | --- |
| C1 | Encode deterministic exception patterns in custom `avandar/*` rules rather than relying on inline disables. |
| C2 | The ETL loader reads a named export matching the script's file name, so pipeline scripts follow named exports only. |
| C3 | Loops kept for sparse-array, early-exit or mid-loop-mutation semantics stay, each with a reasoned disable. |
| C4 | Remaining genuine exceptions are inline `oxlint-disable-next-line <rule> -- <reason>` comments. |
| A2 | Function length skips callbacks passed to test-framework calls. |
| A3 | `require-disable-reason` also covers the built-in rules this plan enables. |
| A4 | Built-in rules keep their messages; the rule-page index maps each built-in rule code to its page. |

## Rule inventory

| Catalog ID | Convention | Implementation | Encoded exceptions | Inline disables expected |
| --- | --- | --- | --- | --- |
| avlint-common-006 | Functions at most 45 lines | `avandar/function-length` wrapping ESLint's `max-lines-per-function` (blank and comment lines excluded) | Callbacks passed directly to `describe`, `suite`, `context`, `it`, `test`, `bench` and the four hooks, including chained forms such as `describe.each(rows)(...)` | 0 |
| avlint-common-007 | Files at most 400 lines, 500 hard | Built-in `max-lines` 400 plus `eslint-js/max-lines` 500 | `*.gen.*` and existing ignore patterns | 0 |
| avlint-ts-020 | Named exports only | Built-in `import/no-default-export` | Overrides: `**/*.config.{js,cjs,mjs,ts,mts,cts}`, `**/*.d.ts`, and the exact tool entry points listed in Task 1 | 0 |
| avlint-common-008 | No `next`, `prev`, `val`, `n`, `matrix` | `avandar/identifier-names` | Object and type property keys; only bindings are reported | 0 |
| avlint-ts-021 | Handlers named `on...`, not `handle...` | `avandar/handler-names` | Library API keys; only variable and function declarations are reported | 0 |
| avlint-ts-023 | Function declaration style | Built-in `func-style` `declaration` with `allowArrowFunctions` | Arrow functions | 0 |
| avlint-ts-024 | `type` over `interface` | `avandar/object-type-style` | `.d.ts`/`.d.mts`/`.d.cts` files, interfaces inside `declare global`, `declare module` or `declare namespace`, interfaces using the polymorphic `this` type, and interfaces a class in the same file `implements` | 2 |
| avlint-ts-025 | No explicit `any` | Built-in `typescript/no-explicit-any` (already on) | None | 0 |
| avlint-ts-030 | Explicit module-boundary types | Built-in `typescript/explicit-module-boundary-types` (already on, off for `.js`) | None | 0 |
| avlint-common-009 | Collection loops need a reason | `avandar/collection-loops` | Loops that `await`, `yield` or `await using` on every pass (body, or a `for` test or update, outside nested functions), `for await`, `while` and `do` loops, and `for` loops that are not a plain zero-based unit-step walk over `.length` | 13 |
| avlint-ts-041 | Classes need a real constraint | `avandar/class-declarations` with a `firstPartySources` option listing the repo's path aliases | Error subclasses, classes extending a class imported from a third-party package, and ambient classes (`declare class`, `.d.ts`, `declare module`, `declare global`) | 0 |
| avlint-ts-033 | One component per file | Built-in `react/no-multi-comp` with `ignoreStateless: false` | None | 0 |
| avlint-common-010 | Tests assert something | Built-in `vitest/expect-expect` | Assertion helpers named `expect*`, `assert*`, `_expect*`, `_assert*` | 0 |

The 15 expected inline disables, each with its reason:

| File | Rule | Reason |
| --- | --- | --- |
| `apps/ava-video-producer/src/stock/presets/ComputeCapacityConsolidation/findJobRoute.ts` | collection-loops | Breadth-first queue grows during the walk |
| `src/workers/pdfSniff/assembleLabels/assembleLabels.ts` | collection-loops | Nested pair search exits at the first match |
| `scripts/ai-eval/grading/ResultChecks.ts` (`_anyOf`) | collection-loops | Lazy verdicts stop at the first pass |
| `apps/ava-video-producer/src/videoTheme/VideoThemeHashes/VideoThemeHashes.ts` | collection-loops | Character scan |
| `packages/shared/utils/src/encoding/base64ToUint8/base64ToUint8.ts` | collection-loops | Character scan |
| `shared/agent/pageContext/agentBlockText.ts` | collection-loops | Character scan |
| `shared/connectors/open-data/acquireOpenDataColumnTypeSample/acquireOpenDataColumnTypeSample.ts` | collection-loops | Character scan |
| `packages/shared/utils/src/guards/isEmptyObject/isEmptyObject.ts` | collection-loops | `for...in` sees inherited enumerable keys and exits early |
| `packages/shared/utils/src/objects/objectFilter/objectFilter.ts` | collection-loops | Avoids allocating a keys array for large objects |
| `packages/shared/utils/src/objects/objectValuesMap/objectValuesMap.ts` | collection-loops | Avoids allocating a keys array for large objects |
| `packages/shared/utils/src/sets/makeSet/makeSet.ts` | collection-loops | Avoids building an intermediate array for large lists |
| `packages/shared/utils/src/maps/makeIdLookupMap/makeIdLookupMap.ts` | collection-loops | Avoids building an intermediate array for large lists |
| `src/lib/utils/arrays/areArrayContentsEqual/areArrayContentsEqual.ts` | collection-loops | Early exit over sparse-aware iteration |
| `packages/shared/clients/src/Register.types.ts` | object-type-style | Empty interface consumers augment by declaration merging |
| `packages/shared/modules/src/Mixin.types.ts` | object-type-style | Extending interfaces use the polymorphic `this` type |

Line numbers move; locate each by its file and construct.

## Global constraints

- Red-green TDD for every custom rule and for the ETL loader change.
- No rule is fixable. Every custom rule reports once per violation with no fix.
- Every task leaves `pnpm lint` green: enable a rule and add its disables or
  overrides in the same task.
- Comments describe the code, never this plan.
- Stop and profile a task whose warm lint median adds both more than 25
  percent and more than 2 seconds to the preceding row in
  `docs/lint-benchmarks/oxlint-phase-4.md` (baseline
  `phase-4-diagnostic-contract`, 9,610 ms).

## File structure

| Path | Responsibility |
| --- | --- |
| `packages/lint/typescript/src/oxlint/rules/function-length.js` | avlint-common-006 |
| `packages/lint/typescript/src/oxlint/rules/collection-loops.js` | avlint-common-009 |
| `packages/lint/typescript/src/oxlint/rules/class-declarations.js` | avlint-ts-041 |
| `packages/lint/typescript/src/oxlint/rules/identifier-names.js` | avlint-common-008 |
| `packages/lint/typescript/src/oxlint/rules/handler-names.js` | avlint-ts-021 |
| `packages/lint/typescript/src/oxlint/rules/object-type-style.js` | avlint-ts-024 |
| `packages/lint/typescript/src/oxlint/__tests__/<ruleName>.integration.test.ts` | One `Linter`-based test file per custom rule |
| `packages/lint/typescript/src/oxlint/__tests__/nativeGuidedRules.integration.test.ts` | Runs the `oxlint` binary with the root config on fixtures for every rule above |
| `packages/lint/docs/rules/*.md` | One page per rule, plus the README index |
| `packages/node/etl/src/EtlConfig/loadCatalogFieldMapper/loadCatalogFieldMapper.ts` | Named-export mapper contract |
| `packages/node/etl/src/ListingDownload/loadListingDownloadScript/loadListingDownloadScript.ts` | Named-export download-script contract |

---

### Task 1: Built-in rules and their overrides

**Files:**

- Create: `packages/lint/typescript/src/oxlint/__tests__/nativeGuidedRules.integration.test.ts`
- Modify: `.oxlintrc.json`

- [ ] **Step 1: Write failing fixtures** that run `node_modules/.bin/oxlint`
  with the root `.oxlintrc.json` against a temporary directory inside the repo
  root (so path overrides apply) and assert, per rule, exactly one diagnostic
  with the expected code and no fix for each invalid fixture, and none for
  each valid one:
  - `max-lines`: 401 lines reported, 400 not; `eslint-js/max-lines` reports 501.
  - `import/no-default-export`: reported in `src/x.ts`; not in `vite.config.ts`,
    `vitest.supabase.config.ts`, `x.d.ts`, or each listed entry point.
  - `func-style`: `const f = function () {}` reported; arrow not.
  - `react/no-multi-comp`: two function components in one `.tsx` reported.
  - `vitest/expect-expect`: an `it` with no assertion reported; one calling
    `_expectThing()` or `_assertThing()` not.
  - `typescript/no-explicit-any` and `typescript/explicit-module-boundary-types`:
    one invalid and one valid fixture each.
- [ ] **Step 2: Run** `pnpm vitest run packages/lint/typescript/src/oxlint/__tests__/nativeGuidedRules.integration.test.ts`. Expected: FAIL.
- [ ] **Step 3: Configure** in the `**/*.{js,jsx,ts,tsx}` override: add the
  `vitest` plugin; `max-lines` `[400, skipBlankLines false, skipComments false]`;
  `eslint-js/max-lines` at 500; `import/no-default-export`; `func-style`
  `["error", "declaration", { "allowArrowFunctions": true }]`;
  `react/no-multi-comp` `{ "ignoreStateless": false }`; `vitest/expect-expect`
  with `assertFunctionNames` `["expect", "expect*", "assert*", "_expect*",
  "_assert*"]` scoped to test files. Add one override turning
  `import/no-default-export` off for `**/*.config.{js,cjs,mjs,ts,mts,cts}` and
  `**/*.d.ts`, and one for these tool entry points, each loaded by its tool's
  default export:
  `eslint/video-theme-restrictions.js`, `eslint/video-producer-function-length.js`,
  `eslint/plugin-restrictions.js`, `packages/lint/typescript/src/oxlint/index.js`,
  `packages/lint/css/src/stylelint/index.js`,
  `packages/lint/core/src/__tests__/agentOutputVariants.fixtures.js`,
  `tests/e2e/setup/globalSetup.ts`, `tests/e2e/setup/globalTeardown.ts`,
  `tests/vitestReusableHappyDomEnv.mjs`, `shared/emails/*.tsx`,
  `plugins/*/src/index.tsx`. Verify each entry really is loaded by default
  export before listing it; convert any that is not.
- [ ] **Step 4: Run** the test, then `pnpm lint`. Expected: PASS, except the
  17 pipeline and ETL default exports Task 2 removes. Keep Task 1 and Task 2
  in one commit, or land Task 2 first.
- [ ] **Step 5: Benchmark** `pnpm lint:benchmark --label ava-727-builtin-rules`.

### Task 2: Named-export ETL script contract

**Files:**

- Modify: `packages/node/etl/src/EtlConfig/loadCatalogFieldMapper/loadCatalogFieldMapper.ts` and its tests and `__fixtures__`
- Modify: `packages/node/etl/src/ListingDownload/loadListingDownloadScript/loadListingDownloadScript.ts` and its tests
- Modify: the 9 mapper scripts under `apps/pipeline-server/pipelines/{socrata,hdx}/mappers/` and the 3 `download/*ListingDownload.ts` scripts
- Modify: `packages/node/etl/README.md`, `apps/pipeline-server/README.md`

- [ ] **Step 1: Write failing tests** that the loaders accept a module whose
  function is exported under the script file's base name (for example
  `socrataDomains.ts` exports `socrataDomains`), reject a module without that
  export with an error naming the expected export, and no longer accept a
  default-only module.
- [ ] **Step 2: Run** `pnpm --filter @avandar/etl test`. Expected: FAIL.
- [ ] **Step 3: Implement** the named-export lookup, convert the 12 scripts
  and 5 fixtures (rename `noDefaultFunction` to describe a missing named
  export), and update both READMEs and the loaders' JSDoc.
- [ ] **Step 4: Run** `pnpm --filter @avandar/etl test`,
  `pnpm --filter @avandar/pipeline-server test` and `pnpm lint`. Expected: PASS.
- [ ] **Step 5: Commit** Tasks 1 and 2:
  `feat(lint): enable built-in guided rules and named ETL script exports`.

### Task 3: `avandar/function-length`

- [ ] **Step 1: Write failing tests** in
  `__tests__/functionLength.integration.test.ts` with ESLint's `Linter`:
  46 counted lines reported once with the guided message; 45 not; blank and
  comment lines not counted; callbacks passed to each test-framework call and
  chained form not reported; a 46-line helper inside a test file reported.
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement** by wrapping `oxlint-plugin-eslint`'s
  `max-lines-per-function` (the pattern in `eslint/video-producer-function-length.js`),
  with the `buildDiagnosticMessage` text pointing to
  `packages/lint/docs/rules/function-length.md`. Register it in
  `src/oxlint/index.js` and enable it in `.oxlintrc.json`.
- [ ] **Step 4: Retire the duplicate** `video-producer/max-lines-per-function`
  rule: its allowlist is empty, so the new rule covers renderers. Remove the
  rule, its allowlist, its cap test and the `jsPlugins` entry, after confirming
  nothing else reads them.
- [ ] **Step 5: Run** the test, `pnpm --filter @avandar/lint-typescript test`
  and `pnpm lint`. Expected: PASS. Benchmark and commit
  `feat(lint): add guided function length rule`.

### Task 4: `avandar/collection-loops`

- [ ] **Step 1: Write failing tests**: `for...of`, `for...in` and
  `for (let i = 0; i < xs.length; i++)` reported; loops containing `await` or
  `yield` outside nested functions, `for await`, `while`, `do`, counter loops
  without `.length`, stride loops (`i += 4`), loops starting above zero, and
  loops that assign the index in their body not reported; an `await` inside a
  nested callback does not exempt the loop; a reasoned
  `oxlint-disable-next-line avandar/collection-loops -- reason` suppresses it.
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement**, register and enable. Add the 13 reasoned
  disables from the inventory.
- [ ] **Step 4: Run** tests and `pnpm lint`. Expected: PASS. Benchmark and
  commit `feat(lint): add guided collection loop rule`.

### Task 5: `avandar/class-declarations`

- [ ] **Step 1: Write failing tests**: plain classes and class expressions
  reported; `extends Error` and any `*Error` superclass not; a class extending
  an identifier imported from a bare package specifier (`react`,
  `@codemirror/view`) not; a class extending one imported from a relative
  path, `@/`, `$/` or `@avandar/` reported.
- [ ] **Step 2-4:** Run red, implement, register, enable, run green,
  benchmark, commit `feat(lint): add guided class declaration rule`.

### Task 6: `avandar/identifier-names` and `avandar/handler-names`

- [ ] **Step 1: Write failing tests** for `identifier-names`: variable,
  destructured, parameter, function, catch and import bindings named exactly
  `next`, `prev`, `val`, `n` or `matrix` reported; `idx`, `nextPage`, object
  keys, type members and `import { next as nextPage }` not. For
  `handler-names`: variable and function declarations named `handle[A-Z]...`
  reported; object keys, JSX attributes and type members not.
- [ ] **Step 2-4:** Run red, implement both, register, enable, run green,
  benchmark, commit `feat(lint): add guided naming rules`.

### Task 7: `avandar/object-type-style`

- [ ] **Step 1: Write failing tests**: a top-level `interface` reported;
  interfaces in `.d.ts` files, inside `declare global`, inside
  `declare module "x"`, and interfaces whose body uses `this` not reported.
- [ ] **Step 2-4:** Run red, implement, register, enable, add the 2 reasoned
  disables, run green, benchmark, commit
  `feat(lint): add guided object type style rule`.

### Task 8: Disable reasons for built-in rules

- [ ] **Step 1: Write failing tests** for `avandar/require-disable-reason`
  in both engines: a bare disable of `max-lines`, `eslint-js/max-lines`,
  `import/no-default-export`, `func-style`, `react/no-multi-comp`,
  `vitest/expect-expect`, `typescript/no-explicit-any` or
  `typescript/explicit-module-boundary-types` reported; the same with a
  reason not; an unlisted built-in rule still out of scope.
- [ ] **Step 2:** Run red. Implement a `ruleNames` option that adds those
  names to the checked set, configure it in `.oxlintrc.json`, and add a
  reason to every existing bare disable of those rules that `pnpm lint` now
  reports (for example the 57 `typescript/no-explicit-any` disables).
- [ ] **Step 3:** Run green, benchmark, commit
  `feat(lint): require reasons for guided built-in rule disables`.

### Task 9: Rule pages and index

- [ ] **Step 1:** Write one page per rule in `packages/lint/docs/rules/`
  (function-length, file-length, named-exports, identifier-names,
  handler-names, function-style, object-type-style, explicit-any,
  module-boundary-types, imperative-syntax, class-declarations,
  one-component-per-file, test-assertions), each with the catalog ID, an
  invalid and valid example, repair branches, encoded exceptions and when a
  reasoned disable is right.
- [ ] **Step 2:** Extend `packages/lint/docs/rules/README.md`: list every page
  and add a table mapping each built-in diagnostic code (for example
  `eslint(max-lines)`, `import(no-default-export)`) to its page and catalog ID.
- [ ] **Step 3:** Commit `docs(lint): document guided rules`.

### Task 10: Catalog coverage

- [ ] **Step 1: Write failing coverage tests** next to
  `packages/lint/core/src/cli/__tests__/nativeSafeRules.integration.test.ts`
  proving each rule's capability is `enforced` for a TS and a JS file under
  the root config and `fallback` when the rule is disabled.
- [ ] **Step 2:** Register each capability in
  `packages/lint/core/src/cli/nativeSafeRules/nativeSafeRules.constants.ts`
  (`CAPABILITIES`, `CUSTOM_RULE_IDS`, `JS_RULE_IDS`, `NATIVE_CODES`) with seeds
  in `createNativeSeedFromSource.ts`.
- [ ] **Step 3:** Update each rule's `boundary` in `packages/lint/rules.yaml`
  to name its implementation and encoded exceptions, and regenerate
  `packages/lint/README.md`.
- [ ] **Step 4:** Run `pnpm --filter @avandar/lint test`,
  `pnpm --filter @avandar/lint-typescript test` and `pnpm lint`, benchmark
  `ava-727-complete`, commit `feat(lint): mark guided rules covered`.

## Final verification

Run `pnpm lint`, `pnpm type-check`, `pnpm --filter "./packages/**" test`,
`pnpm test:frontend` and `pnpm --filter @avandar/pipeline-server test`, then
the final branch review from `develop`.
