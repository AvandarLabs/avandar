# Fitting the `@avandar/lint-typescript` tests inside Vitest's default timeouts

<small>Prepared December 12, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>15</td><td>Insertions (+)</td><td>992</td></tr>
> <tr><td>Added</td><td>4</td><td>Deletions (-)</td><td>498</td></tr>
> <tr><td>Deleted</td><td>1</td><td>Net change</td><td>+494</td></tr>
> </table>

</small>

## 1. Purpose

A pull request that did not touch the lint packages failed CI. The `verify-packages` CI job runs every package's Vitest suite on a 4-vCPU GitHub runner, and the `beforeAll` setup hook of one `@avandar/lint-typescript` integration test, the guided test<sup>G3</sup>, took longer than Vitest's 10 second hook timeout. The package already carried a stopgap, a 30 second per-test timeout in its Vitest configuration, whose own comment asked for its removal once the tests fit the default again. The tests were slow because they started the `oxlint` command-line linter about 130 times, most of those once or twice per test case, and each start pays a large fixed cost before oxlint lints a single line.

This change:

- Lints all of a test file's cases together in one or two oxlint runs, where some files used to start oxlint once or twice per test case (§5).
- Loads only the two JavaScript lint plugins whose results are checked, instead of all eight, in the two tests that lint under the repository's configuration (§6).
- Runs oxlint without blocking the Vitest worker<sup>G11</sup>, and parses TypeScript's built-in type libraries once per test file (§7).
- Removes the 30 second timeout, and runs the lint packages' tests in a CI step of their own (§8).

## 2. Background technical context

```text
.oxlintrc.json
.github/workflows/
└── pr-develop.yaml                                   (changed)
packages/lint/
├── core/
└── typescript/                                       (changed)
    └── src/oxlint/
        ├── index.js
        ├── rules/                                    (changed)
        └── __tests__/
            ├── OxlintRuleTestHelpers.ts              (changed)
            ├── nativeGuidedRules.integration.test.ts (changed)
            └── nativeSafeRules.integration.test.ts   (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `.oxlintrc.json` | The repository's oxlint configuration, which CI's `pnpm lint` runs over the whole codebase with type-aware linting<sup>G10</sup> on. It loads eight JS plugins<sup>G4</sup>, `avandar` among them: six entries give their plugin a `name`, and the two TanStack entries are bare package names. |
| `pr-develop.yaml` | The GitHub Actions workflow that checks every pull request into `develop`. Its `verify-packages` job runs the Vitest suite of each package under `packages/`. |
| `core/` | `@avandar/lint`, the catalog of Avandar's lint rules. The other two lint packages, `@avandar/lint-typescript` and `@avandar/lint-css`, depend on it. |
| `typescript/` | `@avandar/lint-typescript`, the published package that ships the `avandar` oxlint plugin. Every changed file outside `.github/` is in this package. |
| `index.js` | The `avandar` oxlint JS plugin<sup>G4</sup>, which the root configuration<sup>G7</sup> loads as `@avandar/lint-typescript/oxlint`. It registers every rule in `rules/`. |
| `rules/` | One file per `avandar` rule. The four comment-rule tests<sup>G1</sup> sit beside their rules: `export-key-documentation`, `no-comment-em-dash`, `no-main-export-file-header`, and `public-documentation`. |
| `OxlintRuleTestHelpers.ts` | Helpers that test one `avandar` rule through the real `oxlint` binary. Six integration test files call its `describeRuleFixtures`, which lints a list of fixture files and asserts each file's reported lines and that `--fix` leaves it unchanged. |
| `nativeGuidedRules` | Lints fixtures under the root configuration<sup>G7</sup> and asserts the exact rule codes<sup>G8</sup> each one gets, for rules that report a problem without fixing it. Its `beforeAll` is the hook that ran longer than 10 seconds on CI. |
| `nativeSafeRules` | Checks which automatic fixes the root configuration<sup>G7</sup> applies to a fixture, and which it must leave alone. Some of its tests also type-check a fixed source with TypeScript's compiler API. |

</small>

## 3. Shape of the solution

Every test in this package that lints real source does the same three things: it writes fixture files and an oxlint configuration into a temporary directory, runs the `oxlint` binary over that directory, and reads oxlint's JSON report. The change keeps that shape and reduces how many times the middle step happens, and how much each run loads. Three new helpers carry the shared parts: `lintCommentCases` for the comment-rule tests<sup>G1</sup>, `writeRootConfigCopy` for the trimmed copy of the root configuration<sup>G7</sup>, and `runProcess` for every oxlint run. The guided test's<sup>G3</sup> private `_runOxlint` and the one in `OxlintRuleTestHelpers.ts` become a single exported `runOxlintWithFixes`, which `lintFixturesWithRule` and the guided test share.

```mermaid
%%{init: {'flowchart': {'defaultRenderer': 'elk'}}}%%
flowchart TD
  comment["Comment-rule tests<br/>(4 files under rules/)"] -->|"pass every case<br/>at load time"| lcc["lintCommentCases<br/>writes one subdirectory<br/>per case"]
  rule["Rule fixture tests<br/>(6 files call<br/>describeRuleFixtures)"] -->|"one beforeAll<br/>per file"| rowf["runOxlintWithFixes<br/>one run with<br/>every fix flag"]
  guided["nativeGuidedRules test"] -->|"one run"| rowf
  guided -->|"writes trimmed<br/>root config"| copy["writeRootConfigCopy<br/>keeps named<br/>JS plugins only"]
  safe["nativeSafeRules test"] -->|"writes trimmed<br/>root config"| copy
  safe -->|"two runs over<br/>all 20 cases"| rp
  lcc -->|"one run per file"| rp["runProcess<br/>async child process"]
  rowf --> rp
  rp -->|"spawns, cwd =<br/>temp directory"| ox["oxlint binary<br/>JSON report on stdout"]
