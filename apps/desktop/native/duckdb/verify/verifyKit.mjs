/**
 * Top-level `verifyKit` orchestration for validating a kit, compiling the
 * probe, and running offline hardened verification.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { validateKit } from "../build.mjs";
import {
  compileProbe,
  DEFAULT_PROBE_SOURCE_PATH,
  DEFAULT_PROBE_SQL_PATH,
  DEFAULT_SANDBOX_PROFILE_PATH,
  verifyExternalProjDatabase,
} from "../probeRunnerHelpers.mjs";
import {
  DEFAULT_REFERENCE_PATH,
  getRedactedPathsFromKit,
  getStaticArchiveNamesFromKit,
  makeEmptyFailures,
} from "./constants.mjs";
import { runSignedProbeVerification } from "./probeVerification.mjs";
import {
  makeFailedProbeReport,
  makeSafeProbeReport,
} from "./reportFormatting.mjs";

/**
 * Runs end-to-end offline hardened verification of a native DuckDB kit against
 * the stock 1.5.5 reference fixture. Returns a sanitized verification report
 * containing `ok`, `failureCategory`, numeric comparison, and denial outcomes.
 *
 * Use it from CLI verification runs, integration tests, and release checks.
 */
export async function verifyKit(kit, options = {}) {
  const {
    referencePath = DEFAULT_REFERENCE_PATH,
    referenceOverride,
    probeSourcePath = DEFAULT_PROBE_SOURCE_PATH,
    sqlPath = DEFAULT_PROBE_SQL_PATH,
    sandboxProfilePath = DEFAULT_SANDBOX_PROFILE_PATH,
    entitlementsPath,
    probeBinaryOverride,
    extraCompileFlags = [],
    keepWorkDir = false,
    validateOptions,
    compileProbeFn = compileProbe,
    verifyProjFn = verifyExternalProjDatabase,
    signRunner,
  } = options ?? {};

  validateKit(kit, validateOptions);

  const totalStart = performance.now();
  const executionMode =
    kit.target === "x86_64-apple-darwin" && process.arch === "arm64"
      ? "rosetta-x86_64"
      : "native";
  const staticArchives = getStaticArchiveNamesFromKit(kit);
  const redactedPaths = getRedactedPathsFromKit(kit);
  const projPrecheck = verifyProjFn(kit.projData);

  if (!projPrecheck.projDbValidSqlite || !projPrecheck.requiredCrsPresent) {
    const failures = {
      ...makeEmptyFailures(),
      projData: [projPrecheck.errorMessage],
    };
    return makeSafeProbeReport(
      makeFailedProbeReport(
        {
          target: kit.target,
          executionMode,
          sandboxProfilePath,
          staticArchives,
          projPrecheck,
          totalStart,
        },
        { failures },
      ),
      redactedPaths,
    );
  }

  const sharedProbeOptions = {
    kit,
    referencePath,
    referenceOverride,
    sqlPath,
    sandboxProfilePath,
    entitlementsPath,
    signRunner,
    keepWorkDir,
    projPrecheck,
    totalStart,
  };

  if (probeBinaryOverride) {
    return runSignedProbeVerification({
      ...sharedProbeOptions,
      binaryPath: probeBinaryOverride,
      compileMs: 0,
      redactedPaths,
    });
  }

  const compileDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "duckdb-verify-compile-"),
  );
  try {
    const compiled = await compileProbeFn(kit, {
      probeSourcePath,
      outputPath: path.join(compileDir, "probe"),
      extraCompileFlags,
    });
    return await runSignedProbeVerification({
      ...sharedProbeOptions,
      binaryPath: compiled.binaryPath,
      compileMs: compiled.compileMs,
      redactedPaths: [...redactedPaths, compileDir],
    });
  } finally {
    if (!keepWorkDir) {
      fs.rmSync(compileDir, { recursive: true, force: true });
    }
  }
}
