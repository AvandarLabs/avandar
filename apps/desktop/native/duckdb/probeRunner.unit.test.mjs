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
  verifyExternalProjDatabase,
} from "./probeRunnerHelpers.mjs";

describe("shared sandboxed probe runner helpers", () => {
  it("rejects header-only junk and incomplete proj.db and accepts valid SQLite PROJ database with required CRS", (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-proj-check-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const missingDir = path.join(tmp, "missing");
    fs.mkdirSync(missingDir, { recursive: true });
    const missingRes = verifyExternalProjDatabase(missingDir);
    assert.equal(missingRes.projDbExists, false);
    assert.equal(missingRes.projDbValidSqlite, false);
    assert.equal(missingRes.requiredCrsPresent, false);
    assert.equal(missingRes.errorMessage.includes(tmp), false);

    const junkDir = path.join(tmp, "junk");
    fs.mkdirSync(junkDir, { recursive: true });
    fs.writeFileSync(
      path.join(junkDir, "proj.db"),
      Buffer.concat([
        Buffer.from("SQLite format 3\0", "ascii"),
        Buffer.alloc(4096, 0xaa),
      ]),
    );
    const junkRes = verifyExternalProjDatabase(junkDir);
    assert.equal(junkRes.projDbExists, true);
    assert.equal(junkRes.projDbValidSqlite, false);
    assert.equal(junkRes.requiredCrsPresent, false);
    assert.equal(junkRes.errorCode, "invalid_sqlite_or_crs");
    assert.equal(junkRes.errorMessage.includes(tmp), false);

    const missingCrsDir = path.join(tmp, "missing-crs");
    fs.mkdirSync(missingCrsDir, { recursive: true });
    const missingCrsDb = path.join(missingCrsDir, "proj.db");
    execFileSync("/usr/bin/sqlite3", [
      missingCrsDb,
      [
        "CREATE TABLE geodetic_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO geodetic_crs VALUES ('EPSG', '4326');",
        "CREATE TABLE projected_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO projected_crs VALUES ('EPSG', '3857');",
      ].join(" "),
    ]);
    const missingCrsRes = verifyExternalProjDatabase(missingCrsDir);
    assert.equal(missingCrsRes.projDbExists, true);
    assert.equal(missingCrsRes.projDbValidSqlite, true);
    assert.equal(missingCrsRes.requiredCrsPresent, false);
    assert.equal(missingCrsRes.errorCode, "invalid_sqlite_or_crs");
    assert.equal(missingCrsRes.errorMessage.includes(tmp), false);

    const validDir = path.join(tmp, "valid");
    fs.mkdirSync(validDir, { recursive: true });
    const validDb = path.join(validDir, "proj.db");
    execFileSync("/usr/bin/sqlite3", [
      validDb,
      [
        "CREATE TABLE geodetic_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO geodetic_crs VALUES ('EPSG', '4326');",
        "CREATE TABLE projected_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO projected_crs VALUES ('EPSG', '3857'), ('EPSG', '2263');",
      ].join(" "),
    ]);
    const validRes = verifyExternalProjDatabase(validDir);
    assert.equal(validRes.projDbExists, true);
    assert.equal(validRes.projDbValidSqlite, true);
    assert.equal(validRes.requiredCrsPresent, true);
    assert.ok(validRes.projDbBytes > 0);
  });

  it("measures signedSize after signing even when signing changes file length", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-sign-size-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const src = path.join(tmp, "tiny.c");
    const bin = path.join(tmp, "tiny");
    fs.writeFileSync(src, "int main(void) { return 0; }\n");
    const cc = execFileSync("xcrun", ["--find", "clang"], {
      encoding: "utf8",
    }).trim();
    const sdk = execFileSync("xcrun", ["--show-sdk-path"], {
      encoding: "utf8",
    }).trim();
    execFileSync(cc, ["-isysroot", sdk, src, "-o", bin]);

    const preSize = fs.statSync(bin).size;
    const grownBytes = 4096;
    const stubSignRunner = async (command, args) => {
      if (command === "codesign" && args.includes("--force")) {
        fs.appendFileSync(bin, Buffer.alloc(grownBytes, 0));
        return {
          exitCode: 0,
          signal: null,
          stdout: "",
          stderr: "",
          durationMs: 1,
        };
      }
      if (command === "codesign" && args.includes("--verify")) {
        return {
          exitCode: 0,
          signal: null,
          stdout: "",
          stderr: "",
          durationMs: 1,
        };
      }
      if (command === "codesign" && args.includes("-dvv")) {
        return {
          exitCode: 0,
          signal: null,
          stdout: "",
          stderr:
            "Signature=adhoc\nCodeDirectory v=20400 flags=0x10002(adhoc,runtime)\nRuntime Version=15.0.0\n",
          durationMs: 1,
        };
      }
      return {
        exitCode: 0,
        signal: null,
        stdout: "",
        stderr: "",
        durationMs: 1,
      };
    };

    const signInfo = await signAndInspectProbe(bin, {
      signRunner: stubSignRunner,
    });
    assert.equal(signInfo.signed, true);
    assert.equal(signInfo.signedSize, preSize + grownBytes);
    assert.equal(signInfo.signedSize, fs.statSync(bin).size);
  });

  it("builds isolated offline env with empty PROJ_DATA and strips private paths and SQL from diagnostics", () => {
    const { env, unsetConfirmed } = buildOfflineProbeEnv({
      homeDir: "/tmp/h",
      tmpDir: "/tmp/t",
      emptyProjDir: "/tmp/empty-proj",
    });
    assert.equal(unsetConfirmed, true);
    assert.equal(env.PROJ_DATA, "/tmp/empty-proj");
    assert.equal(env.PROJ_NETWORK, "OFF");
    assert.equal(env.HOME, "/tmp/h");

    const sentinel = "/tmp/sentinel-private-dir-xyz";
    const dirty = `Permission Error: Cannot access file "${sentinel}/fixture.parquet" in ${os.homedir()}/secret\n\nLINE 1: SELECT COUNT(*) FROM read_parquet('${sentinel}/fixture.parquet')\n                             ^`;
    const clean = sanitizeDiagnosticText(dirty, [sentinel]);
    assert.equal(clean.includes(sentinel), false);
    assert.equal(clean.includes(os.homedir()), false);
    assert.equal(clean.includes("SELECT COUNT"), false);
    assert.equal(clean.includes("read_parquet"), false);
  });

  it("runs sandboxed probe with empty PROJ_DATA, isolated HOME, and a dummy extension path", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-sandbox-run-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const src = path.join(tmp, "echo_env.c");
    const bin = path.join(tmp, "echo_env");
    fs.writeFileSync(
      src,
      [
        "#include <stdio.h>",
        "#include <stdlib.h>",
        "int main(int argc, char **argv) {",
        '  const char *proj = getenv("PROJ_DATA");',
        '  const char *net = getenv("PROJ_NETWORK");',
        '  printf("PROJ_DATA=%s\\nPROJ_NETWORK=%s\\n", proj ? proj : "", net ? net : "");',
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
    execFileSync(cc, ["-isysroot", sdk, src, "-o", bin]);

    const workDir = path.join(tmp, "work");
    fs.mkdirSync(workDir, { recursive: true });
    const { runResult, envInfo } = await runSandboxedProbe({
      binaryPath: bin,
      executionMode: "native",
      workDir,
    });

    assert.equal(runResult.exitCode, 0);
    assert.equal(envInfo.unsetConfirmed, true);
    assert.equal(fs.readdirSync(path.join(workDir, "empty-proj")).length, 0);
    assert.equal(
      fs.existsSync(path.join(workDir, "dummy.duckdb_extension")),
      true,
    );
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

  it("validates external proj.db even when HOME contains a .sqliterc that alters formatting", (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-sqliterc-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const fakeHome = path.join(tmp, "home");
    fs.mkdirSync(fakeHome, { recursive: true });
    fs.writeFileSync(
      path.join(fakeHome, ".sqliterc"),
      ".headers on\n.mode column\n",
      "utf8",
    );

    const validDir = path.join(tmp, "proj");
    fs.mkdirSync(validDir, { recursive: true });
    execFileSync("/usr/bin/sqlite3", [
      "-init",
      "/dev/null",
      "-batch",
      path.join(validDir, "proj.db"),
      [
        "CREATE TABLE geodetic_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO geodetic_crs VALUES ('EPSG', '4326');",
        "CREATE TABLE projected_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO projected_crs VALUES ('EPSG', '3857'), ('EPSG', '2263');",
      ].join(" "),
    ]);

    const prevHome = process.env.HOME;
    process.env.HOME = fakeHome;
    t.after(() => {
      if (prevHome === undefined) {
        delete process.env.HOME;
      } else {
        process.env.HOME = prevHome;
      }
    });

    const result = verifyExternalProjDatabase(validDir);
    assert.equal(result.projDbValidSqlite, true);
    assert.equal(result.requiredCrsPresent, true);
    assert.equal(result.errorCode, null);
  });

  it("rejects proj.db with duplicate EPSG:3857 rows and missing EPSG:2263", (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-proj-dup-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const dupDir = path.join(tmp, "dup-crs");
    fs.mkdirSync(dupDir, { recursive: true });
    execFileSync("/usr/bin/sqlite3", [
      "-init",
      "/dev/null",
      "-batch",
      path.join(dupDir, "proj.db"),
      [
        "CREATE TABLE geodetic_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO geodetic_crs VALUES ('EPSG', '4326');",
        "CREATE TABLE projected_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO projected_crs VALUES ('EPSG', '3857'), ('EPSG', '3857');",
      ].join(" "),
    ]);

    const result = verifyExternalProjDatabase(dupDir);
    assert.equal(result.projDbValidSqlite, true);
    assert.equal(result.requiredCrsPresent, false);
    assert.equal(result.errorCode, "invalid_sqlite_or_crs");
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
