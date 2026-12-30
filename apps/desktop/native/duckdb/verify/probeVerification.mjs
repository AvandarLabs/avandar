/**
 * Signed probe execution and report assembly for native DuckDB kit
 * verification and GEOS relinking.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  DEFAULT_PROBE_SQL_PATH,
  DEFAULT_SANDBOX_PROFILE_PATH,
  runSandboxedProbe,
  signAndInspectProbe,
  verifyExternalProjDatabase,
} from "../probeRunnerHelpers.mjs";
import {
  getTargetConfigFromTarget,
  inspectBinary,
  runProcess,
  sha256File,
} from "../toolchainHelpers.mjs";
import {
  DEFAULT_REFERENCE_PATH,
  getRedactedPathsFromKit,
  getStaticArchiveNamesFromKit,
  makeEmptyDenials,
  makeEmptyFailures,
} from "./constants.mjs";
import { assembleSuccessProbeReport } from "./probeComparison.mjs";
import {
  classifyProbeFailure,
  makeFailedProbeReport,
  makeSafeProbeReport,
} from "./reportFormatting.mjs";

async function _inspectNonSystemDylibSignatures(nonSystemDylibs) {
  return Promise.all(
    nonSystemDylibs.map(async (dylibPath) => {
      if (!fs.existsSync(dylibPath)) {
        return {
          path: dylibPath,
          signed: false,
          error: `Linked non-system dylib not found on disk: ${dylibPath}`,
        };
      }
      const verify = await runProcess("codesign", [
        "--verify",
        "--strict",
        dylibPath,
      ]);
      if (verify.exitCode === 0) {
        return { path: dylibPath, signed: true, error: "" };
      }
      return {
        path: dylibPath,
        signed: false,
        error: `${verify.stdout}${verify.stderr}`.trim(),
      };
    }),
  );
}

function _loadAndVerifyReference(referencePath, referenceOverride, sqlPath) {
  const reference =
    referenceOverride ?? JSON.parse(fs.readFileSync(referencePath, "utf8"));
  if (!referenceOverride && reference.sqlSha256) {
    const actualSqlSha = sha256File(sqlPath);
    if (actualSqlSha !== reference.sqlSha256) {
      throw new Error(
        `Reference fixture SQL digest mismatch: probe.sql (${actualSqlSha}) does not match ${referencePath} (${reference.sqlSha256})`,
      );
    }
  }
  return reference;
}

function _classifyNonZeroRunFailure(classified, baseFailures, baseDenials) {
  const failures = {
    ...baseFailures,
    unsignedDependency: [
      ...baseFailures.unsignedDependency,
      ...(classified.category === "unsigned_dependency"
        ? [classified.reason]
        : []),
    ],
    projData: [
      ...baseFailures.projData,
      ...(classified.category === "proj_data" ? [classified.reason] : []),
    ],
    sandbox: [
      ...baseFailures.sandbox,
      ...(classified.category === "sandbox" ? [classified.reason] : []),
    ],
    calculation: [
      ...baseFailures.calculation,
      ...(classified.category !== "unsigned_dependency" &&
      classified.category !== "proj_data" &&
      classified.category !== "sandbox"
        ? [classified.reason]
        : []),
    ],
  };
  const denials = {
    ...baseDenials,
    unsignedDependencyErrors: [
      ...baseDenials.unsignedDependencyErrors,
      ...(classified.category === "unsigned_dependency"
        ? [classified.reason]
        : []),
    ],
  };
  return { failures, denials };
}

async function _stageSignAndRunProbe(params) {
  const {
    binaryPath,
    expectedArch,
    expectedMinos,
    staticArchives,
    sandboxProfilePath,
    sqlPath,
    executionMode,
    entitlementsPath,
    signRunner,
    workDir,
  } = params;
  const stagedBinaryPath = path.join(workDir, "probe");
  fs.copyFileSync(binaryPath, stagedBinaryPath);
  fs.chmodSync(stagedBinaryPath, 0o755);

  const binaryInfo = inspectBinary(stagedBinaryPath);
  const nonSystemDylibSignatures = await _inspectNonSystemDylibSignatures(
    binaryInfo.nonSystemDylibs,
  );
  const signInfo = await signAndInspectProbe(stagedBinaryPath, {
    entitlementsPath,
    signRunner,
  });
  const { runResult, envInfo } = await runSandboxedProbe({
    binaryPath: stagedBinaryPath,
    executionMode,
    sandboxProfilePath,
    sqlPath,
    workDir,
  });

  const unsignedDependencyDetails = nonSystemDylibSignatures
    .filter((entry) => !entry.signed)
    .map(
      (entry) =>
        `Unsigned non-system dependency linked: ${entry.path} (${entry.error})`,
    );
  const signedNonSystemDetails = nonSystemDylibSignatures
    .filter((entry) => entry.signed)
    .map(
      (entry) => `Forbidden non-system dynamic library linked: ${entry.path}`,
    );

  const failures = {
    ...makeEmptyFailures(),
    unsignedDependency: unsignedDependencyDetails,
    codesign: [
      binaryInfo.archs.length !== 1 || binaryInfo.archs[0] !== expectedArch
        ? `Probe architecture mismatch: expected '${expectedArch}', got '${binaryInfo.archs.join(" ")}'`
        : undefined,
      binaryInfo.minos !== expectedMinos
        ? `Probe minimum macOS version mismatch: expected '${expectedMinos}', got '${binaryInfo.minos || "none"}'`
        : undefined,
      ...signInfo.errors,
      ...signedNonSystemDetails,
    ].filter(Boolean),
  };

  const denials = {
    ...makeEmptyDenials(sandboxProfilePath),
    networkSandboxApplied: true,
    freshHomeUsed: true,
    extensionCacheUnset: envInfo.unsetConfirmed,
    unsignedDependencyErrors: [...unsignedDependencyDetails],
  };

  const linkedParts = {
    extensions: [],
    dylibs: binaryInfo.linkedDylibs,
    nonSystemDylibs: binaryInfo.nonSystemDylibs,
    staticArchives,
    archs: binaryInfo.archs,
    minos: binaryInfo.minos,
  };

  return {
    binaryInfo,
    nonSystemDylibSignatures,
    signInfo,
    runResult,
    failures,
    denials,
    linkedParts,
  };
}

/**
 * Signs and executes an already-compiled probe binary against an
 * already-validated kit inside the offline Seatbelt sandbox, returning the
 * sanitized probe verification report.
 *
 * Called by `verifyKit` and `relink` to validate hardened runtime signing,
 * extension lockdown, XLSX absence, and reference parity.
 */