```

> *Every oxlint run now goes through `runProcess`. Each comment-rule file, each `describeRuleFixtures` file, and `nativeGuidedRules` lint all their cases in one run, and `nativeSafeRules` fixes its 20 fix cases<sup>G2</sup> in two.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **trimmed root config** | A copy of the repository's `.oxlintrc.json` written into the test's temporary directory, loading only the JS plugins<sup>G4</sup> the test names. |
> | **every fix flag** | `--fix --fix-suggestions --fix-dangerously`, which applies every fix and suggestion a rule offers. |

The strands are independent of each other: §5 cuts the number of oxlint runs, §6 cuts the cost of each run, and §7 changes how the Vitest worker<sup>G11</sup> waits on a run and type-checks fixtures. §8 depends on all three, because it removes the timeout they make unnecessary.

## 4. Each oxlint run pays a fixed startup cost, and the tests started oxlint about 130 times

This section states the cost model the rest of the change acts on. An oxlint run does three things before it lints any fixture: it boots Node.js, imports every JS plugin<sup>G4</sup> the configuration lists, and, when type-aware linting<sup>G10</sup> is on, starts tsgolint<sup>G9</sup> to build a TypeScript program for the directory. On a one-file fixture directory, on a fast development machine, the averages of five runs were:

| Configuration of the run | Seconds per run |
| --- | --- |
| Six of the root configuration's<sup>G7</sup> eight JS plugins<sup>G4</sup> (all but the two TanStack ones), type-aware<sup>G10</sup> on | 0.38 |
| Same plugins, type-aware<sup>G10</sup> off | 0.30 |
| Only `avandar` and `eslint-js`, type-aware<sup>G10</sup> on | 0.28 |
| Only `avandar` and `eslint-js`, type-aware<sup>G10</sup> off | 0.21 |

Linting a fixture of a few lines costs almost nothing beside these numbers, so a test file's time is close to its number of oxlint runs times the per-run cost. On a 4-vCPU runner that also runs every other package's tests, each run costs several times more.

The number of runs per test file, before and after:

| Test file or helper | Runs before | Runs after |
| --- | --- | --- |
| The four comment-rule test<sup>G1</sup> files under `rules/` (77 tests) | 77, one per test | 4, one per file |
| `nativeSafeRules.integration.test.ts`, 20 fix cases<sup>G2</sup> | 40, two per case | 2 |
| `nativeGuidedRules.integration.test.ts` | 2 | 1 |
| Each of the 6 files that call `describeRuleFixtures` | 2 | 1 |

One `nativeSafeRules` test, which fixes a single fixture under its own one-rule configuration, still runs oxlint twice, as it did before.

The guided test's<sup>G3</sup> two runs each loaded the root configuration's<sup>G7</sup> JS plugins<sup>G4</sup> with type-aware linting<sup>G10</sup> on, inside a single `beforeAll`, which is how one hook alone ran longer than 10 seconds on CI. The author measured the whole package at 22.8 seconds before the change and about 2 to 3.5 seconds after. On a machine limited to 4 efficiency cores to approximate the CI runner, the package went from a failing 119 seconds to a passing 28 to 35 seconds.

## 5. Each test file now lints its cases together in one or two oxlint runs instead of one or two runs per test case

This strand reduces the run counts in §4's table. Each test file this strand changes lints all of its cases in one oxlint run from a `beforeAll` (two runs for `nativeSafeRules`, apart from its one-fixture test that §4 notes), then each test reads its own case's slice of the report.

### 5.1 Comment-rule tests write every case into its own subdirectory and lint them in one run

The four comment-rule test<sup>G1</sup> files used to call `getCommentDiagnostics` once per test, which wrote one file into a fresh temporary directory, ran oxlint on it with `--fix`, and checked that the fix left the source unchanged. They now call `lintCommentCases` once at the top of the file, passing every case the file's tests will read, and get back a reader function.

**File: `packages/lint/typescript/src/oxlint/rules/lintCommentCases.ts`**

```typescript {8,9,10}
function _writeCases({
  directory,
  ruleName,
  cases,
}: Readonly<{ ... }>): Map<string, string> {
  ...
  return new Map(
    [...casesByKey].map(([key, { source, filename = "sample.ts" }], index) => {
      const path = `case-${index}/${filename}`;
      mkdirSync(join(directory, `case-${index}`));
      writeFileSync(join(directory, path), source);
      return [key, path];
    }),
  );
}
```

Each case gets a subdirectory because some rules depend on the file name: `no-main-export-file-header` reports a detached header comment only in a file whose export shares the file's name, such as `read` in `read.ts`, and `no-comment-em-dash` lints a `.js` and a `.jsx` case. Putting both of `no-comment-em-dash`'s cases in one directory would need two names; with subdirectories they are `case-0/sample.js` and `case-1/sample.jsx`, and oxlint reports each diagnostic's `filename` as exactly that relative path, which is how `_lintCases`, the function inside `lintCommentCases.ts` that runs oxlint, splits the one report back into cases. A case is keyed by its file name and source together, so two tests that read the same case share one fixture.

The reader fails a test in two situations. The first is new: the test asks for a case that was not passed to `lintCommentCases`, and the reader throws, naming the case to add. The second is the old helper's check that `--fix` left the source unchanged, which now runs per case when the test reads it, rather than inside each oxlint run.

### 5.2 `nativeSafeRules.integration.test.ts` fixes all 20 of its fix cases in one oxlint run, then runs again to check the fixed sources do not change

`nativeSafeRules.integration.test.ts` checks which automatic fixes the repository's oxlint configuration applies, and which it must leave alone. It used to write each case into its own temporary directory and run oxlint twice on it: once to fix it, and once more to confirm a second fix changes nothing. Its cases now live in one table, `FIX_CASES` in `nativeSafeRules.fixtures.ts`, keyed by the name a test reads them with, and the `beforeAll` runs two passes over all of them:

**File: `packages/lint/typescript/src/oxlint/__tests__/nativeSafeRules.integration.test.ts`**

```typescript {4,5}
beforeAll(async () => {
  fixDirectory = mkdtempSync(join(tmpdir(), "native-safe-"));
  const pathsByName = _writeFixCases(fixDirectory);
  firstPass = await _runFixPass({ directory: fixDirectory, pathsByName });
  secondPass = await _runFixPass({ directory: fixDirectory, pathsByName });
});
```

`_getFixedSource(name)` then asserts, for that one case, what the old per-case helper asserted: the first pass left no error-severity diagnostic except one from the rule the case expects oxlint to leave unfixed, named in its `unfixedRule` field, the second pass left the same, and the second pass did not change the source.

Two details keep the cases independent in a shared directory. Each case directory has its own copy of `target.ts`, the module the type-only import and extension import cases import from. And the shared `tsconfig.json` sets `moduleDetection: "force"`, so every fixture is its own module: without it, fixtures that declare the same top-level name, such as the two `const label` cases and the three `const value` cases, would be scripts in one global scope of the type-aware<sup>G10</sup> program. This is a safeguard rather than a fix for an observed failure: a first fix pass over all 20 current cases without it gives the same fixed sources and error codes.

The old exit-status assertions are now stricter. The old test asserted exit status 1 and that the output mentioned `unfixedRule`, which allowed other errors beside it; `_expectErrorCodes` requires the error codes to be exactly `[unfixedRule]` or empty.

### 5.3 Tests that use `describeRuleFixtures`, and the `nativeGuidedRules` test, read each fixture's reports from the run that applies fixes, instead of from a separate run without fixes

`lintFixturesWithRule`, which `describeRuleFixtures` calls, and the guided test<sup>G3</sup> both used to run oxlint twice over the same fixtures: once without fixes to collect every report, and once with every fix flag to check that no fixture changes. Both now call `runOxlintWithFixes` once.

**File: `packages/lint/typescript/src/oxlint/__tests__/OxlintRuleTestHelpers.ts`**

```typescript {8,9,10}
export async function runOxlintWithFixes(
  options: Readonly<{ directory: string; fileCount: number }>,
): Promise<OxlintJsonOutput> {
  const result = await runProcess({
    ...
    args: [
      ...
      "--fix",
      "--fix-suggestions",
      "--fix-dangerously",
      ...
    ],
    ...
  });
  ...
  expect(output.number_of_files).toBe(options.fileCount);
  return output;
}
```

A run with `--fix` reports only the diagnostics it did not fix, so the one run's report equals the old report-only run's only under a condition, and the tests already assert that condition. The argument, for one fixture:

| Case | Old: report run, then fix run | New: one fix run |
| --- | --- | --- |
| The rule reports, and offers no fix or suggestion | Reported; source unchanged | Reported; source unchanged |
| The rule reports and offers a fix or suggestion | Reported; source changed, so the "unchanged under `--fix`" test fails | Not reported; source changed, so the same test fails, and the report test may fail too |
| The rule does not report | Nothing reported; source unchanged | Nothing reported; source unchanged |

Whenever every "unchanged under `--fix`" test passes, no fix was applied, so nothing was dropped from the report and every report test sees what it saw before. When a fix is applied, the file fails either way, now with one more failing test pointing at the same cause. `describeRuleFixtures` also asserts that the rule declares no fixer and no suggestions, and the guided test<sup>G3</sup> asserts that each fixture "offers no fix", so in both callers the second row is already a test failure. One case escapes the argument: a rule whose fix rewrites the text to itself. Oxlint would count that diagnostic as fixed and leave it out of the report while the source stays unchanged, so a report test would miss it. For the `avandar` rules that `describeRuleFixtures` tests, its assertion that the rule declares no fixer excludes this case. For the native rules in the guided test, the argument rests on none of them offering such a fix.

## 6. The `nativeGuidedRules` and `nativeSafeRules` tests lint with a copy of the root oxlint configuration that loads only the `avandar` and `eslint-js` JS plugins

This strand cuts the cost of each run in §4's table that uses the repository's configuration. The guided and native safe tests<sup>G6</sup> check behavior under the root `.oxlintrc.json`, but only two of its JS plugins<sup>G4</sup> produce a code they assert: `avandar`, the repository's own rules, and `eslint-js`, which runs ESLint's own implementation of a few core rules, such as `max-len`, and a `max-lines` limit of 500 lines that an override sets above the native `max-lines` limit of 400. The other JS plugins report React components, TanStack Query and Router calls, video-producer theme imports, and plugin import paths, which no fixture contains.

### 6.1 `writeRootConfigCopy` keeps only the JS plugins the test names, and drops every rule whose plugin the copy no longer loads

`writeRootConfigCopy` writes the root configuration<sup>G7</sup> into the test's temporary directory, so the root `overrides` file globs, such as `**/*.{js,jsx,ts,tsx}`, match fixtures at the same relative paths. It changes three things in the copy:

**File: `packages/lint/typescript/src/oxlint/__tests__/writeRootConfigCopy.ts`**

```typescript {2-8,11-20}
export function writeRootConfigCopy({ ... }): void {
  const namespaces = new Set([
    ...config.plugins,
    ...config.overrides.flatMap((override) => {
      return override.plugins ?? [];
    }),
    ...jsPluginNames,
  ]);
  const copy: OxlintConfig = {
    ...config,
    jsPlugins: _keepNamedPlugins({
      jsPlugins: config.jsPlugins,
      jsPluginNames,
    }),
    rules: _keepLoadedRules({ rules: config.rules, namespaces }) ?? {},
    overrides: config.overrides.map((override) => {
      const rules = _keepLoadedRules({ rules: override.rules, namespaces });
      return { ...override, rules };
    }),
    options: { ...config.options, typeAware },
  };
  ...
}
```

- **The copy lists only the JS plugins<sup>G4</sup> the caller names, each with an absolute path.** `_keepNamedPlugins` keeps root entries that are objects with a `name` in the caller's set, and throws when the count does not match, so renaming a root plugin breaks the test loudly instead of silently dropping its rules. The two TanStack entries are bare strings with no `name`, so they can never be kept. Each kept specifier is resolved from the repository root, because the native safe test's<sup>G6</sup> temporary directory has no `node_modules` to resolve a package name from. The guided test's<sup>G3</sup> directory does, through a symlink to the repository's `node_modules`, so for it the absolute path changes nothing.
- **The copy drops every rule whose plugin it no longer loads.** Oxlint rejects a configuration that enables a rule from a plugin it did not load, so the copy cannot simply delete plugins. A rule's namespace is its name before the last `/`; a rule with no `/` is an ESLint core rule and always stays. Worked against the root configuration<sup>G7</sup> with `["avandar", "eslint-js"]`: the kept namespaces are the native plugins<sup>G5</sup> `eslint`, `import`, `react`, `jsx-a11y`, `typescript`, the override-only native plugin `vitest`, and the two named JS plugins<sup>G4</sup>. `typescript/no-explicit-any` and `eslint-js/max-lines` stay, while `react-js/...`, `react-refresh/...`, `@tanstack/query/...`, `@tanstack/router/...`, `video-theme/...`, and `plugin-restrictions/...` are dropped, in the top-level rules and in every override.
- **The copy sets `options.typeAware` to the caller's value,** described in §6.2.

Dropping a plugin cannot hide a code the tests assert. The guided test<sup>G3</sup> compares each fixture's rule codes<sup>G8</sup> against an exact list, and every code in those lists comes from a native plugin<sup>G5</sup>, `avandar`, or `eslint-js`. If a dropped plugin had been producing an asserted code, that fixture would now fail. The copy does narrow what the two tests can notice, though. Under the full root configuration<sup>G7</sup>, a dropped plugin that began reporting on a guided fixture would have broken that fixture's exact list, and one that began fixing a native safe fixture would have changed its fixed source. Neither test now sees those plugins' reports or fixes.

### 6.2 Type-aware linting is off in the `nativeGuidedRules` test, and stays on in the `nativeSafeRules` test

Type-aware linting<sup>G10</sup> makes oxlint start `tsgolint` and build a TypeScript program over the fixtures, which §4 measured at about a quarter of a run's startup. The guided test<sup>G3</sup> turns it off, because none of its fixtures asserts a type-aware rule's code, and CI's lint job already runs the root configuration's<sup>G7</sup> type-aware rules over the repository. The native safe test<sup>G6</sup> keeps it on, because its "marks type-only exports using native project types" case is fixed by `typescript/consistent-type-exports`, which applies no fix without type information. Its "marks type-only imports" case is fixed the same way with type-aware linting off.

## 7. The Vitest worker waits on oxlint without blocking, and parses TypeScript's library files once per test file

This strand is independent of §5 and §6, which change how many oxlint runs there are and what each run loads. It changes work inside the Vitest worker<sup>G11</sup> itself: §7.1 stops the worker from blocking while oxlint runs, and §7.2 stops it from parsing the same TypeScript library files for every type check.

### 7.1 `runProcess` replaces `spawnSync`, so the worker keeps answering Vitest while oxlint runs

Vitest runs each test file in a worker that reports progress to the main process over RPC, such as the `onTaskUpdate` call made as tests finish. `spawnSync` blocks the worker's event loop until the child exits, so on a busy runner a long oxlint run starves those RPC replies and the file fails with `Timeout calling "onTaskUpdate"`, even when the test itself would have passed.

**File: `packages/lint/typescript/src/oxlint/__tests__/runProcess.ts`**

```typescript {5,6,8,11}
export function runProcess( ... ): Promise<ProcessResult> {
  return new Promise((resolve) => {
    execFile( ... , (error, stdout, stderr) => {
        ...
        const exitCode =
          typeof error?.code === "number" ? error.code : undefined;
        resolve({
          status: error ? exitCode : 0,
          stdout,
          stderr,
          error: error && exitCode === undefined ? error : undefined,
        });
      },
    );
  });
}
```

`execFile` reports a non-zero exit as an `error` whose `code` is the exit number, while oxlint exits 1 whenever it reports an error-severity diagnostic, which several tests expect. So `runProcess` moves a numeric exit code into `status` and keeps `error` only for real failures, such as a missing binary, a signal, or output past its 64 MB buffer. That keeps every caller's `expect(result.error).toBeUndefined()` true for an ordinary lint failure, as it was with `spawnSync`.

### 7.2 The in-process type checks leave out the DOM library and parse each library file once

Two native safe tests<sup>G6</sup> type-check a fixture in-process with TypeScript's compiler API, through `_typeErrors`: one proves a fix keeps the code compiling, and the other proves that removing an `as T` assertion, which the fixes must leave alone, breaks compilation. Each check used to build a program with TypeScript's default libraries, which include the DOM declarations, and parse them again for every check. The checks now set `lib: ["lib.esnext.d.ts"]`, because the fixtures use only language built-ins, and build each program with a compiler host from `_createLibCachingHost` that keeps every parsed library `SourceFile` in the module-level `libSourceFiles` map, so later checks in the file reuse it.

## 8. `@avandar/lint-typescript`'s 30 second timeout is removed, and CI runs the lint packages' tests in a step after the other packages

With §5 to §7 in place, the package fits Vitest's defaults (5 seconds per test, 10 seconds per hook), so `vitest.config.ts` drops `testTimeout: 30_000` and its stopgap comment. No timeout was raised anywhere in the change. The fit is measured, not guaranteed: each `beforeAll` still waits on real oxlint runs whose time grows with the runner's load, so the margin under 10 seconds rests on §4's measurements and on the separate CI step below.

Both workflows that test the packages, the `verify-packages` job in `pr-develop.yaml` and the checks `release-packages.yaml` runs before it publishes the packages, now run two steps in place of one:

**File: `.github/workflows/pr-develop.yaml`**

```yaml {5,6}
  verify-packages:
    ...
    steps:
      ...
      - run: pnpm --filter "./packages/**" --filter "!./packages/lint/**" test
      - run: pnpm --filter "./packages/lint/**" test
```

The first step runs every package outside `packages/lint/`, and the second runs `@avandar/lint`, `@avandar/lint-css`, and `@avandar/lint-typescript` after it. The workflow comment gives the reason: pnpm starts the test script of every package that depends on `@avandar/lint` or `@avandar/utils` at the same moment, and those Vitest runs together oversubscribe the runner's 4 vCPUs while the lint tests start oxlint processes of their own. The steps run in sequence, so the lint packages' tests no longer overlap the others, and the job can take up to their whole running time longer. §4 put `@avandar/lint-typescript`'s share at a few seconds on a development machine and about half a minute on one limited to 4 efficiency cores. The other two lint packages were not timed.

## 9. Decisions

- **Each batched test file lints all of its cases in one oxlint run, instead of one run per case.** The rejected alternative, one run per case, gives each case an isolated failure and a clearer error, but multiplies oxlint's fixed startup cost by the case count. A failure in the shared `beforeAll` now fails every test in the file. This would be reversed if a rule's result came to depend on which other files are in the run, which per-case subdirectories do not prevent for rules that read sibling files.
- **The `nativeGuidedRules` and `nativeSafeRules` tests lint with a copy of the repository's `.oxlintrc.json` that loads only the JS plugins<sup>G4</sup> whose rule codes<sup>G8</sup> they assert, instead of the file itself.** Loading every plugin exercises plugins no fixture reaches and adds their import time to every run. When a fixture starts asserting another JS plugin's code, adding that plugin's name to the test's set restores it, and the helper throws if the name is wrong. That works only for a plugin the root configuration<sup>G7</sup> lists with a `name`: the two TanStack entries are bare package names, so loading either would first need a `name` in `.oxlintrc.json`.
- **The `nativeGuidedRules` test runs with type-aware linting<sup>G10</sup> off, instead of on as in the repository's `.oxlintrc.json`.** None of its fixtures asserts a type-aware code, and CI's lint job covers the type-aware rules on real code. This would be reversed by a guided fixture that needs a type-aware rule.
- **Tests start child processes with an asynchronous `execFile`, instead of `spawnSync` with a higher timeout.** A higher timeout would leave the worker's event loop blocked and the `onTaskUpdate` RPC failures in place. The change does not reuse the asynchronous `runProcess` that `packages/lint/core/src/__tests__/runProcess.ts` already has for `@avandar/lint`'s tests, which has a different signature and a `timeout` option; the code records no reason, so §11 asks. This would be reversed only if an asynchronous child process proved slower than `spawnSync` under load, which no measurement here suggests.
- **CI runs the lint packages in a second step after the other packages, instead of in the same `pnpm --filter` step.** The rejected alternative, limiting pnpm's concurrency in the one step, is not recorded as considered; the separate step keeps the other packages' parallelism and gives the lint tests the runner alone. This would be reversed if the lint packages' tests fit inside the default timeouts on CI even while sharing the runner, at which point the extra step only adds their running time to the job.
- **`@avandar/lint-typescript`'s `vitest.config.ts` drops its 30 second `testTimeout` instead of keeping it as a safety margin.** A raised timeout stops flagging a test that has become slow; the removed comment said so itself, and asked for the default back once the tests fit it. The stopgap also never covered the failure that started this work, because `testTimeout` does not apply to a `beforeAll` hook. This would be reversed if the tests could not be made to fit the default on CI without weakening what they check.

## 10. Deliberately not handled

- The package's other rule tests, such as `commentFixers.integration.test.ts` and `utilityFixers.integration.test.ts`, run rules in-process through ESLint's `RuleTester` or `Linter` and start no oxlint process, so they are unchanged.
- `@avandar/lint` and `@avandar/lint-css` tests are unchanged apart from now running in the separate CI step.

## 11. Open questions

1. Should the new `packages/lint/typescript/src/oxlint/__tests__/runProcess.ts` and the existing `packages/lint/core/src/__tests__/runProcess.ts` become one shared helper, or are they kept apart on purpose because they live in different packages' test directories?
2. Is a single CI step with limited pnpm concurrency worth comparing against the two-step split, now that `@avandar/lint-typescript`'s tests alone take about half a minute on a machine limited to 4 efficiency cores?

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Switch to Node 24 with your version manager. `package.json`'s `engines` field requires it, CI pins 24.15.0, and Node 26 fails some DOM test suites elsewhere in the repository. Confirm the version:

   ```sh
   node --version
   ```

   Expect a version starting with `v24.`. No database or app is needed: these are package tests.

2. From the repository root, run the package's tests through pnpm. Use `pnpm test`, never bare `vitest`, because oxlint finds tsgolint<sup>G9</sup> through the `PATH` that pnpm sets:

   ```sh
   cd packages/lint/typescript
   pnpm test
   ```

   - **Before this change:** about 23 seconds locally, and on a contended 4-vCPU CI runner `nativeGuidedRules.integration.test.ts` failed with a hook timeout.
   - **Now:** `Test Files  30 passed (30)` and `Tests  1233 passed (1233)` in a few seconds.

3. Run it again with four workers, to approximate the CI runner's core count:

   ```sh
   pnpm test --maxWorkers=4
   ```

   Expect every test to pass, with no `Hook timed out` and no `Timeout calling "onTaskUpdate"`.

4. From the repository root, confirm no timeout is configured anywhere in the package:

   ```sh
   grep -rn -e testTimeout -e hookTimeout packages/lint/typescript --include='*.ts'
   ```

   Expect no output.

5. Check that a wrong plugin name fails loudly. In `packages/lint/typescript/src/oxlint/__tests__/nativeGuidedRules.integration.test.ts`, change `"eslint-js"` in the set passed to `writeRootConfigCopy` to:

   > eslint-jsx

   Then, in `packages/lint/typescript`, run:

   ```sh
   pnpm test nativeGuidedRules
   ```

   Expect the `beforeAll` to fail with `The root jsPlugins lack one of: avandar, eslint-jsx`. Restore the file from the repository root:

   ```sh
   git checkout -- packages/lint/typescript/src/oxlint/__tests__/nativeGuidedRules.integration.test.ts
   ```

6. From the repository root, confirm the two CI filters split the packages as intended:

   ```sh
   pnpm --filter "./packages/lint/**" ls --depth -1
   ```

   Expect exactly `@avandar/lint`, `@avandar/lint-css`, and `@avandar/lint-typescript`.

   ```sh
   pnpm --filter "./packages/**" --filter "!./packages/lint/**" ls --depth -1
   ```

   Expect no package whose name starts with `@avandar/lint`.

7. On the pull request, open the `verify-packages` check and confirm both test steps ran and passed.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Comment-rule test | One of the four test files under `rules/` that test an `avandar` rule about code comments or documentation: `export-key-documentation`, `no-comment-em-dash`, `no-main-export-file-header`, and `public-documentation`. Each now lints all of its cases in one oxlint run. |
| **G2** Fix case | One entry in `FIX_CASES` in `nativeSafeRules.fixtures.ts`: a source the native safe test<sup>G6</sup> fixes under the root configuration<sup>G7</sup>. It may name, in `unfixedRule`, the one rule whose error the fix is expected to leave behind. |
| **G3** Guided test | `nativeGuidedRules.integration.test.ts`. It lints fixtures under the root configuration<sup>G7</sup> and checks the exact rule codes<sup>G8</sup> each one gets, for rules that report a problem and describe the repair but never change the file. |
| **G4** JS plugin | A lint plugin written in JavaScript, listed under `jsPlugins` in an oxlint configuration. Oxlint imports every listed JS plugin at the start of each run, and its rules are named `<plugin name>/<rule>`, such as `avandar/no-comment-em-dash`. |
| **G5** Native plugin | A set of rules built into the oxlint binary itself, turned on by name in the configuration's `plugins` list, such as `eslint`, `import`, `react`, `typescript`, and `vitest`. Unlike a JS plugin<sup>G4</sup>, it adds no import time to a run. |
| **G6** Native safe test | `nativeSafeRules.integration.test.ts`. It checks which automatic fixes the root configuration<sup>G7</sup> applies when oxlint runs with `--fix`, and which ones it must leave alone. |
| **G7** Root configuration (root oxlint configuration) | The repository's top-level `.oxlintrc.json`, which `pnpm lint` applies to the whole codebase. A test that checks behavior under the root configuration lints its fixtures with a copy of this file. |
| **G8** Rule code | Oxlint's label for the rule behind one diagnostic, written as the plugin then the rule in parentheses, such as `avandar(identifier-names)` or `eslint(max-lines)`. The guided test<sup>G3</sup> compares these labels against an exact list. |
| **G9** tsgolint | The separate program oxlint starts when type-aware linting<sup>G10</sup> is on. It builds a TypeScript program over the linted files so the type-aware rules can see types. Oxlint finds it on the `PATH` that `pnpm test` sets. |
| **G10** Type-aware linting (type-aware) | An oxlint mode, switched on by `options.typeAware` in the configuration, in which rules can use TypeScript's type information. It adds the startup of tsgolint<sup>G9</sup> to each run. |
| **G11** Vitest worker | The separate process Vitest runs a test file in. The worker reports each test's progress back to Vitest's main process, so it fails when it is blocked too long to answer. |

</small>
