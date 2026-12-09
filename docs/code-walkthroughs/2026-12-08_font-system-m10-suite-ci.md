# Video producer tests: one parallel run passes, and pull request CI runs it (font system M10)

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>25</td><td>Insertions (+)</td><td>353</td></tr>
> <tr><td>Added</td><td>2</td><td>Deletions (-)</td><td>71</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+282</td></tr>
> </table>

</small>

## 1. Purpose

The video producer, under `apps/ava-video-producer`, renders Avandar's product demo videos and serves a local site, the showcase<sup>G20</sup>, that previews them. `pnpm test` runs its 4,800 or so tests many files at once, and every full run failed a handful of tests that passed alone, 11 at the commit this branch starts from, such as a test that builds the showcase's pages. A developer could not tell whether a red run was their own doing, and pull request CI did not run the suite at all, so a change that broke the producer, or the product source<sup>G16</sup> it compiles, could merge unnoticed.

This change:

- Moves the one test that wrote a theme file into the real `themes/` folder onto a temporary copy (§4).
- Makes `pnpm test` write the gallery palette<sup>G5</sup>, a generated file some tests read, before any test file starts (§5).
- Raises the time limits on spawned scripts and on one test's showcase<sup>G20</sup> server, in one constant (§6).
- Was accepted on three consecutive full parallel runs with no failure and no write to the source tree (§7).
- Runs the suite in pull request CI when the producer or the product source<sup>G16</sup> it builds from changes (§8).

## 2. Background technical context

```text
apps/ava-video-producer/
├── scripts/
│   ├── requireLicense.ts
│   ├── showcase/
│   │   ├── ShowcaseFilms/             (changed)
│   │   └── refreshPalette.ts
│   └── testing/
│       └── runProducerTestsCommand.ts (changed)
├── tests/
│   └── spawnTimeLimits.constants.ts   (new)
└── themes/
.github/workflows/
└── pr-develop.yaml                    (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `requireLicense.ts` | The license check<sup>G9</sup> every producer entry point runs before it does work. |
| `ShowcaseFilms` | Loads one film<sup>G3</sup> by its ID, in the video theme<sup>G30</sup> it renders in. |
| `refreshPalette.ts` | Writes the gallery palette<sup>G5</sup> from the product's theme, at the start of every showcase<sup>G20</sup> build. |
| `runProducerTestsCommand.ts` | What `pnpm test` runs last: it starts Node's test runner on every test file. |
| `spawnTimeLimits.constants.ts` | The time limits tests put on child processes they start and wait for. |
| `themes/` | The producer's saved video themes<sup>G30</sup>, one `<id>.theme.json` file each. |
| `pr-develop.yaml` | The workflow GitHub runs on pull requests to `develop`, and on no other pull request. |

</small>

## 3. Shape of the solution

This section gives the model the rest of the document builds on: what test files share during a full run, which shared thing each fix removes, and how CI reuses the same command.

`pnpm test`, run from `apps/ava-video-producer`, checks the Remotion<sup>G18</sup> license keys, compiles the Avandar product components the videos embed, and then starts Node's test runner on every discovered test file. The runner gives each test file its own process and runs `os.availableParallelism() - 1` files at once: 13 on the 14-core Mac the acceptance runs<sup>G1</sup> used, 3 on a 4 vCPU CI runner. The processes share no memory, but they share the app's folder on disk and the machine's CPU. Every failure in the start revision's<sup>G23</sup> full run came from one of three shared things, and each of §4, §5 and §6 removes one of them:

| Shared between test files | How it failed a full run | Fix |
| --- | --- | --- |
| The real `themes/` folder of saved video themes<sup>G30</sup> | One test created and deleted a theme file there while other files hashed or listed the folder | That test saves its theme in a private copy (§4) |
| The generated gallery palette<sup>G5</sup>, `src/gallery/theme-colors.json` | It appeared only once some test built the showcase<sup>G20</sup> in the real tree<sup>G17</sup>, about a minute into the run; files that read it earlier failed | `pnpm test` writes it before any test file starts (§5) |
| CPU time | Spawned scripts and one showcase<sup>G20</sup> build ran past fixed limits of 10 and 120 seconds under the load of a full run | Limits of 90 s and 360 s from one constant (§6) |

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 300}}}%%
flowchart TD
  CMD["pnpm test: license check,<br/>then the product build<br/>into src/avandar/generated/"]
  PAL["New step: refreshPalette writes<br/>src/gallery/theme-colors.json<br/>before any test file starts"]
  RUN["Node test runner:<br/>one process per test file,<br/>13 files at a time on a 14-core Mac,<br/>3 on a 4 vCPU runner"]
  STOCK["Test files that build<br/>stock contracts<br/>or list saved themes"]
  READ["Test files that import<br/>the palette or copy src/<br/>into a temporary<br/>showcase folder"]
  SPAWN["Test files that wait<br/>for a spawned script<br/>or a showcase build"]
  THEMES["Real themes/ folder:<br/>no test writes it now.<br/>The one test that saved<br/>a theme here uses<br/>a temporary copy"]
  LIMITS["SPAWN_TIME_LIMITS:<br/>90 s for a script<br/>expected to exit early,<br/>360 s for a child<br/>that builds the showcase"]
  CMD --> PAL --> RUN
  RUN --> STOCK
  RUN --> READ
  RUN --> SPAWN
  STOCK -- "hash or list" --> THEMES
  PAL -. "file exists for the whole run" .-> READ
  SPAWN -- "kill a hung child after" --> LIMITS
```

> *Only the palette fix adds a step to `pnpm test`. The other two change what tests do while the runner runs them, and CI runs the same command unchanged.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **`refreshPalette`** | The function the showcase<sup>G20</sup> build already used to generate the palette from the product's theme. |
> | **stock contracts<sup>G24</sup>** | The validators and defaults of every stock graphic<sup>G26</sup>, bundled into one module when a film<sup>G3</sup> other than a helper preview<sup>G6</sup> loads. |
> | **showcase<sup>G20</sup>** | The producer's local website that previews its films<sup>G3</sup>. |
> | **`SPAWN_TIME_LIMITS`** | The constant in `apps/ava-video-producer/tests/spawnTimeLimits.constants.ts`. |
> | **vCPU** | A virtual CPU core of a CI runner. |

The three fixes are independent of one another: none calls another's code, and each removes its own failures on its own. §7 shows them working together, as three consecutive full runs that passed every test. The second half of the change, §8, adds a pull request job that runs the same `pnpm test` on a fresh checkout, and a second job that lets it run only when a pull request changes the producer or what it builds from. The job that runs `pnpm test` depends on §5 in particular: a fresh checkout never has the generated palette, so without the new step, whether the tests that read it passed in CI would depend on the order and timing of a parallel run.

## 4. No test writes the producer's real `themes/` folder: the one test that saved a theme there now saves it in a temporary copy

This is the first of the three fixes that make a full parallel run pass. It answers why stock and theme tests failed only in full runs, and how a test now loads a film<sup>G3</sup> in a theme that exists only for that test.

### 4.1 A theme file that one test created and deleted in the real `themes/` failed other test files that hashed or listed the folder

#### The Problem

`themes/` holds the producer's saved video themes<sup>G30</sup>, one `<id>.theme.json` file each: the colours, fonts, timing and camera choices a film<sup>G3</sup> renders with. Stock graphics<sup>G26</sup> are the producer's catalogue of reusable animated graphics, such as `decision-fork`, and the showcase<sup>G20</sup> previews each one. The stock preview parity test<sup>G27</sup>, `stockPreviewDeliveryParity.integration.test.ts`, checks that, for `decision-fork` in a saved custom theme, the showcase's preview code and the server's delivery code compute the same two values: the hash of the theme with its overrides applied (`themeHash`) and the signature of the fonts the film uses (`filmFontSignature`). To load a film in a custom theme, the theme has to be saved, because `ShowcaseFilms.load`, the server's film loader, resolves a theme ID only from saved theme files. So the test wrote `themes/test-stock-parity-<timestamp>.theme.json` into the real folder and deleted it in `finally`.

The file existed for under a second (0.66 s when the parity test<sup>G27</sup> ran alone under a watcher on `themes/`), and in a full run other test files read the folder in that window in two ways:

- **Building the stock graphics<sup>G26</sup>' validators and defaults hashes the folder before and after bundling.** Loading any film<sup>G3</sup> other than a helper preview<sup>G6</sup> first builds the stock contracts<sup>G24</sup>, the bundled validators and defaults for every stock graphic. The build hashes the stock sources<sup>G28</sup>, `themes/` among them, bundles, and hashes again. A theme file that appeared or disappeared during the bundle changed the second hash, and the build threw `Stock renderer changed during preview or render; regenerate it`. The start revision's<sup>G23</sup> full run failed one test in `ShowcaseFilms.helpers.test.ts` and one in `ShowcaseFilms.themes.test.ts` this way.
- **Hashing the folder and loading a film's<sup>G3</sup> theme both list the folder, then read each listed file.** A file listed and then deleted before its read failed the read. The start revision's<sup>G23</sup> full run failed a second `ShowcaseFilms.themes.test.ts` test this way: the first hash could not read the parity test<sup>G27</sup>'s theme file and threw `ENOENT`. A full run on the branch of roadmap milestone<sup>G19</sup> M1, an earlier milestone of the same font system roadmap, failed a caption download test in `createCaptionFilesFromRequest.test.ts` with `Expected captions, got 400`. A caption request answers 400 for any film that fails to load, so that log does not show which of these failures it was.

**File: `apps/ava-video-producer/scripts/stock/buildStockContracts/buildStockContracts.ts`**

