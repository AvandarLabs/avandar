# Font System M10: Producer Suite Passes in One Parallel Run and Runs in CI (Design)

- **Roadmap:** `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, milestone M10.
- **Source:** Linear `AVA-790` ("Make the video producer test suite pass in one parallel run").
- **Branch:** `feat/fs-m10-suite-ci`, cut from `6a45715c8` on `feat/video-producer-font-system` (the integrated head after M1).
- **Kickoff decisions applied:** C7 (the owner added the GitHub Actions secrets `REMOTION_PUBLIC_KEY` and `REMOTION_PRIVATE_KEY`; the CI job is proven on the single push at the end of the run, not in this milestone). The M10 default of the second table (the CI job runs only when producer files or their shared dependencies change) is kept. The live code gives no reason to drop the filter. It shows that the product source compiled by the producer build is one of those shared dependencies (decision M10-Q2).

Paths are relative to `apps/ava-video-producer` unless they start with `docs/`, `.github/`, or name another repository-root file (`pnpm-lock.yaml`, `package.json`).

## Intent

`pnpm test` in the producer runs its test files in parallel, and every full run has a handful of failures that pass when their file runs alone. A full run is therefore not a trustworthy signal, and CI does not run the suite at all. M10 removes the races between test files, so one parallel run passes, and adds a pull request job to `.github/workflows/pr-develop.yaml` that runs the suite, including the font manifest digest test M1 added, when the producer or what it builds from changes. The font gates that need a reference browser or Python (`fonts:oracle`, `fonts:verify`, `fonts:test`) stay manual.

## Live state at the start revision

Verified at `6a45715c8` by reading the code and by one full run of the suite, run alone on the machine (macOS arm64, 14 cores, Node 24.19.0, `node --import tsx -e 1` in 0.35 s).

| Fact | Where |
| --- | --- |
| `pnpm test` checks the licence, builds the product components into `src/avandar/generated/`, then runs `node --import tsx --import ./scripts/yaml/registerYaml.ts --test <options> <files>`. Node test options are forwarded unchanged. Concurrency is Node's default, `os.availableParallelism() - 1` files at a time: 13 on this host, 3 on a 4 vCPU runner. | `scripts/runProducerCommand/lifecycleCommands.constants.mjs` (`test`), `scripts/testing/runProducerTestsCommand.ts` |
| Discovery is recursive under `src`, `scripts`, `tests/helpers`, `tests/e2e/pipeline`, `avandar-adapter` and `showcase`, plus the top level of `tests`. It includes the M1 digest test `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`. It excludes `tests/font-oracle/` and `tests/font-generation/` (the gates). A test asserts the oracle stays out. | `scripts/testing/enumerateProducerTests/` |
| The stock source fingerprint hashes, among others, `themes/`, `src/stock`, `src/showcase`, `src/videoTheme`, `scripts/showcase` (minus `__tests__` and `*.test.*`), `public/fonts` and `../../pnpm-lock.yaml`. Stock builds hash before and after and throw "Stock renderer changed during preview or render; regenerate it" when the two differ. | `scripts/stock/StockFingerprintModule/StockFingerprintModule.ts` |
| `stockPreviewDeliveryParity.integration.test.ts` writes `themes/test-stock-parity-<timestamp>.theme.json` into the real themes folder and removes it afterwards. | `scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts` |
| `ShowcaseFilms.load` resolves themes through `loadVideoThemeSnapshot`, which accepts a `directory` option. `ShowcaseFilms` never passes one, so it always reads the real `themes/`. | `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts` (`_loadBaseFilm`), `scripts/videoTheme/loadVideoThemeSnapshot/loadVideoThemeSnapshot.ts` |
| `src/gallery/theme-colors.json` is gitignored and generated. Only the showcase theme plugin writes it, through `refreshPalette`, at the start of a showcase build. It writes only when the content changes. | `.gitignore`, `scripts/showcase/showcaseVitePluginHelpers.ts`, `scripts/showcase/refreshPalette.ts` |
| Two consumers need that file to exist before they start. `createShowcaseFixture` copies `src/` from the real tree, and its stub `readTheme.ts` reads the copied `src/gallery/theme-colors.json`. `src/gallery/palette.ts` imports the JSON, and `src/videoTheme/builtInVideoThemes/builtInVideoThemes.test.ts` and `src/gallery/MotionGallery/__tests__/catalogProgressIsolation.integration.test.tsx` reach it. | `tests/createShowcaseFixture.ts`, `src/gallery/palette.ts` |
| In a run, the file first appears when the real-tree showcase server test builds the showcase, about a minute in. Whether a consumer finds it depends on test order. On a fresh CI checkout it does not exist when the run starts. | Baseline run: file created at 15:13:35, run started at 15:12:25 |
| `showcase-watch-reloads-stock-contracts.integration.test.ts` edits `DecisionFork.fixtures.ts` only inside its own `createShowcaseFixture` copy. The cause AVA-790 gives for it (editing a real source file) no longer applies. It now fails only through the missing palette. | `scripts/__tests__/showcase-watch-reloads-stock-contracts.integration.test.ts` |
| 18 `spawnSync` limits of 8 or 10 seconds sit in 12 files. Each guards a spawned producer script that is expected to exit early, for example on missing licence keys or `--help`. `spawnSync` blocks the test process, so the runner's own per-test timeout cannot interrupt a hung child. These limits are the only guard. | See the list under "Time limits" |
| The occupied-port showcase test kills its child after a fixed 120 s. The server builds the product and every showcase page in the real tree. It builds first, then listens and reports `EADDRINUSE`, and exits only after it disposes of the built site. | `scripts/showcase/__tests__/showcase-server-starts-and-serves-bounded-routes.integration.test.ts`, `scripts/showcase/server/runShowcaseServer.ts` (`_close` awaits `site.dispose()`) |
| `LicenseFixtures.licenseTestEnvironment` builds child environments from an allowlist (`PATH`, `HOME`, temp and locale variables) plus `REMOTION_KEYS_FILE`. Licence keys from the parent environment never reach those children. | `tests/LicenseFixtures.ts` |
| The licence guard takes the keys from the process environment first, then from the file named by `REMOTION_KEYS_FILE` (or `AVANDAR_REMOTION_KEYS_FILE`), then from `.env.local`. With `REMOTION_KEYS_FILE` set, it does not copy the root `.env.video-producer.local`. It never prints key values. | `scripts/lib/getRemotionLicenseFromAppRoot.ts`, `scripts/lib/copyRootEnvFile.ts`, `scripts/requireLicense.ts` |
| `remotion.config.ts` moves every inherited `REMOTION_*KEY*` variable except the public key (key-file paths included) to an `AVANDAR_` name before the Remotion CLI assembles its browser environment. `remotion.env` stays empty. Programmatic renders pass `envVariables: {}`. The product build defines only `process.env.NODE_ENV`. Vite exposes only `VITE_` variables. | `remotion.config.ts`, `remotion.env`, `scripts/showcase/renderFilm.ts`, `scripts/buildProduct/runBuildProductCommand.ts` |
| `ffmpeg` and `ffprobe` come from `FFMPEG_BIN`/`FFPROBE_BIN`, then from the `ffmpeg-static` binary, then from `PATH`. pnpm runs install scripts only for `duckdb` (`onlyBuiltDependencies`), so `ffmpeg-static` has no binary. Locally both commands come from Homebrew. `scripts/lib/MediaHelpers/MediaHelpers.test.ts` and `frame-gate-measures-and-classifies-transitions.integration.test.ts` run them. No test in discovery launches a browser. | `scripts/lib/MediaHelpers/MediaBinaries.ts`, root `package.json` |
| The repository is public. Fork pull requests run `pull_request` workflows without secrets. | `gh repo view` |
| `pr-develop.yaml` runs on `pull_request` to `develop`. Heavy jobs gate on `check-skip`. `test-quick` aggregates `test-frontend`, `test-workspace-suites` and `test-db`. No job sets `permissions`. Other jobs run on `ubuntu-latest`. The disabled e2e job pins `ubuntu-24.04` because some `ubuntu-latest` runners resolve to 26.04. `NODE_VERSION` is 24.15.0. | `.github/workflows/pr-develop.yaml`, `.github/actions/check-skip/action.yml` |
| `actionlint` 1.7.12 and `shellcheck` are installed. At the start revision `actionlint .github/workflows/pr-develop.yaml` reports one finding, `if: false` on `pr-test-e2e`, which is outside M10. | Local run |

### Baseline evidence

| Run | Head | Command | Wall | CPU | Result |
| --- | --- | --- | --- | --- | --- |
| M1 (2026-12-08) | `fefd1d469` (M1 branch) | `pnpm test` | 12:37 | 4971 s, 656% | 4815 tests, 16 failed |
| M10 baseline (2026-12-08 15:12) | `6a45715c8` | `pnpm test`, alone, fresh worktree | 14:12 | 5646 s, 662% | 4815 tests, 11 failed (10 failing tests plus one parent), `node --test` duration 843.9 s |

Logs: `/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m1-provisioning/final-producer-suite.log` and `/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-spec/baseline-run-1.log`. The tail of the baseline is one file, `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, running alone for about 8 minutes.