export async function runSignedProbeVerification(options) {
  const {
    kit,
    binaryPath,
    compileMs = 0,
    referencePath = DEFAULT_REFERENCE_PATH,
    referenceOverride,
    sqlPath = DEFAULT_PROBE_SQL_PATH,
    sandboxProfilePath = DEFAULT_SANDBOX_PROFILE_PATH,
    entitlementsPath,
    signRunner,
    keepWorkDir = false,
    redactedPaths = [],
    totalStart = performance.now(),
  } = options ?? {};

  if (!kit || typeof kit !== "object") {
    throw new Error("Validated kit manifest object is required");
  }
  const expectedArch = getTargetConfigFromTarget(kit.target).lipoArch;
  const expectedMinos = kit.sdk?.deploymentTarget ?? "15.0";
  const executionMode =
    kit.target === "x86_64-apple-darwin" && process.arch === "arm64"
      ? "rosetta-x86_64"
      : "native";
  const staticArchives = getStaticArchiveNamesFromKit(kit);
  const baseRedactedPaths = getRedactedPathsFromKit(kit, [
    ...redactedPaths,
    binaryPath ? path.dirname(binaryPath) : "",
  ]);
  const projPrecheck =
    options?.projPrecheck ?? verifyExternalProjDatabase(kit.projData);
  const baseContext = {
    target: kit.target,
    executionMode,
    sandboxProfilePath,
    staticArchives,
    projPrecheck,
    totalStart,
  };

  if (!projPrecheck.projDbValidSqlite || !projPrecheck.requiredCrsPresent) {
    return makeSafeProbeReport(
      makeFailedProbeReport(baseContext, {
        failures: {
          ...makeEmptyFailures(),
          projData: [projPrecheck.errorMessage],
        },
      }),
      baseRedactedPaths,
    );
  }
  if (!fs.existsSync(sandboxProfilePath)) {
    throw new Error(`Offline sandbox profile not found: ${sandboxProfilePath}`);
  }
  if (!fs.existsSync(sqlPath)) {
    throw new Error(`Probe SQL workload not found: ${sqlPath}`);
  }

  const reference = _loadAndVerifyReference(
    referencePath,
    referenceOverride,
    sqlPath,
  );
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-verify-"));
  const allRedactedPaths = [...baseRedactedPaths, workDir];

  try {
    const stage = await _stageSignAndRunProbe({
      binaryPath,
      expectedArch,
      expectedMinos,
      staticArchives,
      sandboxProfilePath,
      sqlPath,
      executionMode,
      entitlementsPath,
      signRunner,
      workDir,
    });
    const {
      binaryInfo,
      nonSystemDylibSignatures,
      signInfo,
      runResult,
      linkedParts,
    } = stage;

    if (runResult.exitCode !== 0 || runResult.signal !== null) {
      const classified = classifyProbeFailure({
        exitCode: runResult.exitCode,
        signal: runResult.signal,
        stdout: runResult.stdout,
        stderr: runResult.stderr,
        nonSystemDylibSignatures,
      });
      const updated = _classifyNonZeroRunFailure(
        classified,
        stage.failures,
        stage.denials,
      );
      return makeSafeProbeReport(
        makeFailedProbeReport(baseContext, {
          signInfo,
          linkedParts,
          denials: updated.denials,
          failures: updated.failures,
          referenceDuckdbVersion: reference.duckdbVersion ?? "",
          compileMs,
          executeMs: runResult.durationMs,
          preSignSize: binaryInfo.size,
          size: signInfo.signedSize,
        }),
        allRedactedPaths,
      );
    }

    let payload;
    try {
      payload = JSON.parse(runResult.stdout);
    } catch (error) {
      return makeSafeProbeReport(
        makeFailedProbeReport(baseContext, {
          signInfo,
          linkedParts,
          denials: stage.denials,
          failures: {
            ...stage.failures,
            calculation: [
              ...stage.failures.calculation,
              `Unable to parse probe JSON output: ${error.message}`,
            ],
          },
          referenceDuckdbVersion: reference.duckdbVersion ?? "",
          mismatches: ["Unparseable probe stdout"],
          compileMs,
          executeMs: runResult.durationMs,
          preSignSize: binaryInfo.size,
          size: signInfo.signedSize,
        }),
        allRedactedPaths,
      );
    }

    return makeSafeProbeReport(
      assembleSuccessProbeReport({
        kit,
        executionMode,
        projPrecheck,
        compileMs,
        totalStart,
        reference,
        stage,
        payload,
      }),
      allRedactedPaths,
    );
  } finally {
    if (!keepWorkDir) {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  }
}
