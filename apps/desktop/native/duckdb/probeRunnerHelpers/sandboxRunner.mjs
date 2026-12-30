/**
 * Offline macOS Seatbelt sandbox execution and isolated environment builders
 * for the standalone native DuckDB verification probe.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runProcess } from "../toolchainHelpers.mjs";

const MODULE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

/** Default SQL workload file shared by the probe and reference generator. */
export const DEFAULT_PROBE_SQL_PATH = path.join(MODULE_DIR, "probe.sql");

/** Default macOS Seatbelt profile that blocks network and host cache paths. */
export const DEFAULT_SANDBOX_PROFILE_PATH = path.join(MODULE_DIR, "offline.sb");

/**
 * Host environment variables omitted from the sandboxed probe environment so
 * host extension caches, PROJ paths, proxies, and dyld overrides cannot leak
 * into offline probe execution.
 */
export const UNSET_ENV_KEYS = [
  "DUCKDB_EXTENSION_DIRECTORY",
  "DUCKDB_HOME",
  "XDG_CACHE_HOME",
  "XDG_DATA_HOME",
  "XDG_CONFIG_HOME",
  "PROJ_LIB",
  "PROJ_DEBUG",
  "GDAL_DATA",
  "DYLD_LIBRARY_PATH",
  "DYLD_FALLBACK_LIBRARY_PATH",
  "DYLD_INSERT_LIBRARIES",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "http_proxy",
  "https_proxy",
  "all_proxy",
];

/**
 * Constructs an isolated offline probe environment pointing `PROJ_DATA` at an
 * empty directory with `PROJ_NETWORK=OFF` and isolated `HOME` and `TMPDIR`.
 * Returns `{ env, unsetConfirmed }` and is called by `runSandboxedProbe` so
 * host extension caches and PROJ paths cannot leak into offline probe runs.
 */
export function buildOfflineProbeEnv(options) {
  const { homeDir, tmpDir, emptyProjDir } = options;
  const env = {
    HOME: homeDir,
    TMPDIR: tmpDir,
    PROJ_DATA: emptyProjDir,
    PROJ_NETWORK: "OFF",
    PATH: "/usr/bin:/bin",
  };
  const unsetConfirmed = UNSET_ENV_KEYS.every((key) => !(key in env));
  return { env, unsetConfirmed };
}

/**
 * Executes a signed probe binary inside macOS `sandbox-exec` using
 * `offline.sb`, an isolated empty `HOME` and `TMPDIR`, an empty `PROJ_DATA`
 * directory (to prove embedded PROJ transforms), and a dummy extension path
 * for pre-lockdown path-`LOAD` refusal checks.
 */
export async function runSandboxedProbe(options) {
  const {
    binaryPath,
    executionMode = "native",
    sandboxProfilePath = DEFAULT_SANDBOX_PROFILE_PATH,
    sqlPath = DEFAULT_PROBE_SQL_PATH,
    workDir,
    extraArgs = [],
  } = options;

  const homeDir = path.join(workDir, "empty-home");
  const tmpDir = path.join(workDir, "tmp");
  const emptyProjDir = path.join(workDir, "empty-proj");
  const parquetPath = path.join(workDir, "fixture.parquet");
  const dummyExtPath = path.join(workDir, "dummy.duckdb_extension");

  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(tmpDir, { recursive: true });
  fs.mkdirSync(emptyProjDir, { recursive: true });
  fs.writeFileSync(dummyExtPath, "dummy-extension\n", "utf8");

  const envInfo = buildOfflineProbeEnv({
    homeDir,
    tmpDir,
    emptyProjDir,
  });

  const sandboxArgs = [
    "-f",
    sandboxProfilePath,
    ...(executionMode === "rosetta-x86_64" ? ["arch", "-x86_64"] : []),
    binaryPath,
    "--sql",
    sqlPath,
    "--parquet",
    parquetPath,
    "--dummy-ext",
    dummyExtPath,
    ...extraArgs,
  ];

  const runResult = await runProcess("sandbox-exec", sandboxArgs, {
    cwd: workDir,
    env: envInfo.env,
  });

  return {
    runResult,
    envInfo,
  };
}
