import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

// A CI shard has about 30 stock test files. Feed three workers
// without reloading thousands of renderer modules for each individual file.
const BATCH_SIZE = 10;

function _isStockTest(file: string): boolean {
  return (
    file.startsWith("src/stock/presets/") ||
    file.startsWith("src/stock/__tests__/")
  );
}

/**
 * Runs Node synchronously with small groups of pure stock tests. Each entry
 * imports the original modules, preserving their test names and source paths.
 * Scripts, stateful checks and the text-fit matrix keep separate workers.
 */
export function withStockTestBatches<Result>(
  root: string,
  files: readonly string[],
  run: (entries: readonly string[]) => Result,
): Result {
  const stock = files.filter(_isStockTest);
  if (stock.length < 2) {
    return run(files);
  }
  const entries = files.filter((file) => {
    return !_isStockTest(file);
  });
  const directory = mkdtempSync(path.join(os.tmpdir(), "producer-stock-"));
  try {
    const length = Math.ceil(stock.length / BATCH_SIZE);
    const batches = Array.from({ length }, (_, batchIndex) => {
      const index = batchIndex * BATCH_SIZE;
      const entry = path.join(directory, `stock-${batchIndex}.mjs`);
      const imports = stock.slice(index, index + BATCH_SIZE).map((file) => {
        const url = pathToFileURL(path.resolve(root, file));
        return `import ${JSON.stringify(url.href)};`;
      });
      writeFileSync(entry, imports.join("\n"));
      return entry;
    });
    return run([...entries, ...batches]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