```typescript {4,12}
async function _buildGeneration(
  root: string,
): Promise<StockContractGeneration> {
  const sourceHash = await StockFingerprintModule.getSourceHashFromRoot(root);
  // Fingerprint before bundling and verify it afterwards to detect source
  // changes during the build.
  ...
  const result = await build({
    ...
  });
  ...
  await StockFingerprintModule.verifySources({ root, sourceHash });
  return _loadGeneration({ root, hash, contents, sourceHash });
}
```

The two highlighted calls are the two hashes. The check is correct for its purpose, which is to refuse stock contracts<sup>G24</sup> built from sources that changed mid-build. The defect was a test changing a stock source<sup>G28</sup>.

#### The Solution

`ShowcaseFilms.load` takes an optional `themesDirectory`, and the parity test<sup>G27</sup> passes a temporary copy of `themes/` that also holds its custom theme<sup>G30</sup>. The real folder is never written, so every stock contract<sup>G24</sup> build and theme listing in other test files sees the same folder for the whole run. §4.2 describes the option and §4.3 the copy.

### 4.2 The film loader, `ShowcaseFilms.load`, reads saved themes from a folder its caller names, or from the app's `themes/` when the caller names none

**File: `apps/ava-video-producer/scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts`**

```typescript {4,9,15}
async function _loadFilm({
  id,
  rawOptions = {},
  themesDirectory,
}: Readonly<{
  ...
}>): Promise<Film> {
  const options = ShowcaseFilmOptions.optionsSchema.parse(rawOptions);
  const helperFilm = await _loadHelperFilm({ id, options, themesDirectory });
  if (helperFilm) {
    return helperFilm;
  }
  const contracts = await buildStockContracts(appRoot);
  ...
  const base = await _loadBaseFilm({ id, options, themesDirectory });
  ...
}
```

`ShowcaseFilms.load` is `_loadFilm` under its exported name. Both loaders that resolve a theme receive the folder: `_loadHelperFilm` for the showcase's<sup>G20</sup> helper previews<sup>G6</sup>, and `_loadBaseFilm` for every other film<sup>G3</sup> kind. Each passes it to `loadVideoThemeSnapshot` as `options.directory`, which builds its theme store over that folder, or over the app's `themes/` when the value is `undefined`:

**File: `apps/ava-video-producer/scripts/videoTheme/loadVideoThemeSnapshot/loadVideoThemeSnapshot.ts`**

```typescript {8}
export async function loadVideoThemeSnapshot({
  request,
  options = {},
}: Readonly<{
  ...
}>): Promise<VideoThemeSnapshot> {
  const store = createThemeStore({
    directory: options.directory ?? THEMES_DIRECTORY,
  });
  ...
}
```

No production caller passes the option, so caption downloads, posters, the showcase<sup>G20</sup> server's routes, exports and the command-line tools still read the app's `themes/`. This is injection as `docs/rules/testing.md` asks for ("Inject instead of mocking"): production code gains no test-only branch, only a parameter whose default is the earlier behaviour.

The helper-preview<sup>G6</sup> path takes the option too, although the spec<sup>G22</sup>, `docs/superpowers/specs/2026-12-08-font-system-m10-suite-ci-design.md`, named only `_loadBaseFilm` (decision P1 of the plan<sup>G14</sup>, `docs/superpowers/plans/2026-12-08-font-system-m10-suite-ci.md`). Ignoring it for one film<sup>G3</sup> kind would make the option silently wrong for that kind. Two new tests in `ShowcaseFilms.themes.test.ts` cover both paths: each loads a film, a stock film (`stock-decision-fork`) in one and a helper preview (`helper-ease-out`) in the other, in a theme saved only in a temporary copy. Before the option existed, both failed with `Unknown video theme "saved-only-in-directory"`.

The stock fingerprint<sup>G25</sup> still hashes only the real `themes/`. A theme that exists only in a test's copy is not stock source<sup>G28</sup>, so nothing about fingerprinting changes.

### 4.3 `withThemesDirectoryCopy` gives a test a private copy of `themes/` holding one extra saved theme, and deletes the copy afterwards

**File: `apps/ava-video-producer/scripts/showcase/__tests__/withThemesDirectoryCopy.ts`**

```typescript {11,12,13,14,17}
export async function withThemesDirectoryCopy({
  document,
  action,
}: Readonly<{
  ...
}>): Promise<void> {
  const themesDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "themes-directory-copy-"),
  );
  try {
    await fs.cp(path.join(appRoot, "themes"), themesDirectory, {
      recursive: true,
    });
    await fs.writeFile(...);
    await action(themesDirectory);
  } finally {
    await fs.rm(themesDirectory, { recursive: true, force: true });
  }
}
```

The helper copies every saved theme<sup>G30</sup> from the real folder, so a film<sup>G3</sup> loaded from the copy resolves the same saved themes as one loaded from the real folder, plus the test's own. It removes the copy in `finally`, whether the test's action passes or fails. The parity test<sup>G27</sup> and both new `ShowcaseFilms.themes.test.ts` tests call it.

It lives in `scripts/showcase/__tests__/`, because `scripts/showcase/` is the lowest folder that holds both of its users (the parity test<sup>G27</sup> beside it, and `ShowcaseFilms.themes.test.ts` under `scripts/showcase/ShowcaseFilms/__tests__/`), and `docs/rules/testing.md` puts a fixture shared by tests of several modules in the `__tests__/` folder of their lowest common directory. The stock fingerprint<sup>G25</sup> skips every directory named `__tests__`, so the new file changes no fingerprint. Test discovery takes only file names ending in `.test.` plus an extension, so the helper never runs as a test.

A watcher on the real `themes/` folder recorded two events for `test-stock-parity-<timestamp>.theme.json` while the parity test<sup>G27</sup> ran before this change, and none after it, with the test still passing.

## 5. `pnpm test` writes the gallery palette, the generated file of the product theme's colours, before it starts any test file

This is the second fix. It answers why tests that read the gallery palette<sup>G5</sup> passed or failed depending on test order, and why the fix sits in the test command rather than in those tests.

### 5.1 Tests that read the gallery palette failed whenever they started before another test's showcase build had generated it

#### The Problem

The showcase<sup>G20</sup> is the producer's local site, served by `pnpm showcase`, whose pages preview its films<sup>G3</sup> and stock graphics<sup>G26</sup>. Its pages take their colours from the Avandar product's theme: `scripts/readTheme.ts` prints that palette as JSON, read from product source<sup>G16</sup>, and `refreshPalette` writes the JSON to `src/gallery/theme-colors.json`, a gitignored file. Before this change only the showcase's Vite theme plugin called `refreshPalette`, at the start of a showcase build.

Two kinds of test file need the palette to exist before they start:

- **Test files that import `src/gallery/palette.ts`,** which imports the JSON, either directly, as `src/videoTheme/builtInVideoThemes/builtInVideoThemes.test.ts` does, or through a module that imports it, such as the Motion Atlas's<sup>G12</sup> `src/gallery/MotionGallery/referenceBrief.ts` or the theme parity script's `scripts/videoTheme/themeParity/ParityTargets/ParityTargets.ts`. Without the file, the import fails with `ERR_MODULE_NOT_FOUND`.
- **Test files that build or watch the showcase<sup>G20</sup> in a temporary copy of the producer's folder,** a showcase fixture<sup>G21</sup> made by `createShowcaseFixture`, such as `buildShowcaseSite.test.ts` and `showcase-watch-reloads-stock-contracts.integration.test.ts`. The fixture copies `src/` from the real tree<sup>G17</sup> and replaces `scripts/readTheme.ts` with a stub that prints the copied palette, so the fixture's showcase build failed with `ENOENT` when the real tree had no palette to copy.

In a full run, the file first appeared when `showcase-server-starts-and-serves-bounded-routes.integration.test.ts` built the showcase<sup>G20</sup> in the real tree<sup>G17</sup>, 70 seconds into the start revision's<sup>G23</sup> run. A test file that reads the palette passed only if it started after that. On a fresh CI checkout the file does not exist when the run starts.

| Moment in one `pnpm test` run, fresh checkout | Before this change | After |
| --- | --- | --- |
| After the license check<sup>G9</sup> and the product build<sup>G15</sup> | No palette file | The test command writes it |
| Test files start, 13 at a time | Test files that read the palette fail with `ENOENT` or `ERR_MODULE_NOT_FOUND` | They find it |
| A test builds the showcase<sup>G20</sup> in the producer's own folder, about a minute in | It writes the file; test files that read it and start later pass | It computes the same text and leaves the file alone |

#### The Solution

**File: `apps/ava-video-producer/scripts/testing/runProducerTestsCommand.ts`**

```typescript {8,9,10,11,12,13,23}
requireLicense();
const appRoot: string = process.cwd();
// Tests read the generated gallery palette, directly or through a showcase
// fixture's copy of `src/`. Writing it before any test file starts keeps them
// independent of the order a parallel run starts them in. Later showcase
// builds compute the same bytes, so `refreshPalette` leaves the file alone.
const showcasePaths: ShowcasePaths = makeShowcasePathsFromAppRoot(appRoot);
await mkdir(showcasePaths.theme, { recursive: true });
await refreshPalette({
  root: appRoot,
  outputDirectory: showcasePaths.theme,
  paletteFile: showcasePaths.palette,
});
const result: ReturnType<typeof spawnSync> = spawnSync(
  process.execPath,
  [
    "--import",
    "tsx",
    "--import",
    "./scripts/yaml/registerYaml.ts",
    "--test",
    ...process.argv.slice(2),
    ...(await enumerateProducerTests(appRoot)),
  ],
  { stdio: "inherit" },
);
```