| Failing test (file) | Seen in | Cause |
| --- | --- | --- |
| "default motion requests carry no colours so the theme decides" (`scripts/MotionRequests/MotionRequests.test.ts`) | M1 | C1 |
| "the fixed compositions default to the starter theme they were authored on" (`ShowcaseFilms.helpers.test.ts`) | M1, baseline | C1 |
| "stock downloads carry the selected palette into the composition", "homepage captions can be hidden ..." (`ShowcaseFilms.test.ts`) | M1 | C1 |
| "continuity appearance options preserve the timeline", "camera preset exports include the complete extended timeline" (`ShowcaseFilms.themes.test.ts`) | M1, baseline | C1 |
| "a poster frame comes from the plan the film draws under its camera preset" (`getPosterFrameFromFilm.test.ts`) | M1 | C1 |
| "a draft that changes a camera preset's speed reaches the captions ..." (`createCaptionFilesFromRequest.test.ts`, "Expected captions, got 400") | M1 | C1 (theme listing raced the temporary theme file) |
| "actual showcase watch refreshes edited stock defaults once ..." (`showcase-watch-reloads-stock-contracts.integration.test.ts`) | M1, baseline | C2 |
| "the Vite production build emits every showcase page ..." (`buildShowcaseSite.test.ts`) | M1, baseline | C2 |
| "direct exports with missing keys create no output directory", and the `server.ts`, `motion.ts list` and `buildShowcaseCli.ts` cases of "direct script entry points reject missing keys before doing work" (`producer-commands-require-valid-license.integration.test.ts`, killed at 10 s, status `null`) | M1, baseline | C3 |
| "an occupied showcase port exits with actionable guidance and no build errors" (killed at 120 s) | M1, baseline | C4 |

