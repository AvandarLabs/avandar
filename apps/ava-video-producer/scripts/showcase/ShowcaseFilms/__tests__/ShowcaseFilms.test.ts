import assert from "node:assert/strict";
import fs from "node:fs/promises";
import Module, { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { DECISION_FORK_DENSE_INPUT } from "../../../../src/stock/presets/DecisionFork/DecisionFork.fixtures";
import { appRoot, ShowcaseFilms } from "../ShowcaseFilms";

test("unknown IDs and unsafe render options cannot become render inputs", async () => {
  await assert.rejects(ShowcaseFilms.load({ id: "../.env.local" }));
  await assert.rejects(
    ShowcaseFilms.load({
      id: "stock-plexus-field",
      rawOptions: {
        accent: "url(https://example.com)",
      },
    }),
  );
  await assert.rejects(
    ShowcaseFilms.load({
      id: "avandar-home",
      rawOptions: { background: "#ffffff" },
    }),
  );
});

test("stock downloads carry the selected palette into the composition", async () => {
  const film = await ShowcaseFilms.load({
    id: "stock-plexus-field",
    rawOptions: {
      accent: "#ff0000",
      background: "#ffffff",
    },
  });
  assert.equal(film.kind, "stock");
  assert.equal(film.accent, "#ff0000");
  assert.equal(film.background, "#ffffff");
  assert.equal(film.frames, 180);
});

test("homepage captions can be hidden while plan captions, frame count and source stay unchanged", async () => {
  const film = await ShowcaseFilms.load({
    id: "avandar-home",
    rawOptions: { captions: false },
  });
  assert.equal(film.plan?.captions, true);
  assert.equal(film.showCaptions, false);
  assert.equal(film.frames, 590);
  assert.equal(film.source, "apps/ava-video-producer/storyboards/home.json");
});

test("the previous field grouping ID loads the canonical focus study", async () => {
  const previous = await ShowcaseFilms.load({ id: "field-grouping" });
  const canonical = await ShowcaseFilms.load({ id: "focus-handoff" });
  assert.equal(previous.id, canonical.id);
  assert.equal(previous.source, canonical.source);
  assert.deepEqual(previous.plan, canonical.plan);
  assert.deepEqual(previous.theme, canonical.theme);
});

/**
 * Copies the app sources the film catalog imports, so tests can edit the
 * copy without touching this worktree.
 */
async function _copyCatalogSources(root: string): Promise<void> {
  await Promise.all(
    ["scripts", "src", "themes"].map((directory) => {
      return fs.cp(path.join(appRoot, directory), path.join(root, directory), {
        recursive: true,
        // Skips generated product bundles, which the catalog never imports.
        filter: (source) => {
          return !source.includes(`${path.sep}generated${path.sep}`);
        },
      });
    }),
  );
}

type CatalogCopyAction = (
  root: string,
  load: typeof ShowcaseFilms.load,
  retain: typeof ShowcaseFilms.retainContracts,
  fingerprint: typeof ShowcaseFilms.getFingerprintFromFilm,
) => Promise<void>;

async function _withLoadedCatalog({
  root,
  tsconfig,
  action,
}: Readonly<{
  root: string;
  tsconfig: string;
  action: CatalogCopyAction;
}>): Promise<void> {
  const { register } = await import("tsx/esm/api");
  const loader = register({ namespace: root, tsconfig });
  try {
    const catalog: typeof import("../ShowcaseFilms") = await loader.import(
      pathToFileURL(
        path.join(root, "scripts/showcase/ShowcaseFilms/ShowcaseFilms.ts"),
      ).href,
      import.meta.url,
    );
    const { load, retainContracts, getFingerprintFromFilm } =
      catalog.ShowcaseFilms;
    await action(root, load, retainContracts, getFingerprintFromFilm);
  } finally {
    await loader.unregister();
  }
}

async function _withCatalogCopy(action: CatalogCopyAction): Promise<void> {
  const tempDir = await fs.realpath(os.tmpdir());
  const root = await fs.mkdtemp(path.join(tempDir, "showcase-catalog-"));
  try {
    await _copyCatalogSources(root);
    await fs.writeFile(
      path.join(root, "package.json"),
      JSON.stringify({ type: "module" }),
    );
    const tsconfig = path.join(root, "tsconfig.json");
    const config = {
      extends: path.join(appRoot, "tsconfig.json"),
      include: ["src", "scripts"],
    };
    await fs.writeFile(tsconfig, JSON.stringify(config));
    await fs.symlink(
      path.join(appRoot, "node_modules"),
      path.join(root, "node_modules"),
    );
    await fs.writeFile(
      path.join(root, "src/composition-timing.ts"),
      "export const TITLE_LEN=12; export const TITLE_STUDY_LEN=90; export const MOTION_LAB_LEN=42;",
    );
    await _withLoadedCatalog({ root, tsconfig, action });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

test("a failed catalog copy action cleans up the directory and loader handlers", async () => {
  const require = createRequire(import.meta.url);
  const nodeModule = Module as typeof Module & { _resolveFilename: unknown };
  const resolveFilename = nodeModule._resolveFilename;
  const loadJavaScript = require.extensions[".js"];
  const actionError = new Error("Catalog action failed");
  let copyRoot: string | undefined;

  await assert.rejects(
    _withCatalogCopy(async (root) => {
      copyRoot = root;
      throw actionError;
    }),
    actionError,
  );

  assert.ok(copyRoot);
  await assert.rejects(fs.stat(copyRoot), { code: "ENOENT" });
  assert.ok(
    nodeModule._resolveFilename === resolveFilename,
    "CommonJS resolver leaked",
  );
  assert.ok(
    require.extensions[".js"] === loadJavaScript,
    "CommonJS extension loader leaked",
  );
});

test("stock exports use edited source duration without restarting the catalog", async () => {
  await _withCatalogCopy(async (root, load) => {
    assert.equal((await load({ id: "stock-plexus-field" })).frames, 180);
    const input = structuredClone(DECISION_FORK_DENSE_INPUT);
    input.branches[1].outcome = "Persisted author result";
    const originalFilm = await load({
      id: "stock-decision-fork",
      rawOptions: {
        input,
        schemaVersion: 1,
        accent: "#aabbcc",
        background: "#112233",
      },
    });
    const filename = path.join(root, "src/stock/stockEntry.ts");
    const source = await fs.readFile(filename, "utf8");
    await fs.writeFile(
      filename,
      source.replace("loopFrames: contract.loopFrames", "loopFrames: 240"),
    );
    assert.equal((await load({ id: "stock-plexus-field" })).frames, 240);
    const refreshedFilm = await load({
      id: "stock-decision-fork",
      rawOptions: {
        input,
        schemaVersion: 1,
        accent: "#aabbcc",
        background: "#112233",
      },
    });
    assert.equal(refreshedFilm.frames, 240);
    assert.deepEqual(refreshedFilm.input, originalFilm.input);
    assert.equal(refreshedFilm.accent, "#aabbcc");
    assert.equal(refreshedFilm.background, "#112233");
    assert.equal(refreshedFilm.schemaVersion, 1);
  });
});

test("fixed film durations follow edited shared timing without restarting", async () => {
  await _withCatalogCopy(async (root, load) => {
    assert.equal((await load({ id: "title-study" })).frames, 90);
    assert.equal((await load({ id: "motion-lab" })).frames, 54);
    await fs.writeFile(
      path.join(root, "src/composition-timing.ts"),
      "export const TITLE_LEN=24; export const TITLE_STUDY_LEN=120; export const MOTION_LAB_LEN=66;",
    );
    assert.equal((await load({ id: "title-study" })).frames, 120);
    assert.equal((await load({ id: "motion-lab" })).frames, 90);
  });
});

test("configured stock exports retain the exact input, version and palette", async () => {
  const input = structuredClone(DECISION_FORK_DENSE_INPUT);
  input.branches[1].outcome = "Author approved result";
  const film = await ShowcaseFilms.load({
    id: "stock-decision-fork",
    rawOptions: {
      schemaVersion: 1,
      input,
      accent: "#aabbcc",
      background: "#112233",
    },
  });
  assert.equal(film.preset, "decision-fork");
  if (film.kind !== "stock" || film.preset !== "decision-fork") {
    throw new Error("Expected decision fork");
  }
  assert.equal(film.schemaVersion, 1);
  assert.deepEqual(film.input, input);
  assert.equal(film.accent, "#aabbcc");
  assert.equal(film.background, "#112233");
});

test("non-stock films reject input and schema version options", async () => {
  await assert.rejects(
    ShowcaseFilms.load({
      id: "title-study",
      rawOptions: { input: {} },
    }),
  );
  await assert.rejects(
    ShowcaseFilms.load({
      id: "motion-lab",
      rawOptions: { schemaVersion: 1 },
    }),
  );
});

test("an export snapshot stays fixed after the editor draft changes", async () => {
  const input = structuredClone(DECISION_FORK_DENSE_INPUT);
  const film = await ShowcaseFilms.load({
    id: "stock-decision-fork",
    rawOptions: { input },
  });
  input.branches[1].outcome = "Edited after export";
  if (film.kind !== "stock" || film.preset !== "decision-fork") {
    throw new Error("Expected decision fork");
  }
  assert.equal(film.input?.branches[1].outcome, "Return to the notebook");
  assert.ok(Object.isFrozen(film.input));
  assert.ok(Object.isFrozen(film.input?.branches));
  assert.ok(Object.isFrozen(film.input?.branches[1]));
});

test("a supplied incomplete stock input fails instead of borrowing sample fields", async () => {
  await assert.rejects(
    ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: {
        input: { prompt: "Only a prompt" },
      },
    }),
    /branches/,
  );
  await assert.rejects(
    ShowcaseFilms.load({
      id: "stock-decision-fork",
      rawOptions: {
        input: DECISION_FORK_DENSE_INPUT,
        schemaVersion: 2,
      },
    }),
  );
});

test("nested default and schema edits refresh together while frozen films retain their original content", async () => {
  await _withCatalogCopy(async (root, load, retain, fingerprint) => {
    const original = await load({ id: "stock-decision-fork" });
    const release = retain(original);
    const dense = await load({
      id: "stock-decision-fork",
      rawOptions: {
        input: DECISION_FORK_DENSE_INPUT,
      },
    });
    await _editCatalogFixtureAndSchema(root);
    await assert.rejects(fingerprint(original), /changed during/);
    const current = await load({ id: "stock-decision-fork" });
    await fingerprint(current);
    assert.equal(
      (await fs.readdir(path.join(root, "out/showcase/contracts"))).length,
      2,
    );
    await release();
    assert.equal(
      (await fs.readdir(path.join(root, "out/showcase/contracts"))).length,
      1,
    );
    await _assertRetainedFilmSnapshots({ current, original, dense, load });
  });
});

/** Frozen catalog films and the loader used to verify refresh behavior. */
async function _assertRetainedFilmSnapshots({
  current,
  original,
  dense,
  load,
}: Readonly<{
  current: Awaited<ReturnType<typeof ShowcaseFilms.load>>;
  original: Awaited<ReturnType<typeof ShowcaseFilms.load>>;
  dense: Awaited<ReturnType<typeof ShowcaseFilms.load>>;
  load: typeof ShowcaseFilms.load;
}>): Promise<void> {
  assert.equal(
    (current.input as { prompt: string }).prompt,
    "An edited complete fictional default",
  );
  await assert.rejects(
    load({
      id: "stock-decision-fork",
      rawOptions: { input: DECISION_FORK_DENSE_INPUT },
    }),
    /branches/,
  );
  assert.equal(
    (original.input as { prompt: string }).prompt,
    "Where does the fictional sketch belong?",
  );
  assert.equal(
    (
      dense.input as {
        branches: unknown[];
      }
    ).branches.length,
    4,
  );
  await assert.rejects(
    load({
      id: "stock-decision-fork",
      rawOptions: { arbitrary: true },
    }),
  );
}

async function _editCatalogFixtureAndSchema(root: string): Promise<void> {
  const fixtures = path.join(
    root,
    "src/stock/presets/DecisionFork/DecisionFork.fixtures.ts",
  );
  await fs.writeFile(
    fixtures,
    (await fs.readFile(fixtures, "utf8")).replace(
      "Where does the fictional sketch belong?",
      "An edited complete fictional default",
    ),
  );
  const schema = path.join(
    root,
    "src/stock/presets/DecisionFork/DecisionFork.schema.ts",
  );
  await fs.writeFile(
    schema,
    (await fs.readFile(schema, "utf8")).replace(
      "z.array(decisionForkBranchSchema).min(2).max(4)",
      "z.array(decisionForkBranchSchema).min(2).max(3)",
    ),
  );
}
