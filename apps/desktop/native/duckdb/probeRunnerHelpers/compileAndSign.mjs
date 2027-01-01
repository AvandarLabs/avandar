/**
 * Standalone C++ probe compilation and hardened-runtime code signing helpers
 * for native DuckDB kit build, verification, and relink workflows.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import {
  detectToolchain,
  getTargetConfigFromTarget,
  inspectBinary,
  roundMs,
  runProcess,
} from "../toolchainHelpers.mjs";

const MODULE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

/** Default C++ source file for the standalone DuckDB verification probe. */
export const DEFAULT_PROBE_SOURCE_PATH = path.join(MODULE_DIR, "probe.cpp");

function _parseEntitlementsXml(xmlText) {
  const trimmed = xmlText.trim();
  const plistStart = trimmed.indexOf("<?xml");
  if (plistStart === -1) {
    return {};
  }
  const xmlPayload = trimmed.slice(plistStart);
  const jsonText = execFileSync(
    "plutil",
    ["-convert", "json", "-o", "-", "-"],
    {
      input: xmlPayload,
      encoding: "utf8",
    },
  );
  return JSON.parse(jsonText);
}

function _assertCompileInputs(kit, options) {
  const { probeSourcePath, outputPath } = options;
  if (!outputPath) {
    throw new Error("outputPath is required when compiling the probe");
  }
  if (!fs.existsSync(probeSourcePath)) {
    throw new Error(`Probe C++ source not found: ${probeSourcePath}`);
  }
  if (
    !kit.includeDir ||
    !fs.existsSync(path.join(kit.includeDir, "duckdb.hpp"))
  ) {
    throw new Error(`Kit includeDir missing duckdb.hpp: ${kit.includeDir}`);
  }
  if (!kit.library || !fs.existsSync(kit.library)) {
    throw new Error(`Kit core library not found: ${kit.library}`);
  }
  if (!Array.isArray(kit.linkFlags) || kit.linkFlags.length === 0) {
    throw new Error("Kit linkFlags must be a non-empty array");
  }
}

/**
 * Compiles and links the standalone C++ probe against a native DuckDB kit
 * (including kits whose GEOS archive has been replaced for relinking tests).
 * Returns the binary path, pre-sign size, link timing, architectures, minimum
 * macOS version, and dynamic library inventory.
 */
export async function compileProbe(kit, options = {}) {
  if (!kit || typeof kit !== "object") {
    throw new Error("Kit manifest object is required to compile probe");
  }

  const targetConfig = getTargetConfigFromTarget(kit.target);
  const {
    probeSourcePath = DEFAULT_PROBE_SOURCE_PATH,
    outputPath,
    extraCompileFlags = [],
  } = options;
  _assertCompileInputs(kit, { probeSourcePath, outputPath });

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const toolchain = detectToolchain(kit.sdk?.deploymentTarget ?? "15.0");

  const compileArgs = [
    "-std=c++17",
    "-O2",
    "-arch",
    targetConfig.osxArch,
    `-mmacosx-version-min=${toolchain.deploymentTarget}`,
    "-isysroot",
    toolchain.macosSdkPath,
    `-I${kit.includeDir}`,
    probeSourcePath,
    kit.library,
    ...kit.linkFlags,
    ...extraCompileFlags,
    "-o",
    outputPath,
  ];

  const result = await runProcess(toolchain.cxxPath, compileArgs);
  if (result.exitCode !== 0) {
    throw new Error(
      `Failed to compile probe for ${kit.target} (exit ${result.exitCode}):\n${result.stderr.slice(-4000)}`,
    );
  }

  return {
    binaryPath: outputPath,
    compileMs: result.durationMs,
    ...inspectBinary(outputPath),
  };
}

