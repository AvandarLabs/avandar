import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { getStockRequestTextFitReport } from "../../src/showcase/textFit/getStockRequestTextFitReport";
import type { StockRequest } from "../../src/stock/contracts/StockContract.types";

const appRoot = path.resolve(fileURLToPath(import.meta.url), "../../..");

/** Each entry point that validates or exports, and the call it makes. */
const ENTRY_POINTS = [
  ["scripts/video/validate.ts", "getStoryboardTextFitReport"],
  ["scripts/MotionRequests/MotionRequests.ts", "getStockRequestTextFitReport"],
  ["scripts/motion/renderMotionRequests.ts", "getStockRequestTextFitReport"],
  ["scripts/showcase/server/handleApiRequest.ts", "getFilmTextFitReport"],
  ["scripts/showcase/renderFilm.ts", "getFilmTextFitReport"],
] as const;

test("a report states the frame coverage it was computed with", () => {
  const request = {
    preset: "metric-counter",
    schemaVersion: 1,
  } as StockRequest;
  assert.equal(
    getStockRequestTextFitReport({ request }).frameCoverage,
    "sampled",
  );
  assert.equal(
    getStockRequestTextFitReport({ request, frameCoverage: "all" })
      .frameCoverage,
    "all",
  );
});

test("every validate and export entry point asks for every frame", () => {
  ENTRY_POINTS.forEach(([file, call]) => {
    const source = readFileSync(path.join(appRoot, file), "utf8");
    const callAt = source.indexOf(`${call}({`);
    assert.notEqual(callAt, -1, `${file} calls ${call}`);
    const callEnd = source.indexOf("})", callAt);
    assert.match(
      source.slice(callAt, callEnd),
      /frameCoverage: "all"/,
      `${file} passes frameCoverage: "all" to ${call}`,
    );
  });
});