## Causes

- **C1. A test writes into the real themes folder.** The parity test's temporary theme file changes the stock fingerprint while other files build stock contracts, and theme listings see a file that disappears before it is read.
- **C2. Consumers depend on a generated file that only a later test creates.** `src/gallery/theme-colors.json` exists only after some real-tree showcase build. Consumers that start earlier fail with `ENOENT` or a missing module. In CI every consumer would start before it exists, unless the real-tree showcase test happened to run first.
- **C3. Spawn limits sized for an idle machine.** A spawned script compiles and imports its module graph before its guard runs. `server.ts` and `motion.ts` have large graphs. Under a 13-file parallel run on 14 cores (load average 22 to 28 in the baseline), that start takes more than 10 s. AVA-790 also reports a slow tsx compile cache (about 945,000 entries, 13 s per start). That is a machine condition, handled by the acceptance procedure.
- **C4. A fixed kill timer around a full showcase build.** The occupied-port test needs the build to finish before the server exits. Under the same load that takes more than 120 s. Its sibling test does the same build with no timer and took 130 s in the M1 run.

No evidence was found of any other test writing a tracked path in the real tree. The baseline's file-event log covered minute 2 to the end of the run and saw writes only under `out/`. The acceptance procedure covers whole runs.

## Design

### 1. The parity test gets its own themes folder (fixes C1)

- `ShowcaseFilms.load` takes an optional themes directory. `_loadBaseFilm` passes it to `loadVideoThemeSnapshot` as `options.directory`. When it is absent, behaviour is unchanged: `loadVideoThemeSnapshot` keeps defaulting to the app's `themes/`. Every other caller (`createCaptionFilesFromRequest`, `getPosterFrameFromFilm`, the showcase routes, exports, the CLIs) keeps its current calls.
- `stockPreviewDeliveryParity.integration.test.ts` copies the real `themes/` folder into a temporary directory, writes its custom theme there, passes that directory to `ShowcaseFilms.load`, and removes the directory in `finally`. It never writes under the app root.
- The stock fingerprint keeps hashing the real `themes/`. A theme that exists only in a test's copy is not stock source, so nothing about fingerprinting changes.
- This is dependency injection as `docs/rules/testing.md` prefers. It is not a mock, and it adds no test-only branch to production code.

### 2. `pnpm test` generates the gallery palette before any test starts (fixes C2)

- Before it enumerates and starts test files, the `test` command writes `src/gallery/theme-colors.json` (and the showcase theme stylesheet beside it) with the same `refreshPalette` the showcase theme plugin uses, at the same paths. If the palette file path is written out only inside the plugin today, move it to `makeShowcasePathsFromAppRoot` so the plugin and the test command read one definition.
- The step runs after the licence guard, as the product build already does. `refreshPalette` runs the real `scripts/readTheme.ts`, which calls the guard itself.
- From then on the file exists for the whole run. The real-tree showcase server test computes identical bytes, so `refreshPalette` does not rewrite the file and no copy can see it half-written.
- `createShowcaseFixture` keeps copying `src/`. It now always finds the palette, both in a full run and in CI.
- The `test` command's help text says it builds the product components and the gallery palette before running tests.
- Change from the default listed to the controller: the controller approved "the fixture writes its own palette". Further reading found two test files that import the generated palette module through `src/gallery/palette.ts`. A fixture-only fix leaves them order dependent. One prerequisite in the command that already owns the suite's build prerequisites fixes all three consumers.

### 3. Time limits come from one place (fixes C3 and C4)

- A new test helper module under `tests/` (as built: `tests/spawnTimeLimits.constants.ts`, exporting `SPAWN_TIME_LIMITS`) exports two named limits, each documented with its reason:
  - **Spawned-script limit, 90 s:** for scripts expected to exit early (licence refusal, help, invalid options, missing inputs). It is a hang guard, not an assertion. It is about twice the slowest such spawn measured under a full parallel run (39.4 s), as decision M10-D9 records. A run under heavy outside load reached 51.8 s (1.74x).
  - **Showcase build limit, 360 s:** for a child that builds the product and every showcase page before it can exit, which is about twice the slowest occupied-port test measured under a full parallel run (174.1 s, or 189.4 s under heavy outside load, 1.90x), as decision M10-D9 records.