This module is the last of the three commands `pnpm test` chains: `scripts/requireLicense.ts`, then the product build<sup>G15</sup>, then `scripts/testing/runProducerTests.ts`, which handles `--help` and imports this module. The order inside it is the fix:

1. `requireLicense()` runs first, unchanged by this branch, so the new step, like the product build<sup>G15</sup>, starts only after the keys are found. `refreshPalette` runs `scripts/readTheme.ts` in a child process, which checks the license again itself.
2. `mkdir` creates `out/showcase/theme`, because `refreshPalette` also writes the showcase's<sup>G20</sup> theme stylesheet there and a fresh checkout has no `out/`.
3. `refreshPalette` writes the palette.
4. Only then are the test files enumerated and the runner started, so no test file can start before the palette exists.

The step covers runs through `pnpm test` only. A test file that reads the palette, started directly with `node --test` on a tree that has none, still fails as it did before.

The file stays stable for the whole run because `refreshPalette` writes it only when its text changes:

**File: `apps/ava-video-producer/scripts/showcase/refreshPalette.ts`**

```typescript {5,6,7,8,9,10,11}
export async function refreshPalette(
  options: Readonly<{ ... }>,
): Promise<void> {
  ...
  if (
    (await readFile(options.paletteFile, "utf8").catch(() => {
      return "";
    })) !== text
  ) {
    await writeFile(options.paletteFile, text);
  }
}
```

The real-tree<sup>G17</sup> showcase<sup>G20</sup> build later in the run computes the same text from the same product source<sup>G16</sup>, so it never rewrites the file, and no test can read it half-written. In each of the nine acceptance runs<sup>G1</sup> (§7), the file-event log shows the palette written exactly once, one to five seconds before the first test result.

The step is code in this module rather than a fourth command in the `test` chain (plan<sup>G14</sup> decision P3). The chain's commands after the license check<sup>G9</sup> are direct entry points<sup>G2</sup>, scripts a developer can also start on their own, so a fourth would be one too: it would need its own `--help` handling and command name, and a place in the tests that check every entry point's help and license refusal<sup>G10</sup> (`scripts/__tests__/direct-help-precedes-license-and-effects.integration.test.ts` and `scripts/__tests__/ProducerLicenseEntryPoints.ts`). `pnpm test --help` now names the step (§9).

Before the fix, with the palette deleted, `builtInVideoThemes.test.ts` run on its own failed with `ERR_MODULE_NOT_FOUND`, and `buildShowcaseSite.test.ts` with `ENOENT`. The spec<sup>G22</sup> also expected `catalogProgressIsolation.integration.test.tsx` to fail, but that file passes without the palette because it uses Node's `module.registerHooks` to load stub modules in place of parts of the page it tests, and none of what it still loads imports the palette. With the palette removed again, `pnpm test --test-shard=1/100000` ran the license check<sup>G9</sup>, the product build<sup>G15</sup>, the new step and exactly one test file (Node sorts the files, and shard 1 of 100000 holds only the first), wrote the palette before its first test result, and both failing files passed afterwards (plan<sup>G14</sup> decision P4).

### 5.2 The palette's path is defined once, in `makeShowcasePathsFromAppRoot`

**File: `apps/ava-video-producer/scripts/showcase/makeShowcasePathsFromAppRoot.ts`**

```typescript {6}
export function makeShowcasePathsFromAppRoot(appRoot: string): ShowcasePaths {
  const pages = path.join(appRoot, "showcase");
  return {
    ...
    theme: path.join(appRoot, "out/showcase/theme"),
    palette: path.join(appRoot, "src/gallery/theme-colors.json"),
  };
}
```

The showcase's<sup>G20</sup> Vite theme plugin, `createShowcaseThemePlugin`, and the test command both read the path from here, so the two writers of the file cannot drift apart. `createShowcaseFixture`'s stub `scripts/readTheme.ts` keeps its own relative URL, `../src/gallery/theme-colors.json` from the copied `scripts/`, which names the same file inside the fixture's root.

## 6. Time limits on scripts that tests spawn and block on, and on one test's showcase server, now stop only a hung child, even under a full parallel run, and come from one constant

This is the third fix. It answers why some command-line tests failed only in full runs, and why their limits went from 10 seconds to 90.

### 6.1 Spawned scripts and one showcase build ran past fixed limits of 10 and 120 seconds under the load of a full run

#### The Problem

Many producer tests check a command-line entry point by spawning it as a child process and asserting on its exit status and output: that it refuses to start without license keys, prints its help, rejects an invalid option, or stops on a missing input before doing any work. They use `spawnSync` with a `timeout`. Eighteen `spawnSync` call sites in 12 files, these checks and four short probes that run a snippet and print its result, used a limit of 10 seconds, except one probe that used 8. `spawnSync` blocks the test file's process until the child exits, so the test runner's own per-test timeout cannot fire while it waits. The `timeout` option is the only thing that stops a hung child, and when it fires it kills the child, which the test sees as a `null` exit status and fails.

Most of these entry points hand their work to a second module, such as `runShowcaseServer.ts` for `scripts/showcase/server/server.ts`, and check the license only in that module's body. The body runs only after `tsx` has compiled and imported every module the second module imports, and the module graphs behind `scripts/showcase/server/server.ts`, `scripts/motion/motion.ts` and `scripts/showcase/buildShowcaseCli.ts` are large. Even with one test file running at a time, the license refusals<sup>G10</sup> of those three took about 10.2 to 10.3 seconds each in a check after this change, already past the old limit. Under a full run, 13 files at once on 14 cores with a load average of 22 to 28 in the start revision's<sup>G23</sup> run, the start took longer still, and the limit killed scripts that were working correctly. The start revision's run failed four cases of `producer-commands-require-valid-license.integration.test.ts` this way.

The occupied-port test<sup>G13</sup>, in `showcase-server-starts-and-serves-bounded-routes.integration.test.ts`, starts the showcase<sup>G20</sup> server on a port another socket already holds and expects it to exit with guidance. The server builds the product and every showcase page before it starts listening, so it meets the occupied port only after that build; it then reports `EADDRINUSE` and exits once its build watchers have stopped. The test killed it after a fixed 120 seconds, and under load the build took longer.

#### The Solution

**File: `apps/ava-video-producer/tests/spawnTimeLimits.constants.ts`**

```typescript {9,16}
export const SPAWN_TIME_LIMITS = {
  /**
   * For a spawned script that does no build, such as one expected to exit
   * early on missing licence keys, `--help`, invalid options or missing
   * inputs, or a short probe that runs a snippet and prints its result. Under
   * a full parallel run a script with a large module graph took up to about
   * 52 seconds to reach its guard. Ninety seconds leaves about 1.7 times that.
   */
  spawnedScriptMs: 90_000,
  /**
   * For a child that builds the product and every showcase page before it
   * can exit, such as the showcase server on an occupied port. That build
   * took up to about 190 seconds under a full parallel run. Three hundred and
   * sixty seconds leaves about 1.9 times that.
   */
  showcaseBuildMs: 360_000,
} as const;
```

All 18 call sites now pass `timeout: SPAWN_TIME_LIMITS.spawnedScriptMs`, and the occupied-port test's<sup>G13</sup> kill timer uses `SPAWN_TIME_LIMITS.showcaseBuildMs`. A larger limit costs a passing run nothing, because a limit only takes effect when a child hangs. Two waits that do not block the test file's process are unchanged, because no full run has shown either failing: the stock-contracts watch test's 60-second wait for a file watcher to rebuild, and the 20-second `timeout` that `watchShowcaseSite.test.ts` gives an asynchronous `execFile` child. The second is a limit on a child process that stays outside `SPAWN_TIME_LIMITS`. The Playwright limits under `tests/e2e/design-tokens/`, which `pnpm test` does not run, are unchanged too.

The suite's concurrency stays at Node's default. Running fewer files at once would also have avoided these kills, but it would hide other races between test files rather than remove them, and the goal of this change is a passing parallel run (decision M10-D6).

### 6.2 The limits leave 1.7 and 1.9 times the slowest times measured over nine full parallel runs

The spec's<sup>G22</sup> acceptance rule sets the margin: in each acceptance run<sup>G1</sup>, the slowest subtest in the files with a spawn limit must take at most half the script limit, and the occupied-port test<sup>G13</sup> at most half the build limit. A run outside that margin still counts, but the limits are reconsidered with the measured numbers, and never lowered to fit.

| Limits | Runs, head | Slowest spawned script | Occupied-port test | Within half of each limit |
| --- | --- | --- | --- | --- |
| 60 s, 300 s | 1 to 3, `524be4112` | 36.7, 33.7, 39.4 s | 173.8, 174.1, 159.5 s | No |
| 90 s, 360 s | 4 to 6, `a8fff2f3e` | 51.8, 35.5, 23.5 s | 189.4, 165.3, 144.8 s | Runs 5 and 6 only |
| 90 s, 360 s | 7 to 9, `130d7324c` | 16.9, 16.8, 20.9 s | 141.3, 122.0, 135.5 s | Yes |

Runs 1 to 3 passed every test but missed the margin, so the limits went up to restore twice their maxima: 2 × 39.4 = 78.8 s became 90 s, and 2 × 174.1 = 348.2 s became 360 s (decision M10-D9, plan<sup>G14</sup> decision P9). Run 4 then started at a load average of 10.2 with other heavy processes on the machine and measured 51.8 s and 189.4 s, which is why the docstrings above state those maxima and the margins they leave, about 1.7 and 1.9 times, instead of "more than twice". In eight of the nine runs the slowest spawn was the license refusal<sup>G10</sup> of `scripts/showcase/server/server.ts` or `scripts/showcase/buildShowcaseCli.ts`, and in run 6 it was the test that calls the showcase's<sup>G20</sup> export function, `renderFilm`, in a spawned process without keys ("direct exports with missing keys create no output directory"). The three runs on the final head, 7 to 9, stayed within half of both limits.

