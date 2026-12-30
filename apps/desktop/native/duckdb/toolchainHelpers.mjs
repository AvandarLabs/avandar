/**
 * Shared low-level toolchain, hashing, subprocess, and Mach-O binary inspection
 * helpers for native DuckDB build, verification, and GEOS relink workflows.
 */
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { performance } from "node:perf_hooks";

/**
 * Target-specific architecture and DuckDB platform mappings for supported
 * macOS build triples. Read through `getTargetConfigFromTarget` when passing
 * architecture flags to CMake, `clang++`, or `lipo`.
 */
export const TARGET_CONFIG = {
  "aarch64-apple-darwin": {
    osxArch: "arm64",
    duckdbPlatform: "osx_arm64",
    lipoArch: "arm64",
  },
  "x86_64-apple-darwin": {
    osxArch: "x86_64",
    duckdbPlatform: "osx_amd64",
    lipoArch: "x86_64",
  },
};

/**
 * Supported macOS target triples for native DuckDB kit builds. Use it to
 * validate `--target` arguments or format CLI help and error messages.
 */
export const SUPPORTED_TARGETS = Object.keys(TARGET_CONFIG);

const LOAD_STATIC_EXTENSION_PATTERN =
  /^_?_ZN6duckdb6DuckDB19LoadStaticExtensionINS_(\d+)([A-Za-z0-9_]+)EEEvv$/;

const EXTENSION_LOAD_PATTERN =
  /^_?_ZN6duckdb(\d+)([A-Za-z0-9_]+)4LoadERNS_15ExtensionLoaderE$/;

/**
 * Matches an exact GEOS CAPI version string embedded inside `libgeos_c.a`,
 * such as `3.14.2dev-CAPI-1.20.5`. Used during kit validation and relinking.
 */
export const GEOS_CAPI_VERSION_EXACT =
  /^\d+\.\d+\.\d+[A-Za-z0-9._+-]*-CAPI-\d+\.\d+\.\d+$/;

/**
 * Returns the macOS architecture and DuckDB platform config for a supported
 * target triple, throwing on unknown targets. Use it before configuring CMake
 * or inspecting Mach-O slices for a requested target.
 */
export function getTargetConfigFromTarget(target) {
  const config = TARGET_CONFIG[target];
  if (!config) {
    throw new Error(
      `Unsupported target '${target}'. Supported targets: ${SUPPORTED_TARGETS.join(", ")}`,
    );
  }
  return config;
}

/**
 * Rounds a millisecond duration to three decimal places for timing reports.
 * Use it whenever recording build, verification, or probe elapsed times.
 */
export function roundMs(durationMs) {
  return Math.round(durationMs * 1000) / 1000;
}

/**
 * Returns whether two arrays contain strictly equal elements in the same
 * order. Use it when comparing ordered link flags, extensions, or inventories.
 */
export function arraysEqual(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((item, idx) => item === right[idx])
  );
}

/**
 * Computes the lowercase hex SHA-256 digest of a buffer. Use it when hashing
 * canonical JSON inputs, archive inventories, or in-memory file contents.
 */
