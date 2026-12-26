import fs from "node:fs/promises";
import path from "node:path";
import { getProducerTestShard } from "../getProducerTestShard";

const SHOWCASE_SERVER =
  "scripts/showcase/__tests__/showcase-server-starts-and-serves-bounded-routes.integration.test.ts";
const TEXT_FIT_MATRIX =
  "src/stock/textFit/__tests__/ownBoxPresets.integration.test.tsx";

async function _enumerate(
  options: Readonly<{ root: string; directory: string; recursive: boolean }>,
): Promise<string[]> {
  const entries = await fs
    .readdir(path.join(options.root, options.directory), {
      withFileTypes: true,
    })
    .catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") {
        return [];
      }
      throw error;
    });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const filename = path.join(options.directory, entry.name);
      if (
        entry.isDirectory() &&
        options.recursive &&
        !entry.name.startsWith(".") &&
        !["node_modules", "out", "dist", "generated"].includes(entry.name)
      ) {
        return _enumerate({ ...options, directory: filename });
      }
      return entry.isFile() && /\.test\.(?:[cm]?js|tsx?)$/.test(entry.name)
        ? [filename]
        : [];
    }),
  );
  return files.flat();
}

/**
 * Enumerates only producer-owned unit test sources, without following links.
 */
export async function enumerateProducerTests(
  root: string,
  shard?: string,
): Promise<string[]> {
  const partition = getProducerTestShard(shard);
  const trees = await Promise.all([
    ...[
      "src",
      "scripts",
      "tests/helpers",
      "tests/e2e/pipeline",
      "avandar-adapter",
      "showcase",
    ].map((directory) => {
      return _enumerate({ root, directory, recursive: true });
    }),
    _enumerate({ root, directory: "tests", recursive: false }),
  ]);
  const files = trees.flat().sort();
  if (shard === undefined) {
    return files;
  }
  if (!files.includes(SHOWCASE_SERVER) || !files.includes(TEXT_FIT_MATRIX)) {
    throw new Error(
      "Producer CI requires the showcase server and text-fit matrix tests.",
    );
  }
  if (partition.isShowcase) {
    return [SHOWCASE_SERVER];
  }
  const ordinary = files.filter((file) => {
    return file !== SHOWCASE_SERVER && file !== TEXT_FIT_MATRIX;
  });
  const assigned = ordinary.filter((_, index) => {
    return partition.includes(index);
  });
  return [...assigned, TEXT_FIT_MATRIX];
}
