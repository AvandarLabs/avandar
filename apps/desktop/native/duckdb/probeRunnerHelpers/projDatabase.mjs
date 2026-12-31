/**
 * Read-only SQLite validation for the bundled external `share/proj/proj.db`
 * deliverable shipped inside every native DuckDB kit.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const SQLITE_HEADER = Buffer.from("SQLite format 3\0", "ascii");
const SQLITE_FLAGS = [
  "-init",
  "/dev/null",
  "-batch",
  "-readonly",
  "-noheader",
  "-list",
];
const REQUIRED_CRS_SQL = [
  "SELECT CASE WHEN",
  "EXISTS (SELECT 1 FROM geodetic_crs WHERE auth_name = 'EPSG' AND code = '4326')",
  "AND EXISTS (SELECT 1 FROM projected_crs WHERE auth_name = 'EPSG' AND code = '3857')",
  "AND EXISTS (SELECT 1 FROM projected_crs WHERE auth_name = 'EPSG' AND code = '2263')",
  "THEN 1 ELSE 0 END;",
].join(" ");

function _makeProjResult(overrides) {
  return {
    projDbExists: false,
    projDbValidSqlite: false,
    requiredCrsPresent: false,
    projDbBytes: 0,
    errorCode: null,
    errorMessage: "",
    ...overrides,
  };
}

function _hasValidSqliteHeader(projDbPath) {
  const fileDescriptor = fs.openSync(projDbPath, "r");
  const header = Buffer.alloc(SQLITE_HEADER.length);
  try {
    fs.readSync(fileDescriptor, header, 0, SQLITE_HEADER.length, 0);
  } finally {
    fs.closeSync(fileDescriptor);
  }
  return header.equals(SQLITE_HEADER);
}

function _runReadOnlySqlite(projDbPath, sql) {
  try {
    const output = execFileSync(
      "/usr/bin/sqlite3",
      [...SQLITE_FLAGS, projDbPath, sql],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    ).trim();
    return { ok: true, output };
  } catch {
    return { ok: false, output: "" };
  }
}

/**
 * Validates an external kit `share/proj/proj.db` deliverable using read-only
 * SQLite integrity checks (`PRAGMA quick_check`) and verifies that EPSG:4326,
 * EPSG:3857, and EPSG:2263 exist. Returns safe error codes without paths.
 */
export function verifyExternalProjDatabase(projDataDir) {
  if (typeof projDataDir !== "string" || projDataDir.length === 0) {
    return _makeProjResult({
      errorCode: "missing_proj_dir",
      errorMessage: "Kit projData path is missing",
    });
  }

  const projDbPath = path.join(projDataDir, "proj.db");
  if (!fs.existsSync(projDbPath)) {
    return _makeProjResult({
      errorCode: "missing_proj_db",
      errorMessage: "Bundled share/proj/proj.db is missing",
    });
  }

  const projDbBytes = fs.statSync(projDbPath).size;
  if (projDbBytes <= SQLITE_HEADER.length) {
    return _makeProjResult({
      projDbExists: true,
      projDbBytes,
      errorCode: "invalid_sqlite_or_crs",
      errorMessage: `Bundled share/proj/proj.db is truncated (${projDbBytes} bytes)`,
    });
  }

  if (!_hasValidSqliteHeader(projDbPath)) {
    return _makeProjResult({
      projDbExists: true,
      projDbBytes,
      errorCode: "invalid_sqlite_or_crs",
      errorMessage:
        "Bundled share/proj/proj.db does not start with a valid SQLite header",
    });
  }

  const quickCheck = _runReadOnlySqlite(projDbPath, "PRAGMA quick_check;");
  if (!quickCheck.ok || quickCheck.output !== "ok") {
    return _makeProjResult({
      projDbExists: true,
      projDbBytes,
      errorCode: "invalid_sqlite_or_crs",
      errorMessage: quickCheck.ok
        ? "Bundled share/proj/proj.db failed SQLite PRAGMA quick_check"
        : "Bundled share/proj/proj.db failed read-only SQLite integrity check",
    });
  }

  const crsCheck = _runReadOnlySqlite(projDbPath, REQUIRED_CRS_SQL);
  if (!crsCheck.ok || crsCheck.output !== "1") {
    return _makeProjResult({
      projDbExists: true,
      projDbValidSqlite: true,
      projDbBytes,
      errorCode: "invalid_sqlite_or_crs",
      errorMessage: crsCheck.ok
        ? "Bundled share/proj/proj.db is missing required EPSG:4326, EPSG:3857, or EPSG:2263 CRS rows"
        : "Bundled share/proj/proj.db is missing required PROJ CRS tables",
    });
  }

  return _makeProjResult({
    projDbExists: true,
    projDbValidSqlite: true,
    requiredCrsPresent: true,
    projDbBytes,
  });
}
