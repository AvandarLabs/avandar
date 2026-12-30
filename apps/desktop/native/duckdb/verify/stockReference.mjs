/**
 * SQL workload parsing and stock DuckDB 1.5.5 reference generation for offline
 * verification comparison.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DUCKDB_VERSION } from "../build.mjs";
import { DEFAULT_PROBE_SQL_PATH } from "../probeRunnerHelpers.mjs";
import { sha256File } from "../toolchainHelpers.mjs";
import { DEFAULT_TOLERANCES } from "./constants.mjs";

/**
 * Splits a marked SQL workload file into named query blocks keyed by each
 * `-- @query <name>` marker. Used by both the stock reference generator and
 * verification tests so the probe and baseline execute identical SQL.
 */
export function parseSqlQueries(sqlText) {
  const marker = "-- @query ";
  const lines = sqlText.split(/\r?\n/);

  const state = lines.reduce(
    (acc, line) => {
      if (line.startsWith(marker)) {
        const nextName = line.slice(marker.length).trim();
        return {
          currentName: nextName,
          blocks: { ...acc.blocks, [nextName]: [] },
        };
      }
      if (acc.currentName) {
        return {
          currentName: acc.currentName,
          blocks: {
            ...acc.blocks,
            [acc.currentName]: [...acc.blocks[acc.currentName], line],
          },
        };
      }
      return acc;
    },
    { currentName: null, blocks: {} },
  );

  return Object.fromEntries(
    Object.entries(state.blocks).map(([name, bodyLines]) => [
      name,
      bodyLines.join("\n").trim(),
    ]),
  );
}

async function _readStockWorkloadOutputs(connection, queries) {
  const versionResult = await connection.runAndReadAll("SELECT version()");
  const jsonResult = await connection.runAndReadAll(queries.json_extract_rows);
  const monthResult = await connection.runAndReadAll(queries.month_counts_ny);
  const transformResult = await connection.runAndReadAll(
    queries.transform_point,
  );
  const crsResult = await connection.runAndReadAll(
    queries.transform_projected_crs,
  );
  const intersectResult = await connection.runAndReadAll(
    queries.polygon_intersects,
  );
  const bufferResult = await connection.runAndReadAll(queries.buffer_area);
  const projMetaResult = await connection.runAndReadAll(queries.proj_metadata);

  const jsonRows = jsonResult.getRows().map((row) => ({
    id: Number(row[0]),
    category: String(row[1]),
    weight: Number(row[2]),
    flag: Boolean(row[3]),
  }));
  const monthBreakdown = monthResult.getRows().map((row) => ({
    month: String(row[0]),
    count: Number(row[1]),
  }));
  const [xRaw, yRaw] = transformResult.getRows()[0];
  const [crsXRaw, crsYRaw] = crsResult.getRows()[0];
  const [overlappingRaw, disjointRaw] = intersectResult.getRows()[0];
  const [projVersionRaw, projCompiledRaw] = projMetaResult.getRows()[0];

  return {
    duckdbVersion: String(versionResult.getRows()[0][0]),
    jsonRows,
    monthCounts: monthBreakdown.map((entry) => entry.count),
    monthBreakdown,
    x: Number(xRaw),
    y: Number(yRaw),
    projectedCrsPoint: { x: Number(crsXRaw), y: Number(crsYRaw) },
    intersects: Boolean(overlappingRaw),
    disjointIntersects: Boolean(disjointRaw),
    bufferArea: Number(bufferResult.getRows()[0][0]),
    projVersion: String(projVersionRaw),
    projCompiledVersion: String(projCompiledRaw),
  };
}

/**
 * Runs the SQL verification workload against stock DuckDB 1.5.5 via
 * `@duckdb/node-api` and returns normalized reference rows for offline
 * comparison. Call before network isolation when regenerating the fixture.
 */
export async function generateStockReference(options = {}) {
  const { sqlPath = DEFAULT_PROBE_SQL_PATH } = options;
  const queries = parseSqlQueries(fs.readFileSync(sqlPath, "utf8"));
  const { DuckDBInstance } = await import("@duckdb/node-api");

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-stock-ref-"));
  const parquetPath = path.join(tempDir, "fixture.parquet");

  try {
    const instance = await DuckDBInstance.create(":memory:");
    const connection = await instance.connect();
    await connection.run("LOAD spatial");
    await connection.run(
      queries.create_parquet_fixture.replaceAll(
        "__PARQUET_PATH__",
        parquetPath,
      ),
    );
    await connection.run(
      queries.load_parquet_fixture.replaceAll("__PARQUET_PATH__", parquetPath),
    );

    const outputs = await _readStockWorkloadOutputs(connection, queries);
    return {
      ...outputs,
      generatedWith: `@duckdb/node-api ${DUCKDB_VERSION}`,
      sqlSha256: sha256File(sqlPath),
      tolerances: { ...DEFAULT_TOLERANCES },
    };
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}
