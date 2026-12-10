// Gate for converting stock presets to paint-measured text fit.
//
// Run from apps/ava-video-producer. First on the untouched tree:
//   PRESETS=event-bus,bar-race MODE=baseline node --import tsx \
//     --import ./scripts/yaml/registerYaml.ts \
//     scripts/textFit/comparePaintMeasured/comparePaintMeasured.mts
// Then after converting those presets:
//   PRESETS=event-bus,bar-race node --import tsx \
//     --import ./scripts/yaml/registerYaml.ts \
//     scripts/textFit/comparePaintMeasured/comparePaintMeasured.mts
//
// MODE=baseline records, for every preset, theme and input: the fit verdict
// and its issues, whether drawing throws, the markup hash of every frame
// under the classic theme, and where text sits under the curated themes.
// Inputs are the default input, every fixture, and stress mutations of the
// default input. The default input is also evaluated under stressed copies of
// each theme: tall lines, wide tracking and large type. The default mode
// recomputes all of that, compares it with the record, prints one JSON
// summary line, and exits 1 when a gate fails.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { GateRuntime } from "./GateRuntime.mts";
import { makeGateResultFromRows } from "./makeGateResultFromRows.mts";
import { makeGateRowsFromPreset } from "./makeGateRowsFromPreset.mts";
import type { StockPresetId } from "../../../src/stock/contracts/StockContract.types";
import type { GateResult, GateRow } from "./comparePaintMeasured.types.mts";

const presets = (process.env.PRESETS ?? "").split(",").filter(Boolean);
if (!presets.length) {
  throw new Error("Set PRESETS to a comma separated list of preset ids.");
}
const mode = process.env.MODE ?? "compare";
const recordDir = resolve(
  process.env.RECORD_DIR ?? `${GateRuntime.root}/../../.temp/paint-measured`,
);
mkdirSync(recordDir, { recursive: true });

function _countFailures(result: Readonly<GateResult>): number {
  return (
    result.classicMarkup.length +
    result.classicVerdict.length +
    result.curatedStricter.length +
    result.curatedPositions.length +
    result.drawsFailingInput.length +
    result.throwsOnPassingInput.length
  );
}

/** Records the baseline for a preset, or compares the preset against it. */
function _runPreset(preset: StockPresetId) {
  const baselineFile = `${recordDir}/${preset}.baseline.json`;
  const rows = makeGateRowsFromPreset(preset);
  if (mode === "baseline") {
    writeFileSync(baselineFile, JSON.stringify(rows));
    return { rows: rows.length, recorded: true };
  }
  if (!existsSync(baselineFile)) {
    console.log(`NO BASELINE ${preset}: run MODE=baseline first`);
    return { rows: rows.length, failures: 1 };
  }
  const baseline: GateRow[] = JSON.parse(readFileSync(baselineFile, "utf8"));
  const result = makeGateResultFromRows({ baseline, current: rows });
  writeFileSync(
    `${recordDir}/${preset}.compare.json`,
    JSON.stringify(result, undefined, 1),
  );
  return {
    rows: rows.length,
    failures: _countFailures(result),
    classicMarkup: result.classicMarkup.length,
    classicVerdict: result.classicVerdict.length,
    curatedStricter: result.curatedStricter.length,
    curatedPositions: result.curatedPositions.length,
    drawsFailingInput: result.drawsFailingInput.length,
    throwsOnPassingInput: result.throwsOnPassingInput.length,
    curatedLoosened: result.curatedLoosened.length,
    stressChanged: result.stressChanged.length,
  };
}

const summary = Object.fromEntries(
  presets.map((preset) => {
    if (!(preset in GateRuntime.stockContracts)) {
      console.log(`NO PRESET ${preset}`);
      return [preset, { rows: 0, failures: 1 }];
    }
    return [preset, _runPreset(preset as StockPresetId)];
  }),
);
console.log(JSON.stringify({ mode, summary }));
const hasFailure = Object.values(summary).some((row) => {
  return "failures" in row && (row.failures ?? 0) > 0;
});
if (hasFailure) {
  process.exitCode = 1;
}
