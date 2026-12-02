import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Resolves the monorepo root (directory containing `pnpm-workspace.yaml`) so
 * `etl-input/` and `etl-output/` match the repo `.gitignore` paths. Falls back
 * to `apps/pipeline-server/` if no workspace file is found.
 */
function _findEtlPathsRootFromPipelineServerSrc(
  dir: string,
  fallbackRootDir: string = join(dir, ".."),
): string {
  if (existsSync(join(dir, "pnpm-workspace.yaml"))) {
    return dir;
  }
  const parentDir = dirname(dir);
  if (parentDir === dir) {
    return fallbackRootDir;
  }
  return _findEtlPathsRootFromPipelineServerSrc(parentDir, fallbackRootDir);
}

const _srcDir = dirname(fileURLToPath(import.meta.url));

if (!process.env.ETL_PATHS_ROOT?.trim()) {
  process.env.ETL_PATHS_ROOT = _findEtlPathsRootFromPipelineServerSrc(_srcDir);
}