export function sha256Buffer(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

/**
 * Computes the lowercase hex SHA-256 digest of a file on disk. Use it to
 * verify pinned source tarballs, recipe files, or compiled static archives.
 */
export function sha256File(filePath) {
  return sha256Buffer(fs.readFileSync(filePath));
}

/**
 * Computes the lowercase hex SHA-512 digest of a file on disk. Use it to
 * verify pinned source archives alongside SHA-256 checks.
 */
export function sha512File(filePath) {
  return crypto
    .createHash("sha512")
    .update(fs.readFileSync(filePath))
    .digest("hex");
}

/**
 * Spawns a child process and captures its exit code, signal, stdout, stderr,
 * and elapsed milliseconds without rejecting on non-zero exit. Use it when the
 * caller needs to inspect failure exit codes, such as codesign or probe runs.
 */
export function runProcess(command, args, options = {}) {
  const { cwd, env } = options;
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const child = spawn(command, args, {
      cwd,
      env: env ?? process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const stdoutChunks = [];
    const stderrChunks = [];

    child.stdout.on("data", (chunk) => {
      stdoutChunks.push(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderrChunks.push(chunk);
    });
    child.on("error", (error) => {
      reject(error);
    });
    child.on("close", (exitCode, signal) => {
      resolve({
        exitCode,
        signal,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
        durationMs: roundMs(performance.now() - start),
      });
    });
  });
}

/**
 * Runs a child process and rejects with tail stdout and stderr if it exits
 * non-zero. Use it for build and packaging commands such as `cmake`, `tar`,
 * `patch`, or `clang++` that must succeed to proceed.
 */
export async function runCommand(command, args, options = {}) {
  const { logPrefix = command } = options;
  const result = await runProcess(command, args, options);
  if (result.exitCode === 0) {
    return {
      stdout: result.stdout,
      stderr: result.stderr,
    };
  }
  const exitLabel =
    result.exitCode !== null ? String(result.exitCode) : String(result.signal);
  const stdoutTail = result.stdout.slice(-4000);
  const stderrTail = result.stderr.slice(-4000);
  throw new Error(
    `${logPrefix} failed with exit code ${exitLabel}\nSTDOUT (tail):\n${stdoutTail}\nSTDERR (tail):\n${stderrTail}`,
  );
}

/**
 * Queries the active Apple Command Line Tools toolchain (`clang`, `clang++`,
 * compiler banner, macOS SDK version, and SDK path) via `xcrun`. Use it to
 * populate kit SDK metadata and configure cross-arch builds.
 */
export function detectToolchain(deploymentTarget = "15.0") {
  const ccPath = execFileSync("xcrun", ["--find", "clang"], {
    encoding: "utf8",
  }).trim();
  const cxxPath = execFileSync("xcrun", ["--find", "clang++"], {
    encoding: "utf8",
  }).trim();
  const compilerOutput = execFileSync(cxxPath, ["--version"], {
    encoding: "utf8",
  });
  const compilerVersion = compilerOutput.split("\n")[0].trim();
  const macosSdkVersion = execFileSync("xcrun", ["--show-sdk-version"], {
    encoding: "utf8",
  }).trim();
  const macosSdkPath = execFileSync("xcrun", ["--show-sdk-path"], {
    encoding: "utf8",
  }).trim();

  return {
    compilerVersion,
    macosSdkVersion,
    macosSdkPath,
    ccPath,
    cxxPath,
    deploymentTarget,
  };
}

/**
 * Lists Mach-O architectures present in a static archive or executable via
 * `lipo -archs`. Use it to verify archive and probe binaries match the target.
 */
export function inspectMachOArchs(filePath) {
  const raw = execFileSync("lipo", ["-archs", filePath], {
    encoding: "utf8",
  }).trim();
  return raw.split(/\s+/).filter((token) => token.length > 0);
}

/**
 * Lists globally defined symbol names exported by a static archive or Mach-O
 * binary via `nm -g --defined-only`. Use it to verify linked extensions, GEOS
 * separation, or absence of disabled drivers.
 */
export function inspectDefinedSymbols(filePath) {
  const raw = execFileSync("nm", ["-g", "--defined-only", filePath], {
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.endsWith(":"))
    .map((line) => {
      const parts = line.split(/\s+/);
      return parts[parts.length - 1];
    })
    .filter((symbol) => symbol.length > 0);
}

/**
 * Lists dynamic library install names referenced by a Mach-O binary via
 * `otool -L`. Use it to confirm a probe or helper links only Apple system libs.
 */
export function inspectLinkedDylibs(binaryPath) {
  const otoolL = execFileSync("otool", ["-L", binaryPath], {
    encoding: "utf8",
  });
  return otoolL
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(/\s+/)[0])
    .filter((entry) => entry && entry.length > 0);
}

/**
 * Collects byte size, linked dylibs, non-system dylibs, minimum macOS version,
 * and architectures from a compiled Mach-O binary. Use it after linking or
 * signing a verification probe.
 */
export function inspectBinary(binaryPath) {
  const size = fs.statSync(binaryPath).size;
  const linkedDylibs = inspectLinkedDylibs(binaryPath);
  const nonSystemDylibs = linkedDylibs.filter(
    (dylib) =>
      !dylib.startsWith("/usr/lib/") &&
      !dylib.startsWith("/System/Library/Frameworks/"),
  );
  const otoolLoad = execFileSync("otool", ["-l", binaryPath], {
    encoding: "utf8",
  });
  const minosMatch = otoolLoad.match(/minos\s+([0-9.]+)/);
  const archs = inspectMachOArchs(binaryPath);

  return {
    size,
    linkedDylibs,
    nonSystemDylibs,
    minos: minosMatch?.[1] ?? "",
    archs,
  };
}

/**
 * Extracts the unique embedded GEOS CAPI version string from a `libgeos_c.a`
 * static archive via `strings -a`. Throws if missing or ambiguous so callers
 * never misidentify a shipped or replacement GEOS archive.
 */
export function extractGeosCapiVersionFromArchive(archivePath) {
  const rawStrings = execFileSync("strings", ["-a", archivePath], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });

  const versions = [
    ...new Set(
      rawStrings
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => GEOS_CAPI_VERSION_EXACT.test(line)),
    ),
  ];

  if (versions.length === 0) {
    throw new Error(
      `GEOS archive is missing an embedded GEOS CAPI version string: ${archivePath}`,
    );
  }
  if (versions.length > 1) {
    throw new Error(
      `Ambiguous GEOS CAPI version strings in ${archivePath}: ${versions.join(", ")}`,
    );
  }
  return versions[0];
}

/**
 * Extracts sorted unique DuckDB static extension class names from defined
 * loader symbols (an array of symbol names or newline-delimited `nm` output).
 * Use it to validate or compare statically linked extension sets.
 */
export function getExtensionClassesFromSymbols(symbolOutput) {
  const symbols = Array.isArray(symbolOutput)
    ? symbolOutput
    : String(symbolOutput ?? "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0);

  const classes = symbols.flatMap((symbol) => {
    const staticMatch = symbol.match(LOAD_STATIC_EXTENSION_PATTERN);
    if (staticMatch && staticMatch[2].length === Number(staticMatch[1])) {
      return [staticMatch[2]];
    }
    const loadMatch = symbol.match(EXTENSION_LOAD_PATTERN);
    if (loadMatch && loadMatch[2].length === Number(loadMatch[1])) {
      return [loadMatch[2]];
    }
    return [];
  });

  return [...new Set(classes)].sort();
}