The spec<sup>G22</sup> and the plan<sup>G14</sup> still call the module `tests/SpawnTimeLimits.ts` and its export `SpawnTimeLimits`, and the spec's description of the two limits, which cites M10-D9, still says "more than twice the slowest such spawn". The code review renamed the module to `tests/spawnTimeLimits.constants.ts` and the export to `SPAWN_TIME_LIMITS`, following the repository's rules for constants-only files and constant names, and rewrote the docstrings with run 4's numbers. The values did not change.

## 7. Three consecutive full parallel runs on the final head passed all 4,817 tests without writing into the source tree

This section is the evidence that §4 to §6 together make one parallel run pass. The spec's<sup>G22</sup> acceptance criterion is three consecutive passing runs, each recorded as below; a failing run restarts the count.

### 7.1 Each run first deleted the producer's generated files, then ran `pnpm test` while a logger recorded every file change in the producer's folder

Each run, in a worktree of this branch:

1. Recorded the head, the time and the load average, and confirmed that no other `node --test` or producer command was running.
2. Timed `node --import tsx -e 1` three times, because an oversized `tsx` compile cache slows the start of every spawned script, and cleared that cache if a start took more than 2 seconds. Only run 6's first start did, at 2.08 seconds.
3. Removed the ignored generated outputs, so a test could not pass on a file an earlier run had left: `git clean -fdX -- out src/avandar/generated src/gallery/theme-colors.json` in `apps/ava-video-producer`. This reproduces CI's fresh checkout (decision M10-D8).
4. Started a recursive file-event logger (Node `fs.watch`) on `apps/ava-video-producer`, ignoring `node_modules` and `.git`.
5. Ran `pnpm test` with Node's `spec` reporter and a JUnit reporter (plan<sup>G14</sup> decision P5). The JUnit file records each test's file and duration, which the margin check in §6.2 needs, because the `spec` reporter names no file for a passing test.
6. Checked the result: exit code 0 and no failed test; file events only under `out/`, on `.env.local`, the producer's key file<sup>G8</sup>, and the temporary files the license check<sup>G9</sup> writes it through, and on `src/avandar/generated/` and the gallery palette<sup>G5</sup> before the first test result; `git status --porcelain` empty before and after; the slowest spawn and the occupied-port test<sup>G13</sup> within half their limits; and the font manifest digest test<sup>G4</sup> run, with no test from the manual font gates<sup>G11</sup>.

### 7.2 Runs 7, 8 and 9 passed every check

All three ran on head `130d7324c`, on a 14-core macOS arm64 machine with Node 24.19.0. Each passed 4,817 of 4,817 tests with exit code 0. Each left `git status --porcelain` empty, wrote nothing into the source tree outside the allowed paths, and wrote the generated outputs only before its first test result. Each ran the font manifest digest test's<sup>G4</sup> 3 cases and no test from `tests/font-oracle/` or `tests/font-generation/`.

| Run | Start (UTC) | Load average before (1, 5, 15 min) | Wall time | Node `duration_ms` | Slowest spawned script | Occupied-port test |
| --- | --- | --- | --- | --- | --- | --- |
| 7 | 2026-12-09 00:05:20 | 9.15, 13.12, 15.85 | 757 s | 743,289 | 16.9 s | 141.3 s |
| 8 | 2026-12-09 00:18:02 | 4.77, 10.33, 15.37 | 745 s | 737,016 | 16.8 s | 122.0 s |
| 9 | 2026-12-09 00:30:30 | 4.29, 8.32, 12.93 | 792 s | 782,832 | 20.9 s | 135.5 s |

For comparison, the start revision's<sup>G23</sup> run took 14 minutes 12 seconds and failed 11 tests.

Runs 1 to 6 ran on earlier heads. Runs 1 to 3 (60 s and 300 s limits) and 4 to 6 (before the code review's fixes) each passed 4,817 of 4,817 tests with a clean tree; §6.2 gives their timings. The code review then changed the test command's code, moved the parity test<sup>G27</sup>'s and the two new theme tests' temporary copies of `themes/` into `withThemesDirectoryCopy`, and renamed the limit constant in the 13 files that import it, so the three runs were repeated on the final head.

## 8. Pull request CI runs the producer suite when a pull request changes the producer or what it builds from

This is the second half of the change, and the only part outside the producer's folder: two jobs appended to `.github/workflows/pr-develop.yaml`, the workflow that runs on every pull request to `develop`. No existing job changes.

A reader might assume the job hands the license keys to `pnpm test` as environment variables, which the license check<sup>G9</sup> accepts and which the producer README used to suggest for CI. It does not. One step writes the keys to a key file<sup>G8</sup>, and the test step receives only the file's path. The job also does not run on every pull request: a second, cheap job decides from the changed file names.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 520, 'rankSpacing': 30}}}%%
flowchart TD
  EVENT["A pull request to develop is opened, updated or edited"]
  DETECT["video-producer-changes: git diff --name-only base...head,<br/>matched against the producer's inputs, writes changed=true or false"]
  GATE{"test-video-producer runs only if<br/>check-skip did not skip,<br/>changed is true, and the head<br/>branch is in this repository"}
  SKIPPED["test-video-producer is skipped,<br/>and GitHub reports it as successful"]
  INSTALL["Check out, install dependencies,<br/>install ffmpeg and ffprobe from apt"]
  KEYS["Write the two license secrets to a 0600 key file<br/>in the runner's temporary folder"]
  TEST["pnpm test in apps/ava-video-producer,<br/>with only REMOTION_KEYS_FILE, the file's path, in its environment"]
  REMOVE["Remove the key file, whatever happened before"]
  EVENT --> DETECT --> GATE
  GATE -- "no" --> SKIPPED
  GATE -- "yes" --> INSTALL --> KEYS --> TEST --> REMOVE
```

> *The secrets enter one step, the key-file<sup>G8</sup> step, and leave it only as a file on disk, so the step that runs the suite gets only the file's path.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **check-skip** | The workflow's existing job that skips heavy checks when every commit qualifies, for example by touching only documentation. |
> | **0600** | File permissions that let only the runner's user read or write the file. |

### 8.1 The `video-producer-changes` job reports `changed=true` when the pull request changes a file under the producer or under one of the four product source folders, a listed repository-root file, or the workflow itself

**File: `.github/workflows/pr-develop.yaml`**

```yaml {10,12,23,27}
  video-producer-changes:
    ...
    steps:
      ...
      - id: match
        ...
        run: |
          ...
          changed_files="$RUNNER_TEMP/video-producer-changed-files.txt"
          git diff --name-only "$BASE_SHA...$HEAD_SHA" > "$changed_files"
          ...
          set +e
          grep -Eq \
            -e '^apps/ava-video-producer/' \
            -e '^(src|shared|packages|public)/' \
            -e '^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc)$' \
            -e '^tsconfig[^/]*\.json$' \
            -e '^lingui\.config\.ts$' \
            -e '^\.env\.video-producer\.example$' \
            -e '^\.github/workflows/pr-develop\.yaml$' \
            "$changed_files"
          match_status=$?
          set -e
          case "$match_status" in
            0) echo "changed=true" >> "$GITHUB_OUTPUT" ;;
            1) echo "changed=false" >> "$GITHUB_OUTPUT" ;;
            *) exit "$match_status" ;;
          esac
```

`BASE_SHA` and `HEAD_SHA` are the pull request's base and head commits, passed through the step's `env:` rather than written into the script. The job checks out the full commit history without downloading file contents up front (`fetch-depth: 0`, `filter: blob:none`), so that both commits are present. Each pattern names one kind of input:

| Pattern | Covers | Why it is listed |
| --- | --- | --- |
| `apps/ava-video-producer/` | The producer itself | It is the code under test |
| `src/`, `shared/`, `packages/`, `public/` | The product source roots<sup>G16</sup> | The product build<sup>G15</sup> compiles product components only from these four folders, which `scripts/lib/ProductSources.ts` enforces, and records every file it compiled, with its hash, in `src/avandar/generated/build.json`. `packages/` also holds `@avandar/utils`, which the producer imports |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.npmrc` | The workspace's install configuration | `pnpm install` reads them |
| `tsconfig*.json` at the root | TypeScript configuration | TypeScript reads them; the producer's `avandar-adapter/tsconfig.json`, for one, extends the root `tsconfig.app.json` |
| `lingui.config.ts` | Lingui configuration | The product build<sup>G15</sup> runs the Lingui macro with no explicit configuration, so `@lingui/conf` searches upward from the producer and finds this file (plan<sup>G14</sup> decision P2) |
| `.env.video-producer.example` | The producer's key template | It belongs to the producer but lives at the repository root, outside the first pattern. Nothing in the install, the product build<sup>G15</sup> or the suite reads it |
| `.github/workflows/pr-develop.yaml` | This workflow | A change to the job runs the job |

The root `postcss.config.js` and `tailwind.config.js` are not listed, because neither build reads them: the product build<sup>G15</sup> passes PostCSS an inline plugin list and Tailwind an inline configuration, and the showcase's<sup>G20</sup> Vite configuration sets `configFile: false` and `css.postcss: {}` (plan<sup>G14</sup> decision P2).

Each case of the step's failure handling decides between running the suite, skipping it, and failing red:

