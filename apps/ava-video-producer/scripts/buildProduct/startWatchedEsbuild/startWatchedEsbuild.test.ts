import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { createRealTempDirectory } from "../../../tests/createRealTempDirectory";
import { startWatchedEsbuild } from "./startWatchedEsbuild";
import type { BuildOptions } from "esbuild";

/** Longer than esbuild takes to begin and finish another tiny build. */
const QUIET_PERIOD_MS = 1_500;

/** Watched build options for one entry, counting every finished build. */
async function _createBuildFixture(
  options: Readonly<{ root: string; source: string }>,
): Promise<{
  entry: string;
  buildOptions: BuildOptions;
  getBuildCount: () => number;
}> {
  const { root, source } = options;
  const entry = path.join(root, "entry.js");
  await fs.writeFile(entry, source);
  let buildCount = 0;
  return {
    entry,
    getBuildCount: () => {
      return buildCount;
    },
    buildOptions: {
      absWorkingDir: root,
      entryPoints: [entry],
      outfile: path.join(root, "out.js"),
      logLevel: "silent",
      plugins: [
        {
          name: "count-builds",
          setup: (builder) => {
            builder.onEnd(() => {
              buildCount += 1;
            });
          },
        },
      ],
    },
  };
}

test("an unchanged source is built once when watching starts", async () => {
  const root = await createRealTempDirectory("watched-esbuild-once-");
  const { buildOptions, getBuildCount } = await _createBuildFixture({
    root,
    source: "export const value = 1;",
  });
  const context = await startWatchedEsbuild(buildOptions);
  try {
    assert.match(await fs.readFile(path.join(root, "out.js"), "utf8"), /= 1/);
    await wait(QUIET_PERIOD_MS);
    assert.equal(getBuildCount(), 1);
  } finally {
    await context.dispose();
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("an edited source is rebuilt after watching starts", async () => {
  const root = await createRealTempDirectory("watched-esbuild-edit-");
  const { buildOptions, entry, getBuildCount } = await _createBuildFixture({
    root,
    source: "export const value = 1;",
  });
  const context = await startWatchedEsbuild(buildOptions);
  try {
    await fs.writeFile(entry, "export const value = 22;");
    const deadline = Date.now() + 15_000;
    while (getBuildCount() < 2 && Date.now() < deadline) {
      await wait(50);
    }
    assert.match(await fs.readFile(path.join(root, "out.js"), "utf8"), /= 22/);
  } finally {
    await context.dispose();
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("a source that does not compile rejects the start of watching", async () => {
  const root = await createRealTempDirectory("watched-esbuild-failure-");
  const { buildOptions } = await _createBuildFixture({
    root,
    source: "export const =",
  });
  try {
    await assert.rejects(
      startWatchedEsbuild(buildOptions),
      /entry\.js:1:13: ERROR: Expected identifier/,
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