- Every 8 or 10 s `spawnSync` limit in the suite uses the spawned-script limit:

  | File | Sites |
  | --- | --- |
  | `scripts/__tests__/producer-commands-require-valid-license.integration.test.ts` | 5 |
  | `scripts/__tests__/composition-output-paths-stop-before-license.integration.test.ts` | 3 |
  | `scripts/__tests__/StudioLicenseTestHelpers/StudioLicenseTestHelpers.ts` | 1 |
  | `scripts/__tests__/direct-help-precedes-license-and-effects.integration.test.ts` | 1 |
  | `scripts/__tests__/help-consults-no-business-configuration.integration.test.ts` | 1 |
  | `scripts/__tests__/invalid-public-options-stop-before-work.integration.test.ts` | 1 |
  | `scripts/__tests__/license-loading-synchronizes-root-environment.integration.test.ts` | 1 |
  | `scripts/__tests__/package-help-precedes-license-and-builds.integration.test.ts` | 1 |
  | `scripts/__tests__/package-work-preserves-prerequisites.integration.test.ts` | 1 |
  | `scripts/__tests__/shared-cli-navigation-and-search.integration.test.ts` | 1 |
  | `scripts/__tests__/terminal-cli-preserves-batched-input.integration.test.ts` (8 s) | 1 |
  | `scripts/newVideo/__tests__/new-project-failures-preserve-unowned-files.integration.test.ts` | 1 |

- The occupied-port test's kill timer uses the showcase build limit.
- In-process waits on a watcher (20 s in `watchShowcaseSite.test.ts`, 60 s in the stock-contracts watch test) are not spawn limits. They stay unchanged unless an acceptance run shows one failing.
- The Playwright limits under `tests/e2e/design-tokens/` are outside `pnpm test` and stay unchanged.
- Rejected: lowering `--test-concurrency` to reduce load. It would hide the races instead of removing them, and M10's outcome is a passing parallel run. Rejected: converting the spawns to asynchronous children under per-test timeouts. More churn for the same protection.

### 4. The CI job (in `.github/workflows/pr-develop.yaml` only)

Two new jobs. No existing job changes.

#### 4.1 `video-producer-changes`

- Runs on every pull request event the workflow already handles, on `ubuntu-latest`, with `timeout-minutes: 5`, `permissions: contents: read`, and no secrets.
- It checks out with `fetch-depth: 0`, `filter: blob:none` and `persist-credentials: false`. It writes `git diff --name-only "$BASE_SHA...$HEAD_SHA"` to a file under `$RUNNER_TEMP`, then matches that file against the path list. `BASE_SHA` and `HEAD_SHA` come from `github.event.pull_request.base.sha` and `.head.sha` through `env:`, never interpolated into the script. Diffing into a file before matching avoids a pipeline `grep -q` closing early and turning a match into a miss. A failing `git diff` fails the step, so the job turns red instead of quietly skipping the suite. Its output is `changed=true` or `changed=false`.
- The path list (decision M10-Q2):
  - Prefixes: `apps/ava-video-producer/`, and the four product roots the product build compiles from and records in its provenance manifest, `src/`, `shared/`, `packages/`, `public/` (`scripts/lib/ProductSources.ts`). `packages/` also covers the workspace dependency `@avandar/utils`.
  - Exact root files: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.npmrc`, `tsconfig*.json`, `.env.video-producer.example`, and `.github/workflows/pr-develop.yaml` (so a change to the job proves itself).
  - The plan confirms, by reading the product build and the showcase build, which other repository-root files they read, and adds any it finds.
  - A comment next to the list names `scripts/lib/ProductSources.ts` as the source of the four product roots.
- Rejected: `dorny/paths-filter` (a third-party action for about ten lines of shell), and extending `check-skip` (an unrelated job).

#### 4.2 `test-video-producer`

```yaml
  # Runs the video producer suite (`pnpm test` in apps/ava-video-producer),
  # including the font manifest digest test, when the pull request changes the
  # producer or what it builds from. The font gates that need a reference
  # browser or Python (fonts:oracle, fonts:verify, fonts:test) stay manual.
  test-video-producer:
    needs: [check-skip, video-producer-changes]
    if: >-
      needs.check-skip.outputs.should-skip != 'true' &&
      needs.video-producer-changes.outputs.changed == 'true' &&
      github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-24.04
    timeout-minutes: 60
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - run: corepack enable
      - uses: actions/setup-node@v5
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: pnpm
          package-manager-cache: true
      - run: pnpm install --frozen-lockfile
      - name: Install ffmpeg and ffprobe
        run: sudo apt-get update && sudo apt-get install --yes --no-install-recommends ffmpeg
      - name: Write the Remotion license key file
        env:
          REMOTION_PUBLIC_KEY: ${{ secrets.REMOTION_PUBLIC_KEY }}
          REMOTION_PRIVATE_KEY: ${{ secrets.REMOTION_PRIVATE_KEY }}
        run: |
          # Refuses empty values and values a single-quoted dotenv line cannot
          # hold. Prints fixed messages only, nothing derived from either value.
          if [ -z "$REMOTION_PUBLIC_KEY" ] || [ -z "$REMOTION_PRIVATE_KEY" ]; then
            echo "::error::The REMOTION_PUBLIC_KEY and REMOTION_PRIVATE_KEY repository secrets are required (Settings, Secrets and variables, Actions)."
            exit 1
          fi
          case "$REMOTION_PUBLIC_KEY$REMOTION_PRIVATE_KEY" in
            *"'"* | *$'\n'* | *$'\r'*)
              echo "::error::A Remotion license secret contains a quote or a line break, which the key file cannot hold."
              exit 1
              ;;
          esac
          umask 077
          printf "REMOTION_PUBLIC_KEY='%s'\nREMOTION_PRIVATE_KEY='%s'\n" \
            "$REMOTION_PUBLIC_KEY" "$REMOTION_PRIVATE_KEY" \
            > "$RUNNER_TEMP/remotion-license.env"
      - name: Run the producer suite
        working-directory: apps/ava-video-producer
        env:
          REMOTION_KEYS_FILE: ${{ runner.temp }}/remotion-license.env
        run: pnpm test
      - name: Remove the license key file
        if: always()
        run: rm -f "$RUNNER_TEMP/remotion-license.env"
