import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getProducerTestShard } from "../getProducerTestShard";
import { enumerateProducerTests } from "./enumerateProducerTests";

test("discovery includes colocated producer tests and excludes unrelated or generated trees", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "producer-tests-"));
  const included = [
    "src/stock/Preset/Preset.test.ts",
    "avandar-adapter/OntologyScreen/ontologyStage.test.ts",
    "src/control/control.test.tsx",
    "scripts/showcase/api/api.test.ts",
    "scripts/testing/runner.test.mjs",
    "tests/stock.test.ts",
    "tests/helpers/check/check.test.ts",
    "tests/e2e/pipeline/copy.test.ts",
    "showcase/player.test.mjs",
    "showcase/watchFilms/watchFilms.test.ts",
  ];
  const excluded = [
    "out/result.test.ts",
    "node_modules/lib/lib.test.ts",
    "src/node_modules/lib/lib.test.ts",
    "src/.ignored/hidden.test.ts",
    "tests/e2e/gallery.test.ts",
    "tests/e2e/pipeline/gallery.spec.ts",
    "other/product.test.ts",
    "showcase/generated/player.test.mjs",
  ];
  try {
    await Promise.all(
      [...included, ...excluded].map(async (filename) => {
        await fs.mkdir(path.dirname(path.join(root, filename)), {
          recursive: true,
        });
        await fs.writeFile(path.join(root, filename), "");
      }),
    );
    assert.deepEqual(await enumerateProducerTests(root), [...included].sort());
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("ordinary checkout discovery excludes the explicit reference browser oracle", async () => {
  await Promise.all([
    fs.access("tests/font-oracle/fontOracleRepertoire.integration.test.ts"),
    fs.access("tests/font-oracle/fontOraclePlacement.integration.test.ts"),
    fs.access("tests/font-oracle/fontOracleVerticals.integration.test.ts"),
  ]);
  const files = await enumerateProducerTests(process.cwd());
  assert.equal(
    files.some((filename) => {
      return filename.startsWith("tests/font-oracle/");
    }),
    false,
    "The environment-specific Chrome oracle belongs only to pnpm fonts:oracle.",
  );
});

test("CI isolates the showcase server and distributes every other file exactly once except the shared preset matrix", async () => {
  const root = process.cwd();
  const files = await enumerateProducerTests(root);
  const server =
    "scripts/showcase/__tests__/showcase-server-starts-and-serves-bounded-routes.integration.test.ts";
  const presetMatrix =
    "src/stock/textFit/__tests__/ownBoxPresets.integration.test.tsx";
  const [showcase, ...shards] = await Promise.all(
    ["1/4", "2/4", "3/4", "4/4"].map((shard) => {
      return enumerateProducerTests(root, shard);
    }),
  );
  assert.deepEqual(showcase, [server]);
  const assigned = shards.flatMap((shard) => {
    assert.equal(
      shard.filter((file) => {
        return file === presetMatrix;
      }).length,
      1,
    );
    return shard.filter((file) => {
      return file !== presetMatrix;
    });
  });
  assert.deepEqual([server, presetMatrix, ...assigned].sort(), files);
});

test("invalid CI shards fail before Node can fall back to implicit discovery", async () => {
  for (const shard of ["", "0/3", "3/2", "1/1", "x/4", "2/4x"]) {
    await assert.rejects(
      enumerateProducerTests(process.cwd(), shard),
      /Invalid producer test shard/,
    );
  }
});

test("round-robin shards cover an uneven number of presets without repeats", () => {
  const presets = ["a", "b", "c", "d", "e"];
  const select = (shard?: string) => {
    const partition = getProducerTestShard(shard);
    return presets.filter((_, index) => {
      return partition.includes(index);
    });
  };
  assert.deepEqual(select(), presets);
  assert.deepEqual(select("1/4"), []);
  assert.deepEqual(select("2/4"), ["a", "d"]);
  assert.deepEqual(select("3/4"), ["b", "e"]);
  assert.deepEqual(select("4/4"), ["c"]);
});
