/**
 * Unit tests for shared sandboxed DuckDB probe runner helpers covering
 * external PROJ SQLite/CRS verification, post-signing size measurement,
 * isolated offline probe environments, and diagnostic redaction.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  buildOfflineProbeEnv,
  getCliPathsFromArgv,
  makeSafeDiagnosticValue,
  runSandboxedProbe,
  sanitizeDiagnosticText,
  signAndInspectProbe,
} from "./probeRunnerHelpers.mjs";
import { registerProjDatabaseTests } from "./probeRunnerHelpersTest/projDatabaseSuite.mjs";

describe("shared sandboxed probe runner helpers", () => {
  registerProjDatabaseTests();

  it("measures signedSize after signing even when signing changes file length", async (t) => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-sign-size-"));
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const sourcePath = path.join(tempDir, "tiny.c");
    const binaryPath = path.join(tempDir, "tiny");
    fs.writeFileSync(sourcePath, "int main(void) { return 0; }\n");
    const cc = execFileSync("xcrun", ["--find", "clang"], {
      encoding: "utf8",
    }).trim();
    const sdk = execFileSync("xcrun", ["--show-sdk-path"], {
      encoding: "utf8",
    }).trim();
    execFileSync(cc, ["-isysroot", sdk, sourcePath, "-o", binaryPath]);

    const preSize = fs.statSync(binaryPath).size;
    const grownBytes = 4096;
    const stubSignRunner = async (command, args) => {
      if (command === "codesign" && args.includes("--force")) {
        fs.appendFileSync(binaryPath, Buffer.alloc(grownBytes, 0));
      }
      const stderr =
        command === "codesign" && args.includes("-dvv")
          ? "Signature=adhoc\nCodeDirectory v=20400 flags=0x10002(adhoc,runtime)\nRuntime Version=15.0.0\n"
          : "";
      return { exitCode: 0, signal: null, stdout: "", stderr, durationMs: 1 };
    };

    const signInfo = await signAndInspectProbe(binaryPath, {
      signRunner: stubSignRunner,
    });
    assert.equal(signInfo.signed, true);
    assert.equal(signInfo.signedSize, preSize + grownBytes);
    assert.equal(signInfo.signedSize, fs.statSync(binaryPath).size);
  });

  it("builds isolated offline env with empty PROJ_DATA and PROJ_NETWORK=OFF", () => {
    const { env, unsetConfirmed } = buildOfflineProbeEnv({
      homeDir: "/tmp/h",
      tmpDir: "/tmp/t",
      emptyProjDir: "/tmp/empty-proj",
    });
    assert.equal(unsetConfirmed, true);
    assert.equal(env.PROJ_DATA, "/tmp/empty-proj");
    assert.equal(env.PROJ_NETWORK, "OFF");
    assert.equal(env.HOME, "/tmp/h");
  });

  it("strips private paths and SQL excerpts from diagnostic text", () => {
    const sentinel = "/tmp/sentinel-private-dir-xyz";
    const dirty = `Permission Error: Cannot access file "${sentinel}/fixture.parquet" in ${os.homedir()}/secret\n\nLINE 1: SELECT COUNT(*) FROM read_parquet('${sentinel}/fixture.parquet')\n                             ^`;
    const clean = sanitizeDiagnosticText(dirty, [sentinel]);
    assert.equal(clean.includes(sentinel), false);
    assert.equal(clean.includes(os.homedir()), false);
    assert.equal(clean.includes("SELECT COUNT"), false);
    assert.equal(clean.includes("read_parquet"), false);
  });

  it("runs sandboxed probe with empty PROJ_DATA, isolated HOME, and a dummy extension path", async (t) => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-sandbox-run-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const sourcePath = path.join(tempDir, "echo_env.c");
    const binaryPath = path.join(tempDir, "echo_env");
    fs.writeFileSync(
      sourcePath,
      [
        "#include <stdio.h>",
        "#include <stdlib.h>",
        "int main(int argc, char **argv) {",
        '  const char *home = getenv("HOME");',
        '  const char *proj = getenv("PROJ_DATA");',
        '  const char *net = getenv("PROJ_NETWORK");',
        '  printf("HOME=%s\\nPROJ_DATA=%s\\nPROJ_NETWORK=%s\\n", home ? home : "", proj ? proj : "", net ? net : "");',
        "  for (int i = 1; i < argc; ++i) {",
        '    printf("ARG=%s\\n", argv[i]);',
        "  }",
        "  return 0;",
        "}",
        "",
      ].join("\n"),
    );

    const cc = execFileSync("xcrun", ["--find", "clang"], {
      encoding: "utf8",
    }).trim();
    const sdk = execFileSync("xcrun", ["--show-sdk-path"], {
      encoding: "utf8",
    }).trim();
    execFileSync(cc, ["-isysroot", sdk, sourcePath, "-o", binaryPath]);

    const workDir = path.join(tempDir, "work");
    fs.mkdirSync(workDir, { recursive: true });
    const { runResult, envInfo } = await runSandboxedProbe({
      binaryPath,
      executionMode: "native",
      workDir,
    });

    const expectedHome = path.join(workDir, "empty-home");
    assert.equal(runResult.exitCode, 0);
    assert.equal(envInfo.unsetConfirmed, true);
    assert.equal(fs.readdirSync(path.join(workDir, "empty-proj")).length, 0);
    assert.equal(
      fs.existsSync(path.join(workDir, "dummy.duckdb_extension")),
      true,
    );
    assert.ok(runResult.stdout.includes(`HOME=${expectedHome}\n`));
    assert.equal(runResult.stdout.includes(`HOME=${os.homedir()}\n`), false);
    assert.match(runResult.stdout, /PROJ_NETWORK=OFF/);
    assert.match(runResult.stdout, /ARG=--dummy-ext/);
    assert.match(runResult.stdout, /dummy\.duckdb_extension/);
  });

  it("redacts spaced home paths, compiler diagnostics with spaces, and /Volumes paths", () => {
    const homeSpaced = `Kit manifest not found: ${os.homedir()}/Library/Mobile Documents/Client Alpha/kit.json`;
    assert.equal(
      sanitizeDiagnosticText(homeSpaced),
      "Kit manifest not found: <redacted-path>",
    );

    const compilerDiag = "/Users/alice/My Work/file.cpp:12:3: error: bad thing";
    assert.equal(
      sanitizeDiagnosticText(compilerDiag),
      "<redacted-path>:12:3: error: bad thing",
    );

    const volumesPath = "/Volumes/Private Drive/Client Kit/kit.json";
    assert.equal(sanitizeDiagnosticText(volumesPath), "<redacted-path>");

    const payload = makeSafeDiagnosticValue(
      {
        message: `Failed at ${volumesPath}`,
        nested: [homeSpaced, 42],
      },
      [volumesPath],
    );
    assert.equal(payload.message, "Failed at <redacted-path>");
    assert.deepEqual(payload.nested, [
      "Kit manifest not found: <redacted-path>",
      42,
    ]);
  });

  it("extracts spaced CLI path flags and compare arguments in getCliPathsFromArgv", () => {
    const argv = [
      "--kit",
      "/Volumes/Private Drive/Client A/kit.json",
      "--cache-dir=/Volumes/Private Drive/Cache Dir",
      "--out",
      "/Volumes/Private Drive/Out Dir/probe",
      "--geos=/Volumes/Private Drive/Geos Dir",
      "--inspect",
      "/Volumes/Private Drive/Inspect Dir/bin",
      "--reference=/Volumes/Private Drive/Ref Dir/ref.json",
      "--compare",
      "/Volumes/Private Drive/Kit One/kit.json",
      "/Volumes/Private Drive/Kit Two/kit.json",
    ];

    const paths = getCliPathsFromArgv(argv);
    [
      "/Volumes/Private Drive/Client A/kit.json",
      "/Volumes/Private Drive/Client A",
      "/Volumes/Private Drive/Cache Dir",
      "/Volumes/Private Drive/Out Dir/probe",
      "/Volumes/Private Drive/Geos Dir",
      "/Volumes/Private Drive/Inspect Dir/bin",
      "/Volumes/Private Drive/Ref Dir/ref.json",
      "/Volumes/Private Drive/Kit One/kit.json",
      "/Volumes/Private Drive/Kit Two/kit.json",
    ].forEach((expected) => {
      assert.ok(
        paths.includes(expected),
        `Expected CLI paths to include ${expected}`,
      );
    });
  });

  it("emits only absolute paths from getCliPathsFromArgv for relative CLI flags", () => {
    const paths = getCliPathsFromArgv([
      "--geos",
      ".",
      "--out",
      "probe",
      "--kit",
      "a",
    ]);

    assert.equal(
      paths.every((entry) => path.isAbsolute(entry)),
      true,
      `Expected only absolute paths, got: ${JSON.stringify(paths)}`,
    );
    [path.resolve("."), path.resolve("probe"), path.resolve("a")].forEach(
      (expected) => {
        assert.ok(
          paths.includes(expected),
          `Expected resolved absolute path ${expected}`,
        );
      },
    );
    [".", "probe", "a"].forEach((relativeToken) => {
      assert.equal(
        paths.includes(relativeToken),
        false,
        `Relative token ${relativeToken} must not appear in redacted paths`,
      );
    });
  });

  it("preserves version and archive tokens when relative paths are passed to sanitizeDiagnosticText", () => {
    const rawText = "GEOS 3.14.2dev-CAPI-1.20.5 libgeos_c.a dfa5714e";
    assert.equal(
      sanitizeDiagnosticText(rawText, [".", "lib", "probe", "a"]),
      rawText,
    );

    const cwdText = `GEOS 3.14.2dev-CAPI-1.20.5 libgeos_c.a in ${process.cwd()} dfa5714e`;
    const redacted = sanitizeDiagnosticText(cwdText, [
      ".",
      "lib",
      "probe",
      "a",
    ]);
    assert.equal(redacted.includes(process.cwd()), false);
    assert.ok(redacted.includes("3.14.2dev-CAPI-1.20.5"));
    assert.ok(redacted.includes("libgeos_c.a"));
    assert.ok(redacted.includes("dfa5714e"));
  });
});