```

The block shows the intended shape. The plan finalizes the exact text, and `actionlint` checks it.

- **Gating.** The job respects `check-skip`, as other heavy jobs do, and runs only when `video-producer-changes` reports a change. It does not wait for `lint-typecheck`, so its long run starts at once.
- **Not part of `test-quick`.** `test-quick`'s `needs` stay unchanged, so a skipped producer job can neither skip nor hang the existing aggregate check. The job is not a required check. If the owner later makes it required in branch protection, a job skipped by its `if` reports success, so it never blocks a pull request waiting for a status.
- **Runner.** `ubuntu-24.04` is pinned, for the reason the e2e job gives: `ubuntu-latest` can resolve to 26.04. That keeps the first proof on a known image. Node is the workflow's `NODE_VERSION` (24.15.0), like every other job. Local runs use 24.19.0, which is within the same `engines` range.
- **System packages.** apt installs `ffmpeg`, which provides `ffmpeg` and `ffprobe` on `PATH`. No browser and no Python packages are installed. If the proof run shows a test needing either, that is a finding for the proof record, not a reason to install one in advance.
- **Concurrency.** `pnpm test` keeps Node's default, so CI runs the same parallel suite with 3 files at a time on a 4 vCPU runner.
- **Timeout (decision M10-Q3).** One job with `timeout-minutes: 60`. Nothing has measured it on Linux. The estimate is 25 to 45 minutes, and the 8-minute file at the tail of the local run is a floor that sharding cannot beat. If the proof run takes more than 30 minutes, the coordinator files a follow-up to shard with Node's `--test-shard` (which `pnpm test` forwards).

#### 4.3 Licence keys (decision M10-Q1)

- The two secrets appear in exactly one step's `env:`, the key-file step. That step:
  - exits non-zero with a `::error::` annotation naming the two secret names and where they are configured (repository Settings, Secrets and variables, Actions) when either value is empty;
  - exits non-zero, naming only the problem, when either value contains a single quote, a newline or a carriage return;
  - writes `REMOTION_PUBLIC_KEY='...'` and `REMOTION_PRIVATE_KEY='...'` under `umask 077` (mode 0600) to `$RUNNER_TEMP/remotion-license.env`, outside the checkout, using the shell builtin `printf`, so the values appear in no process argument list;
  - prints only the two fixed error messages above, never anything derived from either value: no `echo` or `printf` of either variable to the log, no `cat` of the file, no `set -x`, no `::add-mask::` or `::debug::` with a value, no length or prefix. Format checks beyond these belong to the licence guard, which never prints values.
- The test step receives only `REMOTION_KEYS_FILE`, the path. The guard reads the pair from that file server side. Because the variable is set, the guard does not copy the root `.env.video-producer.local` (absent in CI anyway). The values never sit in the environment of the test step or its children.
- `remotion.config.ts` moves `REMOTION_KEYS_FILE` (its name contains `KEY`) to `AVANDAR_REMOTION_KEYS_FILE` before the Remotion CLI builds its browser environment, so not even the path reaches browser code. Renders pass `envVariables: {}`, the product build defines only `NODE_ENV`, Vite exposes only `VITE_` variables, and `remotion.env` stays empty. No code change is needed for any of this.
- No `${{ secrets.* }}` expression appears inside any `run:` script. Values pass only through `env:`.
- The key file is written after `pnpm install`, so dependency install scripts never run while it exists. It is removed in an `always()` step at the end, although the runner is discarded anyway.
- **Secret masking is a backstop, not the protection.** GitHub replaces registered secret values in logs, but masking misses transformed values (encoded, split or partial), and this repository's logs are public. The protection is that no step or test prints the values or the file. The suite already asserts, with inert fixture keys, that bundles and command output never contain the private key. The workflow adds no step that could print it.
- The trigger stays `pull_request`. The job never uses `pull_request_target`, so fork code never runs with secrets.
- No skip-licence variable is added. Tests keep using inert keys in temporary files through `LicenseFixtures`, whose child environments drop any inherited key variables.
- Rejected (alternative A): putting both secrets in the `env:` of the `pnpm test` step. It works with no code change, and the README already says environment variables take precedence for CI. It would place the private value in the environment of a roughly 30-minute step and every child it spawns, including children some tests start with `...process.env`. It would also diverge from the key-file path developers use.

#### 4.4 Fork pull requests

The `if` skips the job when the head repository is not this repository. GitHub withholds secrets from fork `pull_request` runs, so the guard could only fail there. Producer changes from forks are verified by a maintainer locally or on a same-repository branch.

#### 4.5 What runs and what stays manual

- CI runs exactly `pnpm test`: the licence guard, the product build, the palette prerequisite, then every discovered test file, including `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`.
- `fonts:oracle` (pinned reference Chrome), `fonts:verify` and `fonts:test` (pinned Python and font sources) stay manual and outside discovery, as today. M10 does not change discovery.

### 5. Docs that travel with this change

- `README.md`, licence section: how CI supplies the keys (a 0600 key file in the runner's temporary folder, named by `REMOTION_KEYS_FILE`), and that pull requests touching the producer or the product source run `pnpm test` in CI. The sentence "Environment variables take precedence over the file for CI" is reworded so it no longer suggests CI uses the environment.
- `scripts/runProducerCommand/lifecycleCommands.constants.mjs`: the `test` command's purpose and details mention the gallery palette prerequisite.
- The plan searches the app's inventories and docs for descriptions of `ShowcaseFilms.load`, the `test` command's prerequisites and the suite's run time limits, and updates any it finds.

## Test-first approach

Each change starts from a reproduction that fails before it and passes after it. Reproductions run one at a time, never alongside another test run in the worktree.

| Change | Red before the change | Green after |
| --- | --- | --- |
| Themes directory on `ShowcaseFilms.load` | A new test loads a stock film whose custom theme exists only in a temporary themes directory. It fails with `Unknown video theme`. | It passes, and the default call still resolves `classic` from the real folder. |
| Parity test uses its own copy | Run the parity file alone while watching `themes/`. A create and a delete event appear. | Same run: no event under `themes/`, and the file still passes. |
| Palette prerequisite | With the generated palette removed (`git clean -fdX -- src/gallery/theme-colors.json`), `node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/builtInVideoThemes/builtInVideoThemes.test.ts` fails with a missing module, and `buildShowcaseSite.test.ts` fails with `ENOENT`. | With the palette removed again, the `test` command's prerequisite writes it before the first file starts. Both files pass after it, and the file-event log shows the palette written only before the first test file starts. |
| Time limits | No deterministic red exists for a time limit, and inventing one would only test the constant. | The three acceptance runs are the evidence, with the headroom check below. |

## Acceptance

### Local: three consecutive full parallel runs

Run in the M10 worktree only, never in the coordinator checkout, whose `out/` feeds the showcase server on port 4273. One run at a time, with nothing else heavy on the machine. Render concurrency stays at one. No Supabase. Never open or print `.env.local` or `.env.video-producer.local`.

For each run:

1. Record the head, the time, `uptime`, and confirm with `ps` that no other `node --test` or producer command is running.
2. Time `node --import tsx -e 1` three times from `apps/ava-video-producer`. If any start takes more than 2 s, clear the files in `/tmp/tsx-501`, re-time, and record both.
3. Remove only the generated outputs, so ordering cannot hide behind files a previous run left:
   ```bash
   git clean -fdX -- apps/ava-video-producer/out apps/ava-video-producer/src/avandar/generated apps/ava-video-producer/src/gallery/theme-colors.json
   ```
   This deletes only ignored files under those three paths. It leaves `.env.local` and `node_modules` alone.
4. Start a recursive file-event logger on `apps/ava-video-producer` (Node `fs.watch` with `recursive: true`, ignoring `node_modules` and `.git`, one ISO-timestamped line per event), writing to the evidence folder.
5. Run the suite from `apps/ava-video-producer`, with each output line timestamped into the evidence folder:
   ```bash
   /usr/bin/time -p pnpm test
   ```
6. Stop the logger. Record wall time, `node --test` `duration_ms`, the `tests`, `pass` and `fail` counts, and the exit code.
7. Check the file-event log:
   - Events are allowed anywhere under `out/`, and on `.env.local` and its temporary `.env.local.<pid>.tmp` siblings.
   - Events on `src/avandar/generated/` and `src/gallery/theme-colors.json` are allowed only before the first test result line.
   - Any other event fails the run: a test wrote into the real tree.
   - `git status --porcelain` must be empty before and after.
8. Record headroom. The slowest single spawn subtest among the files in "Time limits" must take 45 s or less (half the spawned-script limit). The occupied-port test must take 180 s or less (half the showcase build limit). A run that passes outside that headroom counts, but the limit is reconsidered with the measured numbers before the milestone closes. The limit is never lowered to fit.
9. Check that the digest test ran: the log shows its tests passing, and none from `tests/font-oracle/` or `tests/font-generation/`.

A run passes when the exit code is 0, `fail` is 0, and steps 7 and 9 hold. Three consecutive passing runs meet the criterion. A failing run is recorded with its failures, the cause is fixed, and the count restarts at zero.

Evidence goes to `/Users/pablo/jpsyx-downloads/font-system-roadmap-run/m10-acceptance/` (run logs, event logs, a summary). The walkthrough carries the summary table:

| Run | Head | Start | Load before | tsx start | Command | Wall | `duration_ms` | Tests / fail | Exit | Tree check | Slowest spawn / port test |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Workflow dry check

- `actionlint .github/workflows/pr-develop.yaml` (with `shellcheck` on `PATH`) reports nothing beyond the existing `if: false` finding on `pr-test-e2e`.
- The `video-producer-changes` script, extracted from the YAML and run locally with `GITHUB_OUTPUT` pointing to a scratch file, gives:
  - `changed=true` for this branch's range against its base;
  - `changed=false` for a real `develop` commit range that touches only paths outside the list (for example a `supabase/`-only or `docs/`-only change);
  - `changed=true` for a range touching only `pnpm-lock.yaml`;
  - a red step when given an unknown SHA.
- The key-file step's script, run locally with inert values (`rm_pub_` plus fixture text, never real keys) and `RUNNER_TEMP` set to a scratch folder:
  - writes a mode 0600 file that `REMOTION_KEYS_FILE=<file> node --import tsx scripts/requireLicense.ts` accepts (exit 0);
  - prints nothing;
  - with an empty value, exits non-zero with the annotation and writes no file;
  - with a value containing a quote, exits non-zero and writes no file.
- A review checklist, recorded in the plan's verification:
  - the secrets appear only in the key-file step's `env:`;
  - no `${{ secrets` appears inside any `run:`;
  - the trigger is still `pull_request`;
  - the fork condition is present;
  - both new jobs set `permissions: contents: read`;
  - both checkouts set `persist-credentials: false`;
  - `test-quick` and every existing job are byte-identical to the start revision (`git diff 6a45715c8 -- .github/workflows/pr-develop.yaml` shows only additions);
  - no skip-licence variable exists.

### CI proof (end of the run, by the coordinator)

On the single authorized push of `feat/video-producer-font-system`, PR 338's `pull_request` run proves the job. Record:

- that `video-producer-changes` reported `true`;
- that `test-video-producer` ran and passed, with its duration;
- that the digest test appears in the job log;
- that the log contains neither key value.

If the job fails for a Linux-only reason (case-sensitive paths, a missing system package, timing), record it as a finding with its fix or a follow-up.

## Checks run while writing this spec

| Check | Result |
| --- | --- |
| `actionlint` on a scratch copy of `pr-develop.yaml` with both new jobs appended (the `test-video-producer` block above, verbatim) | Only the existing `if: false` finding |
| The path pattern against sample lists | A producer file and a lone `pnpm-lock.yaml` match. `supabase/`, `docs/` and `apps/desktop/` files do not |
| The key-file step from the block above, run with inert values in a scratch `RUNNER_TEMP` and an empty environment | Exit 0, no output, file mode 0600. `REMOTION_KEYS_FILE=<file> node --import tsx scripts/requireLicense.ts` exits 0. An empty private value and a value with a quote each exit 1 with the fixed annotation and write no file |

## Decisions

The controller relayed the coordinator's approval of Q1 to Q4 and of every default listed with them, under two conditions. The generated-output clean runs only in the M10 worktree, never in the coordinator checkout. The key-writing step echoes neither values nor file contents, and this spec states that masking is a backstop.

| ID | Question | Alternatives | Chosen | Reason |
| --- | --- | --- | --- | --- |
| M10-Q1 | How the CI job reads the licence keys | A: secrets in the test step's environment. B: a one-step 0600 key file in `$RUNNER_TEMP`, the test step gets only `REMOTION_KEYS_FILE` | B | The private value never sits in the environment of the long test step or its children. Same path developers use. No code change |
| M10-Q2 | Path filter scope | A: producer, product roots `src/ shared/ packages/ public/`, workspace config, the workflow. B: producer, `@avandar/utils`, workspace config, the workflow | A | The product build compiles from those roots, so they are shared dependencies. Minutes are free on a public repo. The job is not required |
| M10-Q3 | Runtime shape | A: one job, 60 minutes, measure at proof, shard later if over 30 minutes. B: two `--test-shard` jobs | A | Simplest first proof. One install and one product build. Sharding cannot beat the 8-minute single-file floor |
| M10-Q4 | How the parity test gets its own themes folder | A: optional themes directory on `ShowcaseFilms.load`. B: copy the whole app root and import from the copy | A | One optional parameter, injection per `docs/rules/testing.md`. B is heavy and builds a second module graph |
| M10-D1 | Required check and `test-quick` | Add to `test-quick`'s `needs` / standalone job | Standalone | `test-quick` and other jobs stay unchanged. A skipped job never hangs it. Making the job required is the owner's branch-protection call |
| M10-D2 | Change detection | `dorny/paths-filter` / extend `check-skip` / `git diff` in a small job | `git diff` job | No third-party action, no unrelated job changed, fails red on error |
| M10-D3 | Fork pull requests | Run and fail without keys / skip | Skip | Secrets are withheld from forks. A guaranteed red helps nobody |
| M10-D4 | Hardening | Defaults / `permissions: contents: read` and `persist-credentials: false` on both new jobs | Hardened | The test job runs pull request code next to a key file. It needs no write token |
| M10-D5 | Runner and packages | `ubuntu-latest` / pinned `ubuntu-24.04` with apt `ffmpeg` | Pinned, apt `ffmpeg` | Known image for the first proof. `ffmpeg-static` has no binary under pnpm's build-script allowlist |
| M10-D6 | Time limits | Raise each in place / one shared module / async children / lower concurrency | One module: 90 s for spawned scripts, 360 s for the showcase build (M10-D9) | One documented choice. Concurrency stays, so the races are fixed, not hidden |
| M10-D7 | Generated palette | Fixture writes its own (as listed to the controller) / `pnpm test` prerequisite | Prerequisite | Two more test files import the generated palette module. One prerequisite fixes all three consumers. Changed from the listed default after further reading |
| M10-D8 | Acceptance starting state | Warm tree / generated outputs removed before each run, M10 worktree only | Removed, M10 worktree only | Reproduces CI's fresh checkout, so order dependence cannot hide. The coordinator checkout's `out/` serves port 4273 |
| M10-D9 | Limit values after measurement | Keep 60 s / 300 s (1.52x and 1.72x over the observed maxima) / raise to 90 s / 360 s | 90 s / 360 s | The first three acceptance runs with 60 s / 300 s passed but missed the 2x headroom criterion (slowest spawn up to 39.4 s, occupied-port test up to 174.1 s). The coordinator chose to restore 2x and rerun three fresh acceptance runs |

## Out of scope

- The font gates in CI.
- Making the job a required check.
- Sharding (a follow-up if the proof exceeds 30 minutes).
- Speeding up slow test files such as `ownBoxStockTextFit.integration.test.tsx`.
- Making the showcase server exit at once on `EADDRINUSE`. A possible follow-up. Today it waits for the build, and the occupied-port test reads the built bundles.
- tsx cache growth on developer machines (handled by the acceptance procedure).
- The existing `if: false` finding.
- Editing AVA-790's description. Its cause list is partly stale (see the watch test row above). The walkthrough states the actual causes, and the coordinator closes the issue.

## Risks and known unknowns

- **Linux-only failures.** Case-sensitive imports, `/tmp` realpaths, the apt `ffmpeg` version, and macOS-only paths (scratch narration with `say`) can only surface in the proof run. They become findings there.
- **CI duration** is an estimate until the proof.
- **Renders with the real key.** If any test reaches `renderStill` or `renderMedia` with the guard's private key, CI would report Remotion usage as local runs already do. The plan confirms by reading that the suite's render paths reject before rendering, and records any exception.
- **Overlap with M3.** M3 may change `stockPreviewDeliveryParity.integration.test.ts` (its `filmFontSignature` assertions) and nearby `ShowcaseFilms` code. The two milestones merge into the integration branch one after the other, and the second one resolves the overlap.
- **Path list drift.** If the product build gains a root outside `src/`, `shared/`, `packages/` and `public/`, the filter misses it until updated. The comment that names `ProductSources.ts` is the pointer.
- **The `edited` trigger.** It reruns the job on title or description edits, as it does every other job.

## Files expected to change

- `.github/workflows/pr-develop.yaml`: two new jobs, nothing else.
- `scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts` and a test for the optional themes directory.
- `scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts`.
- `scripts/testing/runProducerTestsCommand.ts` (or the `test` command chain), and possibly `scripts/showcase/makeShowcasePathsFromAppRoot.ts` and `scripts/showcase/showcaseVitePluginHelpers.ts` for the shared palette path.
- `scripts/runProducerCommand/lifecycleCommands.constants.mjs` (help text).
- A new `tests/` limits module, the 12 files listed under "Time limits", and `showcase-server-starts-and-serves-bounded-routes.integration.test.ts`.
- `README.md` (licence section).
- `docs/superpowers/specs/`, `docs/superpowers/plans/`, `docs/code-walkthroughs/` for this milestone's documents.

No file outside `apps/ava-video-producer`, `.github/workflows/pr-develop.yaml` and the milestone's planning documents is expected to change.