- **The changed file names are written to a file before `grep` matches them.** Piped straight into `grep`, a failing `git diff` would give `grep` empty input, which reads as no match: the step would write `changed=false` and the suite would silently not run. A step without an explicit `shell` runs under `bash -e`, without `pipefail` [1], so the pipe would hide the failure. Writing to a file first makes a failing `git diff` end the step red.
- **`set +e` surrounds the `grep`.** Under `bash -e`, `grep`'s exit status 1 (no match) would end the step red instead of writing `changed=false`.
- **Any other `grep` status fails the step** (plan<sup>G14</sup> decision P6), so a read error never turns into `changed=false`.

Worked examples, run locally against real commits of this repository with the step's script extracted from the workflow:

| Commit range | Changed files | Result |
| --- | --- | --- |
| This branch, `6a45715c8...130d7324c` | 27 files, the first matching one being `.github/workflows/pr-develop.yaml` | `changed=true` |
| `develop` commit `8549169ec`, against its parent | `docs/review-protocol-roadmap-status.md` | `changed=false` |
| `develop` commit `ad2d948b5`, against its parent | One test file under `supabase/functions/` | `changed=false` |
| `develop` commit `cfd7f96be`, against its parent | `pnpm-lock.yaml` | `changed=true` |
| An unknown base commit | `git diff` exits 128 | The step fails, and writes no output |

`git diff --name-only` lists only the new path of a renamed file, so a pull request whose only producer-related change moves a file out of the listed paths reports `changed=false`. §12 asks whether to close that gap.

### 8.2 The `test-video-producer` job installs the workspace and `ffmpeg`, writes the license key file, runs `pnpm test` and removes the key file, in that order

The job runs on a pinned `ubuntu-24.04` image, because some `ubuntu-latest` runners resolve to Ubuntu 26.04, and has a 60-minute timeout (decisions M10-D5 and M10-Q3). Nothing has measured the suite on Linux yet; the spec<sup>G22</sup> estimates 25 to 45 minutes, and the slowest single test file, about 8 minutes alone at the end of the start revision's<sup>G23</sup> run, is a floor that sharding cannot lower.

The job's steps run in this order, and §8.3 traces the guarantee the order carries: the key file<sup>G8</sup> exists only from the end of the install to the end of the job.

#### Step 1. `actions/checkout@v5`, `corepack enable`, `actions/setup-node@v5`, `pnpm install --frozen-lockfile`

The same install the workflow's other jobs use, with the workflow's pinned `NODE_VERSION` (24.15.0) and the pnpm store cache. The checkout sets `persist-credentials: false`, so the repository token is not left in the checkout's Git configuration while pull request code runs. The local acceptance runs<sup>G1</sup> used Node 24.19.0, within the same `engines` range.

#### Step 2. `Install ffmpeg and ffprobe`

`sudo apt-get install ffmpeg` puts `ffmpeg` and `ffprobe` on `PATH`. Two test files run them: `scripts/lib/MediaHelpers/MediaHelpers.test.ts` and `scripts/lib/FrameGateMeasurements/__tests__/frame-gate-measures-and-classifies-transitions.integration.test.ts`. The producer looks for `ffmpeg` in `FFMPEG_BIN`, then in the `ffmpeg-static` package's binary, then on `PATH`, and for `ffprobe` in `FFPROBE_BIN`, then on `PATH`. The `ffmpeg-static` binary does not exist in this workspace, because pnpm runs dependency install scripts only for `duckdb` (`onlyBuiltDependencies` in the root `package.json`). Without this step those tests fail. The job installs no browser and no Python: no test in `pnpm test`'s discovery launches a browser, and the font gates<sup>G11</sup> that need one stay manual.

#### Step 3. `Write the Remotion license key file`

Writes `$RUNNER_TEMP/remotion-license.env` from the two repository secrets, as §8.4 describes. It runs after the install, so no dependency install script runs while the file exists.

#### Step 4. `Run the producer suite`

`pnpm test` in `apps/ava-video-producer`, with `REMOTION_KEYS_FILE` set to the key file's<sup>G8</sup> path. It is the same command as locally: license check<sup>G9</sup>, product build<sup>G15</sup>, gallery palette<sup>G5</sup>, then every discovered test file, including the font manifest digest test<sup>G4</sup> `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`. Node's default concurrency runs 3 files at a time on the 4 vCPU runner.

#### Step 5. `Remove the license key file`

`rm -f` the key file<sup>G8</sup> under `if: always()`, so it runs whether the suite passed, failed or was cancelled. The runner is discarded after the job anyway, so this step removes the file early rather than closing a gap.

### 8.3 The license key file exists only from the end of the install to the end of the job, even when the suite fails

The order of the job's steps bounds how long the key file<sup>G8</sup> exists on the runner. Two properties follow, each from one step's position:

- **No dependency install script runs while the key file<sup>G8</sup> exists.** Step 1's `pnpm install` has finished, and with it the only dependency install script pnpm runs here, `duckdb`'s, before Step 3 writes the file.
- **The file is removed even when the suite fails or the run is cancelled.** Step 5 runs under `if: always()`, so a failing, timed-out or cancelled Step 4 is still followed by the removal.

### 8.4 The license secrets never enter the environment of the test step or its child processes, or the log

**File: `.github/workflows/pr-develop.yaml`**

```yaml {7,8,19,20,21,22,26}
  test-video-producer:
    ...
    steps:
      ...
      - name: Write the Remotion license key file
        env:
          REMOTION_PUBLIC_KEY: ${{ secrets.REMOTION_PUBLIC_KEY }}
          REMOTION_PRIVATE_KEY: ${{ secrets.REMOTION_PRIVATE_KEY }}
        run: |
          ...
          if [ -z "$REMOTION_PUBLIC_KEY" ] || [ -z "$REMOTION_PRIVATE_KEY" ]; then
            echo "::error::The REMOTION_PUBLIC_KEY and REMOTION_PRIVATE_KEY repository secrets are required (Settings, Secrets and variables, Actions)."
            exit 1
          fi
          case "$REMOTION_PUBLIC_KEY$REMOTION_PRIVATE_KEY" in
            *"'"* | *$'\n'* | *$'\r'*)
              ...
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
```

The secrets appear in one place, this step's `env:`, and no `${{ secrets.* }}` expression appears inside any `run:` script. The step refuses an empty value, and a value holding a single quote or a line break, which a single-quoted line of the key file<sup>G8</sup> cannot hold, each with a fixed `::error::` message that names no value. It writes the file under `umask 077`, so the file is created with mode 0600, in the runner's temporary folder outside the checkout. `printf` is a shell builtin, so neither value appears in any process's argument list. Nothing prints a value, its length or a prefix, and nothing reads the file back to the log.

The test step's environment holds only the path. From there the producer's own code keeps the values out of every child process's environment:

- **The license check<sup>G9</sup> reads the keys from the key file<sup>G8</sup> in place, and copies neither the file nor the keys anywhere.** `requireLicense` first calls `copyRootEnvFile`, which copies the root `.env.video-producer.local` into the app only when no key file is named, and then `getRemotionLicenseFromAppRoot`, which reads the public and private key from the named file without adding them to `process.env`. Keys in the environment would take precedence over the file, and the test step has none.
- **Children of tests that check license handling get an allowlisted environment.** Those tests build the child's environment with `LicenseFixtures.licenseTestEnvironment`, from `PATH`, `HOME`, temporary-folder and locale variables plus a `REMOTION_KEYS_FILE` naming the test's own fixture key file<sup>G8</sup>, so the CI path does not reach them. A child started with the parent's environment inherits the path, never the values.
- **Remotion's<sup>G18</sup> browser code never sees the path.** `remotion.config.ts` renames every inherited `REMOTION_*KEY*` variable except the public key, `REMOTION_KEYS_FILE` included, to an `AVANDAR_` name before the Remotion command line assembles its browser environment, because that command line passes every `REMOTION_` variable through to browser code.

GitHub replaces registered secret values in logs, but because a secret can be transformed in many ways, that redaction is not guaranteed [2], and this repository's logs are public. Masking is therefore a backstop, not the protection: the protection is that no step and no test prints a value. The suite already asserts, with inert fixture keys, that bundles and command output never contain the private key. That protection holds only for the code under test: the test step runs whatever code a pull request from a branch of this repository brings, and that code can read the key file<sup>G8</sup>.

No test reaches a real Remotion<sup>G18</sup> render with the CI key, so CI never reports a render to Remotion as usage of the real license (plan<sup>G14</sup> decision P8). `renderFilm`, the showcase's<sup>G20</sup> export function, checks the license and then the film's<sup>G3</sup> text-fit report<sup>G29</sup> before it bundles or renders, and the two tests that call it directly, without a child process, expect it to stop at that text check.

Both new jobs set `permissions: contents: read`, because neither needs to write, and the test job runs pull request code next to a key file<sup>G8</sup> (decision M10-D4).

### 8.5 The test job is skipped for fork pull requests, for pull requests that change nothing the producer builds from, and for pull requests exempt from heavy checks, and a skipped job never blocks a merge

**File: `.github/workflows/pr-develop.yaml`**

```yaml {3,4,5,6}
  test-video-producer:
    needs: [check-skip, video-producer-changes]
    if: >-
      needs.check-skip.outputs.should-skip != 'true' &&
      needs.video-producer-changes.outputs.changed == 'true' &&
      github.event.pull_request.head.repo.full_name == github.repository
```

The job runs only when all three conditions hold:

