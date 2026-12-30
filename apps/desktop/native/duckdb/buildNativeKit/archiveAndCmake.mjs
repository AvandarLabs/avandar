/**
 * Offline tarball extraction, patch application, CMake configure/build/install,
 * and dylib cleanup helpers used by native dependency builds.
 */
import fs from "node:fs";
import path from "node:path";
import { runCommand } from "../toolchainHelpers.mjs";

/**
 * Extracts a gzipped tarball into `destinationDir` and returns the single
 * nested root directory when the archive wraps its files in one folder.
 *
 * Called by `extractAllSources` during native kit compilation.
 */
export async function extractTarball(archivePath, destinationDir) {
  fs.mkdirSync(destinationDir, { recursive: true });
  await runCommand("tar", ["-xzf", archivePath, "-C", destinationDir], {
    logPrefix: `tar ${path.basename(archivePath)}`,
  });
  const entries = fs
    .readdirSync(destinationDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory());
  if (entries.length === 1) {
    return path.join(destinationDir, entries[0].name);
  }
  return destinationDir;
}

/**
 * Applies a unified diff patch file (`patch -p1 -N`) inside `sourceDir`.
 *
 * Called by `dependencyBuilds` before configuring SQLite, PROJ, GDAL, and
 * `duckdb-spatial`.
 */
export async function applyPatchFile(sourceDir, patchPath) {
  await runCommand("patch", ["-p1", "-N", "-i", patchPath], {
    cwd: sourceDir,
    logPrefix: `patch ${path.basename(patchPath)}`,
  });
}

/**
 * Runs CMake configure, parallel build, and optional install for one native
 * component using the isolated build environment.
 *
 * Called by each per-dependency builder in `dependencyBuilds`.
 */
export async function cmakeConfigureBuildInstall(options) {
  const {
    name,
    sourceDir,
    buildDir,
    cmakeArgs,
    configureArgs,
    env,
    jobs,
    targets,
  } = options;
  process.stderr.write(`[duckdb-kit] Building ${name}...\n`);
  const fullConfigureArgs = configureArgs ?? [
    "-S",
    sourceDir,
    "-B",
    buildDir,
    ...cmakeArgs,
  ];
  await runCommand("cmake", fullConfigureArgs, {
    env,
    logPrefix: `cmake configure ${name}`,
  });

  const buildCommandArgs = [
    "--build",
    buildDir,
    "--parallel",
    String(jobs),
    ...(targets && targets.length > 0 ? ["--target", ...targets] : []),
  ];
  await runCommand("cmake", buildCommandArgs, {
    env,
    logPrefix: `cmake build ${name}`,
  });

  if (!targets || targets.length === 0) {
    await runCommand("cmake", ["--install", buildDir], {
      env,
      logPrefix: `cmake install ${name}`,
    });
  }
}

/**
 * Removes any `.dylib` files installed into `libDir` so downstream CMake
 * targets always resolve the static `.a` archives.
 *
 * Called after installing zlib into `depsPrefix`.
 */
export function removeDylibsInDir(libDir) {
  if (!fs.existsSync(libDir)) {
    return;
  }
  fs.readdirSync(libDir)
    .filter((fileName) => fileName.includes(".dylib"))
    .forEach((fileName) => {
      fs.rmSync(path.join(libDir, fileName), { force: true });
    });
}
