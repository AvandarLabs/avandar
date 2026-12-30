/**
 * Unit tests for external `proj.db` SQLite and CRS validation in
 * `probeRunnerHelpers.mjs`.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { it } from "node:test";
import { verifyExternalProjDatabase } from "../probeRunnerHelpers.mjs";

/**
 * Registers external PROJ SQLite validation unit tests. Called by
 * `probeRunnerHelpers.test.mjs`.
 */
export function registerProjDatabaseTests() {
  it("rejects header-only junk and incomplete proj.db and accepts valid SQLite PROJ database with required CRS", (t) => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-proj-check-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const missingDir = path.join(tempDir, "missing");
    fs.mkdirSync(missingDir, { recursive: true });
    const missingResult = verifyExternalProjDatabase(missingDir);
    assert.equal(missingResult.projDbExists, false);
    assert.equal(missingResult.projDbValidSqlite, false);
    assert.equal(missingResult.requiredCrsPresent, false);
    assert.equal(missingResult.errorMessage.includes(tempDir), false);

    const junkDir = path.join(tempDir, "junk");
    fs.mkdirSync(junkDir, { recursive: true });
    fs.writeFileSync(
      path.join(junkDir, "proj.db"),
      Buffer.concat([
        Buffer.from("SQLite format 3\0", "ascii"),
        Buffer.alloc(4096, 0xaa),
      ]),
    );
    const junkResult = verifyExternalProjDatabase(junkDir);
    assert.equal(junkResult.projDbExists, true);
    assert.equal(junkResult.projDbValidSqlite, false);
    assert.equal(junkResult.requiredCrsPresent, false);
    assert.equal(junkResult.errorCode, "invalid_sqlite_or_crs");
    assert.equal(junkResult.errorMessage.includes(tempDir), false);

    const missingCrsDir = path.join(tempDir, "missing-crs");
    fs.mkdirSync(missingCrsDir, { recursive: true });
    execFileSync("/usr/bin/sqlite3", [
      path.join(missingCrsDir, "proj.db"),
      [
        "CREATE TABLE geodetic_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO geodetic_crs VALUES ('EPSG', '4326');",
        "CREATE TABLE projected_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO projected_crs VALUES ('EPSG', '3857');",
      ].join(" "),
    ]);
    const missingCrsResult = verifyExternalProjDatabase(missingCrsDir);
    assert.equal(missingCrsResult.projDbExists, true);
    assert.equal(missingCrsResult.projDbValidSqlite, true);
    assert.equal(missingCrsResult.requiredCrsPresent, false);
    assert.equal(missingCrsResult.errorCode, "invalid_sqlite_or_crs");
    assert.equal(missingCrsResult.errorMessage.includes(tempDir), false);

    const validDir = path.join(tempDir, "valid");
    fs.mkdirSync(validDir, { recursive: true });
    execFileSync("/usr/bin/sqlite3", [
      path.join(validDir, "proj.db"),
      [
        "CREATE TABLE geodetic_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO geodetic_crs VALUES ('EPSG', '4326');",
        "CREATE TABLE projected_crs (auth_name TEXT, code TEXT);",
        "INSERT INTO projected_crs VALUES ('EPSG', '3857'), ('EPSG', '2263');",
      ].join(" "),
    ]);
    const validResult = verifyExternalProjDatabase(validDir);
    assert.equal(validResult.projDbExists, true);
    assert.equal(validResult.projDbValidSqlite, true);
    assert.equal(validResult.requiredCrsPresent, true);
    assert.ok(validResult.projDbBytes > 0);
  });

  it("validates external proj.db even when HOME contains a .sqliterc that alters formatting", (t) => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-sqliterc-"));
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const fakeHome = path.join(tempDir, "home");
    fs.mkdirSync(fakeHome, { recursive: true });
    fs.writeFileSync(
      path.join(fakeHome, ".sqliterc"),
      ".headers on\n.mode column\n",
      "utf8",
    );

    const validDir = path.join(tempDir, "proj");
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

    const previousHome = process.env.HOME;
    process.env.HOME = fakeHome;
    t.after(() => {
      if (previousHome === undefined) {
        delete process.env.HOME;
      } else {
        process.env.HOME = previousHome;
      }
    });

    const result = verifyExternalProjDatabase(validDir);
    assert.equal(result.projDbValidSqlite, true);
    assert.equal(result.requiredCrsPresent, true);
    assert.equal(result.errorCode, null);
  });

  it("rejects proj.db with duplicate EPSG:3857 rows and missing EPSG:2263", (t) => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-proj-dup-"));
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const dupDir = path.join(tempDir, "dup-crs");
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
}