function _parseCodesignDetails(detailsText) {
  const flagsMatch = detailsText.match(/flags=(0x[0-9a-fA-F]+)\(([^)]*)\)/);
  const flagsHex = flagsMatch?.[1] ?? "";
  const runtimeFlags = flagsMatch?.[2]
    ? flagsMatch[2]
        .split(",")
        .map((token) => token.trim())
        .filter((token) => token.length > 0)
    : [];
  const signatureMatch = detailsText.match(/^Signature=(.+)$/m);
  const runtimeVersionMatch = detailsText.match(/^Runtime Version=(.+)$/m);

  return {
    flagsHex,
    runtimeFlags,
    hasHardenedRuntime: runtimeFlags.includes("runtime"),
    signatureType: signatureMatch?.[1]?.trim() ?? "",
    runtimeVersion: runtimeVersionMatch?.[1]?.trim() ?? "",
  };
}

function _parseEntitlementsOutcome(entitlementsRun) {
  if (entitlementsRun.exitCode !== 0) {
    return {
      entitlements: {},
      entitlementsError: `Failed to inspect entitlements: ${entitlementsRun.stderr.trim()}`,
    };
  }
  try {
    return {
      entitlements: _parseEntitlementsXml(entitlementsRun.stdout),
      entitlementsError: undefined,
    };
  } catch (error) {
    return {
      entitlements: {},
      entitlementsError: `Failed to parse entitlements XML: ${error.message}`,
    };
  }
}

/**
 * Ad-hoc signs a probe binary with hardened runtime enabled and returns a
 * signature and entitlement inspection summary (`signed`, `strictlyVerified`,
 * `hasHardenedRuntime`, `validationDisabled`, `signedSize`, `codesignMs`,
 * `errors`). Use it during kit builds, verification, and GEOS relinking.
 */
export async function signAndInspectProbe(binaryPath, options = {}) {
  const { entitlementsPath, signRunner = runProcess } = options;
  const start = performance.now();

  const signArgs = [
    "--force",
    "--sign",
    "-",
    "--options",
    "runtime",
    ...(entitlementsPath ? ["--entitlements", entitlementsPath] : []),
    binaryPath,
  ];

  const signRun = await signRunner("codesign", signArgs);
  if (signRun.exitCode !== 0) {
    const signedSize = fs.existsSync(binaryPath)
      ? fs.statSync(binaryPath).size
      : 0;
    return {
      signed: false,
      strictlyVerified: false,
      runtimeFlags: [],
      flagsHex: "",
      hasHardenedRuntime: false,
      signatureType: "",
      runtimeVersion: "",
      entitlements: {},
      validationDisabled: true,
      signedSize,
      codesignMs: roundMs(performance.now() - start),
      errors: [
        `codesign failed (exit ${signRun.exitCode}): ${signRun.stderr.trim()}`,
      ],
    };
  }

  const signedSize = fs.statSync(binaryPath).size;
  const verifyRun = await signRunner("codesign", [
    "--verify",
    "--strict",
    "--verbose=4",
    binaryPath,
  ]);
  const strictlyVerified = verifyRun.exitCode === 0;
  const detailsRun = await signRunner("codesign", ["-dvv", binaryPath]);
  const details = _parseCodesignDetails(
    `${detailsRun.stdout}\n${detailsRun.stderr}`,
  );
  const entitlementsRun = await signRunner("codesign", [
    "-d",
    "--entitlements",
    "-",
    "--xml",
    binaryPath,
  ]);
  const { entitlements, entitlementsError } =
    _parseEntitlementsOutcome(entitlementsRun);
  const validationDisabled =
    entitlements["com.apple.security.cs.disable-library-validation"] === true;

  const errors = [
    !strictlyVerified
      ? `codesign --verify --strict failed: ${verifyRun.stderr.trim()}`
      : undefined,
    !details.hasHardenedRuntime
      ? `Hardened runtime flag missing from codesign flags (${details.flagsHex}: ${details.runtimeFlags.join(",")})`
      : undefined,
    entitlementsError,
    validationDisabled
      ? "Entitlement com.apple.security.cs.disable-library-validation must not be enabled"
      : undefined,
  ].filter(Boolean);

  return {
    signed: true,
    strictlyVerified,
    ...details,
    entitlements,
    validationDisabled,
    signedSize,
    codesignMs: roundMs(performance.now() - start),
    errors,
  };
}