- **The workflow's `check-skip` job did not exempt the pull request from heavy checks.** That existing job exempts a pull request when every commit says `[skip deploy]` or touches only safe documentation and agent-skill files. The new job respects it, as the other heavy jobs do.
- **The `video-producer-changes` job reported a change.** The test job waits only for that job and `check-skip`, not for `lint-typecheck`, the lint and type-check job the workflow's other test jobs wait for, so its long run starts at once.
- **The pull request's branch is in this repository.** GitHub does not pass repository secrets to `pull_request` runs triggered from a fork [3], so for a fork the key-file<sup>G8</sup> step could only fail. A maintainer verifies a fork's producer change locally or on a branch of this repository. The trigger stays `pull_request`; the job never uses `pull_request_target`, so code from a fork never runs with secrets.

The job is not part of `test-quick`, the workflow's aggregate check, whose `needs` are unchanged, so a skipped producer job can neither skip nor hold up that check. It is not a required check either. If the owner makes it one, a job skipped by its `if` reports success and does not block a merge [4] (decision M10-D1).

### 8.6 Local dry runs checked both jobs' scripts, but neither job has run on GitHub yet

What was checked locally, with inert key values and never the real keys:

| Check | Result |
| --- | --- |
| `actionlint .github/workflows/pr-develop.yaml`, with `shellcheck` on `PATH` | Only the existing finding on `pr-test-e2e`'s `if: false`, which this change does not touch |
| The change-detection script against five commit ranges (§8.1) | Each gave the expected result |
| The key-file<sup>G8</sup> script with inert values in an empty environment | Exit 0, no output, a file with mode 0600 that `REMOTION_KEYS_FILE=<file> node --import tsx scripts/requireLicense.ts` accepts |
| The key-file<sup>G8</sup> script with an empty value, and with a value holding a quote | Exit 1, the fixed message, and no file |
| `git diff 6a45715c8 -- .github/workflows/pr-develop.yaml` | Only added lines, after the last existing job |

The job itself is not proven: it has never run on GitHub, because this branch has not been pushed. Its first run will be on pull request 338, which merges the font system's integration branch<sup>G7</sup>, `feat/video-producer-font-system`, into `develop`, once that branch is pushed. This branch merges into the integration branch, and the workflow runs only on pull requests to `develop`. That run should show `video-producer-changes` reporting a change, `test-video-producer` passing with its duration, the font manifest digest test<sup>G4</sup> in the job's log, and neither key value in the log. Case-sensitive file names, the apt `ffmpeg` version and timing on a 4 vCPU runner can be tested only there, on Linux; any such failure becomes a fix or a follow-up, and a run over 30 minutes becomes a follow-up to split the suite with Node's `--test-shard` (decision M10-Q3).

### 8.7 The producer README and the font asset doc describe the job

`apps/ava-video-producer/README.md`'s **License keys** section now says which pull requests run `pnpm test` in CI, how CI supplies the keys through the same file override developers can use, and that fork pull requests skip the job. Its sentence "Environment variables take precedence over the file for CI" now reads "Environment variables take precedence over the key file<sup>G8</sup>", so it no longer suggests that CI passes keys through the environment. `apps/ava-video-producer/docs/font-system/font-assets.md` said that repository CI does not run the producer suite; it now says that pull request CI runs the ordinary suite, including the font manifest digest test<sup>G4</sup>, and not the font generation gate, `pnpm fonts:test`.

## 9. Interface changes

This change has no product or showcase<sup>G20</sup> UI. Its user-visible surfaces are the producer's command-line help and the pull request's checks.

`pnpm test --help`, run from `apps/ava-video-producer`, now names the palette step in its purpose line and in a new detail line:

```text
Build product components and the gallery palette, then run producer-owned unit and integration tests.

Usage: pnpm test [node-test-options...]

Node test-runner options are forwarded unchanged. Default: run all producer-owned test files.
The Remotion license is required before the product build or test runner starts.
The gallery palette (src/gallery/theme-colors.json) is written before the first test file starts.
The pretest lifecycle hook is inert; this command owns its build prerequisites.
...
```

`pnpm pretest --help` changed the same way: "The test command checks the license and builds product components and the gallery palette<sup>G5</sup> itself."

The two new checks cannot be captured, because the job has not run on GitHub yet (§8.6). This wireframe shows where they appear on a pull request's checks list:

```text
Pull request that changes apps/ava-video-producer/:
  PR Checks on Develop / video-producer-changes (pull_request)   passed
  PR Checks on Develop / test-video-producer (pull_request)      passed or failed

Pull request that changes only docs/:
  PR Checks on Develop / video-producer-changes (pull_request)   passed
  PR Checks on Develop / test-video-producer (pull_request)      skipped

Key: "PR Checks on Develop" is the name of .github/workflows/pr-develop.yaml.
```

When a secret is missing, the key-file<sup>G8</sup> step fails with this annotation on the run:

> The REMOTION_PUBLIC_KEY and REMOTION_PRIVATE_KEY repository secrets are required (Settings, Secrets and variables, Actions).

When a secret holds a single quote or a line break, it fails with this one instead:

> A Remotion<sup>G18</sup> license secret contains a quote or a line break, which the key file<sup>G8</sup> cannot hold.

## 10. Decisions

The milestone's design spec<sup>G22</sup>, `docs/superpowers/specs/2026-12-08-font-system-m10-suite-ci-design.md`, numbers its decisions M10-Q1 to M10-Q4 and M10-D1 to M10-D9, and its implementation plan<sup>G14</sup>, `docs/superpowers/plans/2026-12-08-font-system-m10-suite-ci.md`, adds P1 to P9 for choices the spec left open. Each appears below once; where the spec and the plan record the same choice, both IDs share a bullet.

Making one full parallel run pass:

- **The film<sup>G3</sup> loader, `ShowcaseFilms.load`, takes an optional themes folder, so the one test that needs a theme of its own saves it in a private copy (M10-Q4).** The rejected alternative copied the whole app root and imported the film loader from the copy, which is heavy and builds a second module graph; one optional parameter is the injection `docs/rules/testing.md` asks for. It would change if a test needed more of the app isolated than the themes folder, such as the stock sources<sup>G28</sup>.
- **`ShowcaseFilms.load` uses the caller's themes folder for every kind of film<sup>G3</sup>, including helper previews<sup>G6</sup>, the short films that each demonstrate one animation helper (P1).** The spec<sup>G22</sup> named only `_loadBaseFilm`. Leaving `_loadHelperFilm` out would make the option silently ignored for helper previews, and including it costs one property and one test. It would change only if helper previews stopped accepting saved themes<sup>G30</sup>.
- **`pnpm test` writes the gallery palette<sup>G5</sup> before any test file starts, rather than each showcase fixture<sup>G21</sup>, a test's temporary copy of the producer's folder, writing its own (M10-D7).** The fixture-only fix, the default the spec<sup>G22</sup> first listed, left the test files that import the palette module order dependent; one step in the command that already owns the suite's build steps fixes every test that reads the palette. It would change if the palette became a tracked file, which needs no step.
- **The palette step is code in `runProducerTestsCommand.ts`, right after its license check<sup>G9</sup>, not a fourth script in the chain `pnpm test` runs (P3).** The chain's scripts after the license check are direct entry points<sup>G2</sup>, so a new one would need its own `--help` handling, a command name and a place in the tests' lists of entry points, all for a step of a few lines. It would change if another command needed the palette before it starts.
- **Every limit on a script a test spawns and blocks on, and the occupied-port test's<sup>G13</sup> kill timer, comes from one constant module (M10-D6).** The rejected alternatives were raising each limit in place, converting the spawns to asynchronous children under per-test timeouts (more churn for the same protection), and running fewer files at once (which hides races instead of removing them). It would change if one kind of child needed a limit different from its group, which argues for a third named limit rather than numbers in place.
- **The limits are 90 s and 360 s, raised from 60 s and 300 s after the first three acceptance runs<sup>G1</sup> (M10-D9, P9).** Keeping 60 s and 300 s was rejected because those runs measured margins of only 1.52 and 1.72 times, against the spec's<sup>G22</sup> target of twice the slowest measured time. A CI run in which the slowest spawn passes 45 s or the occupied-port test<sup>G13</sup> passes 180 s would argue for raising them again; they are never lowered to fit.

The CI jobs:

- **The license keys reach the test step as a 0600 key file<sup>G8</sup> in the runner's temporary folder, named by `REMOTION_KEYS_FILE` (M10-Q1).** The rejected alternative put both secrets in the `env:` of the `pnpm test` step, which needs no code change but places the private key in the environment of a long step and every child it spawns, including children some tests start with `...process.env`, and diverges from the key-file override developers use. It would change only if the license check<sup>G9</sup> stopped accepting a key file.
- **The paths that make `video-producer-changes` report a change cover the producer, the four product source<sup>G16</sup> folders, the workspace's install and build configuration, and the workflow itself (M10-Q2).** The rejected list held only the producer, `@avandar/utils`, the workspace configuration and the workflow, which misses product changes the product build<sup>G15</sup> compiles; CI minutes are free for a public repository, and the job is not required. The comment beside the list names `scripts/lib/ProductSources.ts` as the source of the four folders. It would change if the repository became private, so that product-only pull requests cost CI minutes.
- **`video-producer-changes` matches the root `lingui.config.ts`, and not the root `postcss.config.js` or `tailwind.config.js` (P2).** The product build's<sup>G15</sup> Lingui macro resolves the root `lingui.config.ts`, while PostCSS, Tailwind and the showcase's<sup>G20</sup> Vite build all receive inline configuration. It would change if either build started reading another root file.
- **The suite runs as one CI job with a 60-minute timeout, not split into shards, until its first real run is measured (M10-Q3).** The rejected alternative split the suite into two `--test-shard` jobs; one job needs one install and one product build<sup>G15</sup>, and sharding cannot beat the slowest single file. A first run over 30 minutes reverses it, as a follow-up to shard.
- **The producer test job is not added to `test-quick`, the workflow's aggregate check of its other test jobs (M10-D1).** Adding it to `test-quick`'s `needs` was rejected so that a skipped producer job can neither skip nor hang the existing aggregate check. It would change if `test-quick` ran under `if: always()` and checked each of its needs' results itself, because GitHub skips a job whose need was skipped only when the job has no such condition. Making the job required is a separate decision, the repository owner's.
- **A small `git diff` job detects producer changes (M10-D2).** The rejected alternatives were the third-party `dorny/paths-filter` action, a new dependency in place of about ten lines of shell, and extending `check-skip`, an unrelated job. The small job changes no existing job and fails red on error. It would change if several jobs needed path filters, where a shared action would pay off.
- **The change-detection step fails on a `grep` error as well as on a failing `git diff` (P6).** Treating any non-zero `grep` status as no match was rejected, because a read error would then silently skip the suite. Nothing short of a different matcher would change it.
- **Fork pull requests skip the job (M10-D3).** Running it and failing without keys was rejected, because GitHub withholds secrets from fork runs, so the check would fail on every fork pull request, whatever it changed. It would change if a safe way to supply the keys to fork runs existed without `pull_request_target`.
- **Both new jobs set `permissions: contents: read` and check out with `persist-credentials: false` (M10-D4).** GitHub's defaults were rejected, because the test job runs pull request code next to a key file<sup>G8</sup> and needs no write token. A future step that must write, such as a comment, would need its own scoped permission.
- **The job runs on a pinned `ubuntu-24.04` with `ffmpeg` from apt (M10-D5).** `ubuntu-latest` was rejected because some runners resolve it to Ubuntu 26.04, and the first proof should run on a known image; apt supplies `ffmpeg` because `ffmpeg-static` has no binary under pnpm's install-script allowlist. A passing run on 26.04, or an allowlisted `ffmpeg-static`, would change it.
- **`test-video-producer` is the YAML block the spec<sup>G22</sup> drafted with comments added, and `video-producer-changes` follows the spec's description of that job (P7).** No alternative was weighed: the plan<sup>G14</sup> kept what the spec had already checked with `actionlint` and dry runs. The code review later corrected two of the added comments, the runner pin's reason and the root key template's place in the path list.
- **No test reaches a real Remotion<sup>G18</sup> render with the CI key, so the workflow needs no guard against it (P8).** This records a check rather than a choice between alternatives: render entry points check the license and the text-fit report<sup>G29</sup> first, and the suite's in-process callers assert a rejection before rendering. A new test that renders with the license check's<sup>G9</sup> key would change it.

Acceptance:

- **Each acceptance run<sup>G1</sup> first deletes the producer's generated files, and does so only in this branch's worktree (M10-D8).** A warm tree was rejected, because files a previous run left can hide order dependence that CI's fresh checkout would expose. The cleaning never runs in the integration branch's<sup>G7</sup> checkout, whose `out/` folder feeds a running showcase<sup>G20</sup> server. It would change if CI's fresh checkouts, rather than local runs, became the acceptance record.
- **The palette step's end-to-end check runs `pnpm test --test-shard=1/100000` (P4).** It runs the license check<sup>G9</sup>, the product build<sup>G15</sup>, the new step and exactly one test file, instead of a full run of over 12 minutes to check one ordering fact. It relies on Node putting only the first of the sorted files in shard 1, which a three-file probe confirmed, and would change if Node stopped doing so.
- **Acceptance runs<sup>G1</sup> add a JUnit reporter to Node's default `spec` reporter (P5).** The `spec` reporter alone was rejected, because it names no file for a passing test, and the margin check needs each test's file and time. It would change if the `spec` reporter printed each passing test's file.

## 11. Deliberately not handled

- **The manual font gates<sup>G11</sup> (`pnpm fonts:oracle`, `pnpm fonts:verify` and `pnpm fonts:test`) stay out of CI and out of `pnpm test`'s discovery.** They need a pinned Chrome or a pinned Python environment.
- **Making `test-video-producer` a required check is the repository owner's branch protection decision.**
- **Sharding the suite waits for the first real run.** It becomes a follow-up only if that run takes more than 30 minutes.
- **Slow test files are unchanged,** among them `src/stock/textFit/__tests__/ownBoxStockTextFit.integration.test.tsx`, which ran alone for about 8 minutes at the end of the start revision's<sup>G23</sup> run.
- **The showcase<sup>G20</sup> server still waits for its build on an occupied port** before it exits, because it binds the port only after building. Binding the port before the build, so that `EADDRINUSE` arrives at once, is a possible follow-up; today the occupied-port test<sup>G13</sup> also reads the built bundles to check that no key leaked into them.
- **Growth of the `tsx` compile cache on developers' machines is a machine condition.** AVA-790, the Linear issue this change answers ("Make the video producer test suite pass in one parallel run"), also reports it as a cause of slow starts. The acceptance procedure times a `tsx` start before each run instead.
- **The existing `actionlint` finding on `pr-test-e2e`'s `if: false` is outside this change.**
- **AVA-790's list of causes is partly stale.** It blames `showcase-watch-reloads-stock-contracts.integration.test.ts` for editing a real source file; that test now edits only its fixture's copy, and it failed only through the missing palette (§5). The issue's description is left as it is.
- **Roadmap milestone<sup>G19</sup> M3 may also change `stockPreviewDeliveryParity.integration.test.ts` and nearby `ShowcaseFilms` code.** The two milestones merge into the integration branch<sup>G7</sup> one after the other, and the second resolves the overlap. Moving the parity test<sup>G27</sup>'s body into the `withThemesDirectoryCopy` callback re-indented it, which enlarges that overlap.

## 12. Open questions

1. `git diff --name-only` with Git's default rename detection lists only a renamed file's new path. A pull request whose only producer-related change moves a file out of a listed path, for example from `src/` to `apps/desktop/`, therefore reports `changed=false` and skips the suite, although the product build<sup>G15</sup> loses that file. Passing `--no-renames` lists both paths. Resolved: the controller added `--no-renames` to the change detection after this review (verified in a scratch repository: the moved file now lists both paths). The spec and plan carry as-built notes for the module rename and the limit wording.
2. The spec<sup>G22</sup> and the plan<sup>G14</sup> still name `tests/SpawnTimeLimits.ts` and `SpawnTimeLimits`, and the spec's description of the two limits, which cites M10-D9, still says each is "more than twice" the slowest time measured. The code and its docstrings differ (§6.2). Should the spec and the plan under `docs/superpowers/` be updated, or kept as the record of what was planned?

## 13. Sources

[1] GitHub, "Workflow syntax for GitHub Actions," *GitHub Docs*, section `jobs.<job_id>.steps[*].shell`. https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax

[2] GitHub, "Secure use reference," *GitHub Docs*, section "Use secrets for sensitive information." https://docs.github.com/en/actions/reference/security/secure-use

[3] GitHub, "Events that trigger workflows," *GitHub Docs*, section `pull_request`. https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows

[4] GitHub, "Using conditions to control job execution," *GitHub Docs*. https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Check out `feat/fs-m10-suite-ci` and run `pnpm install` from the repository root. No database is needed, so no Supabase command runs. Configure the Remotion<sup>G18</sup> license keys as the **License keys** section of `apps/ava-video-producer/README.md` describes. From `apps/ava-video-producer`, this check exits 0 and prints nothing when the keys are present, and never prints a key value:

   ```sh
   node --import tsx scripts/requireLicense.ts
   ```

2. From `apps/ava-video-producer`, run the theme tests. Every test passes, including the two whose names end in "from the themes directory it is given":

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.themes.test.ts
   ```

3. In a second terminal in `apps/ava-video-producer`, watch the real themes folder:

   ```sh
   node -e 'require("node:fs").watch("themes", (type, name) => console.log(type, name))'
   ```

   In the first terminal, run the parity test<sup>G27</sup>, then stop the watcher with Ctrl-C:

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts
   ```

   - **Before this change:** the watcher printed two `rename test-stock-parity-<timestamp>.theme.json` lines.
   - **Now:** the test passes and the watcher prints nothing.

