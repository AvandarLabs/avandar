import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Runs a synchronous test body with a new empty directory and deletes the
 * directory afterwards. Use it for any test that reads or writes real files.
 */
export function withTempDir(run) {
  const dir = mkdtempSync(join(tmpdir(), "vc-test-"));
  try {
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