4. Remove the generated gallery palette<sup>G5</sup>, which deletes only that ignored file, then run the test command with a shard that holds one test file:

   ```sh
   git clean -fdX -- src/gallery/theme-colors.json
   ```

   ```sh
   pnpm test --test-shard=1/100000
   ```

   It exits 0. Then run one of the test files that read the palette on its own:

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/builtInVideoThemes/builtInVideoThemes.test.ts
   ```

   - **Before this change:** the sharded `pnpm test` left no palette file, because its one test file, the first in sorted order, does not build the showcase<sup>G20</sup>, so this test file failed with `ERR_MODULE_NOT_FOUND`.
   - **Now:** `src/gallery/theme-colors.json` exists after the sharded run, and this test file passes.

5. Run `pnpm test --help` and find this line among the details:

   ```text
   The gallery palette (src/gallery/theme-colors.json) is written before the first test file starts.
   ```

6. Run one full parallel suite with nothing else heavy on the machine. It takes about 13 minutes on a 14-core Mac. `git status --porcelain` prints nothing before or after:

   ```sh
   git status --porcelain
   ```

   ```sh
   pnpm test
   ```

   - **Before this change:** the run failed a handful of tests that pass when their file runs alone, 11 at the start revision<sup>G23</sup>.
   - **Now:** it exits 0, with `fail 0` in its summary.

7. From the repository root, lint the workflow. The only finding is the existing `if: false` on `pr-test-e2e`:

   ```sh
   actionlint .github/workflows/pr-develop.yaml
   ```

8. From the repository root, extract the change-detection script into a scratch folder and run it against this branch's range. It writes `changed=true`; with `BASE_SHA=8549169ec^ HEAD_SHA=8549169ec` it writes `changed=false`:

   ```sh
   scratch="$(mktemp -d)"
   ```

   ```sh
   node --input-type=module -e 'import fs from "node:fs"; import { createRequire } from "node:module"; const { parse } = createRequire(`${process.cwd()}/apps/ava-video-producer/package.json`)("yaml"); const job = parse(fs.readFileSync(".github/workflows/pr-develop.yaml", "utf8")).jobs["video-producer-changes"]; process.stdout.write(job.steps.find((step) => step.id === "match").run);' > "$scratch/match.sh"
   ```

   ```sh
   : > "$scratch/github-output"; RUNNER_TEMP="$scratch" GITHUB_OUTPUT="$scratch/github-output" BASE_SHA=6a45715c8 HEAD_SHA="$(git rev-parse HEAD)" bash -e "$scratch/match.sh"; cat "$scratch/github-output"
   ```

9. After this branch merges into `feat/video-producer-font-system` and that branch is pushed, open pull request 338, which merges it into `develop`. On its **Checks** tab, `video-producer-changes` passes and `test-video-producer` runs and passes. Its log lists `fontManifestDigests.integration.test.ts` and contains neither key value.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Acceptance run | One of the full `pnpm test` runs recorded as evidence that this change works (§7.1). Each started from deleted generated files while a logger recorded every file change, and runs 7, 8 and 9 are the three consecutive passing runs the spec<sup>G22</sup> requires. |
| **G2** Direct entry point | A producer script that can be started on its own with `node`, such as `scripts/showcase/server/server.ts`. Each must print its help for `--help` before the license check<sup>G9</sup> runs, and refuse to start without license keys; tests start them to check one or both. |
| **G3** Film | One video the showcase<sup>G20</sup> can play, named by an ID such as `title-study`, `stock-decision-fork` or `helper-ease-out`. Its kind, such as a stock graphic's<sup>G26</sup> film or a helper preview<sup>G6</sup>, decides how `ShowcaseFilms.load` builds it. |
| **G4** Font manifest digest test | The ordinary producer test `src/textMetrics/__tests__/fontManifestDigests.integration.test.ts`, which checks each committed font file, and the files of character measurements and license notices beside them, against the checksums the producer's font manifest records. It needs no browser and no Python, so `pnpm test` and CI run it. |
| **G5** Gallery palette | The Avandar product theme's colour scales, as JSON in the Git-ignored file `src/gallery/theme-colors.json`, which `refreshPalette` generates by running `scripts/readTheme.ts` against product source<sup>G16</sup>. The showcase's<sup>G20</sup> pages and some tests import it through `src/gallery/palette.ts`, so it must exist before they load. |
| **G6** Helper preview (helper-preview) | A short looping film<sup>G3</sup> on the showcase's<sup>G20</sup> Motion Atlas<sup>G12</sup> page that demonstrates one shared animation helper, such as an easing curve, by calling it. Its film ID is `helper-` plus the helper's ID, such as `helper-ease-out`, and it loads without building the stock contracts<sup>G24</sup>. |
| **G7** Integration branch | `feat/video-producer-font-system`, the branch of pull request 338, which targets `develop`. Each roadmap milestone<sup>G19</sup>, this one included, starts from it and merges back into it. |
| **G8** Key file (key-file) | A file of `REMOTION_PUBLIC_KEY='...'` and `REMOTION_PRIVATE_KEY='...'` lines that the license check<sup>G9</sup> reads. A developer's default is the producer's `.env.local`, copied from the repository root's `.env.video-producer.local`, and `REMOTION_KEYS_FILE` can name another one, as CI does. |
| **G9** License check | The step every producer command runs before any work, `scripts/requireLicense.ts`. It stops the command with `Remotion license keys are required` unless it finds both Remotion<sup>G18</sup> keys. |
| **G10** License refusal | A test case that starts a producer command without license keys and passes when the command stops at the license check<sup>G9</sup>. |
| **G11** Manual font gates (font gates) | Three font checks a developer runs by hand: `pnpm fonts:oracle`, which needs a pinned Chrome, and `pnpm fonts:verify` and `pnpm fonts:test`, which need a pinned Python environment. `pnpm test` does not discover them, and CI does not run them. |
| **G12** Motion Atlas | The showcase<sup>G20</sup> page that lists the stock graphics<sup>G26</sup> in its **Motions** section and the helper previews<sup>G6</sup> in its **Helpers** section, each playing live. |
| **G13** Occupied-port test | The test "an occupied showcase<sup>G20</sup> port exits with actionable guidance and no build errors", which starts the showcase server on a port another process already holds. The server builds the product components and every showcase page before it exits, so the test waits up to the 360-second limit. |
| **G14** Plan | This change's implementation plan, `docs/superpowers/plans/2026-12-08-font-system-m10-suite-ci.md`, written from the spec<sup>G22</sup>. It records decisions P1 to P9 for choices the spec left open. |
| **G15** Product build | The build that compiles the Avandar product's own React components, such as a dashboard, into `src/avandar/generated/`, so films<sup>G3</sup> can show real product screens. `pnpm test` runs it into that folder, and the showcase<sup>G20</sup> runs its own into `out/showcase/product/`. |
| **G16** Product source root (product source) | One of the four repository-root folders that hold the Avandar product's own code and assets: `src/`, `shared/`, `packages/` and `public/`. The product build<sup>G15</sup> compiles from this product source, so a change there can change a film<sup>G3</sup>. |
| **G17** Real tree (real-tree) | The producer's own folder in the checkout, `apps/ava-video-producer/`, as opposed to a temporary copy a test makes. A showcase<sup>G20</sup> build in the real tree writes the real `out/` folder and gallery palette<sup>G5</sup>, which every other test then sees. |
| **G18** Remotion | The third-party React library the producer renders videos with. Its license is a public key and a private key, and a render made with the private key is reported to Remotion as usage. |
| **G19** Roadmap milestone | One step of the font system roadmap, `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, numbered M1 to M12. This change is M10, M1 added the font manifest digest test<sup>G4</sup>, and M3 will change how films<sup>G3</sup> load their fonts. |
| **G20** Showcase | The video producer's local website, which `pnpm showcase` serves at `http://localhost:4173`. Its pages, such as Productions and Motion Atlas<sup>G12</sup>, play the producer's films<sup>G3</sup> live and export them, and building it compiles the product components and every page. |
| **G21** Showcase fixture | A temporary copy of the producer's folder that `createShowcaseFixture` makes for one test: the showcase<sup>G20</sup> pages and their sources, a stub in place of the product build<sup>G15</sup>, and a stub `scripts/readTheme.ts` that prints the copied gallery palette<sup>G5</sup>. Tests that build or watch the showcase in one keep their builds out of the real tree<sup>G17</sup>; the showcase server tests build in the real tree instead. |
| **G22** Spec | This change's design document, `docs/superpowers/specs/2026-12-08-font-system-m10-suite-ci-design.md`. It records decisions M10-Q1 to M10-Q4 and M10-D1 to M10-D9, and the acceptance procedure §7 follows. |
| **G23** Start revision | Commit `6a45715c8`: the point on the integration branch<sup>G7</sup> where this branch starts, and the base this walkthrough compares against. The start revision's run is one full `pnpm test` at that commit, which took 14 minutes 12 seconds and failed 11 tests. |
| **G24** Stock contract | For one stock graphic<sup>G26</sup>, the rules for the content a user can give it: its fields, their limits and their defaults. Before any film<sup>G3</sup> other than a helper preview<sup>G6</sup> loads, `buildStockContracts` bundles every stock graphic's contract into one module. |
| **G25** Stock fingerprint | One hash over every stock source<sup>G28</sup>. The stock contract<sup>G24</sup> build computes it before and after bundling, and refuses the result when the two differ. |
| **G26** Stock graphic | One of the producer's catalogue of reusable animated graphics, such as `decision-fork`, which the showcase's<sup>G20</sup> Motion Atlas<sup>G12</sup> page lists and previews and calls motions. The film<sup>G3</sup> that shows one has the ID `stock-` plus the graphic's ID, such as `stock-decision-fork`. |
| **G27** Stock preview parity test (parity test) | `scripts/showcase/__tests__/stockPreviewDeliveryParity.integration.test.ts`, which checks that, for the stock graphic<sup>G26</sup> `decision-fork` in a saved custom theme<sup>G30</sup>, the showcase's<sup>G20</sup> preview code and the server's delivery code compute the same hash of the theme with its overrides applied, and the same signature of the fonts the film<sup>G3</sup> uses. Before this change it saved that theme into the real `themes/` folder. |
| **G28** Stock source | A file that a stock graphic's<sup>G26</sup> rendering depends on, such as the stock code under `src/stock/`, the theme code, the fonts, or a theme file in `themes/`. Folders named `__tests__` and files with `.test.` in their name are not stock sources. |
| **G29** Text-fit report | The producer's check that every piece of text in a film<sup>G3</sup> fits the box it is drawn in. `renderFilm` refuses to bundle or render a film whose report shows text that does not fit. |
| **G30** Video theme (saved theme, saved themes, custom theme) | The look a film<sup>G3</sup> renders with: its colours, fonts, timing and camera choices. A saved theme is one `<id>.theme.json` file in the producer's `themes/` folder, and a custom theme is one a user made on top of a built-in theme such as `classic`. |

</small>
