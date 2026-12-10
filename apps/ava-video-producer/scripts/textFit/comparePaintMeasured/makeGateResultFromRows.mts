import { NO_STRESS } from "./makeGateRowsFromPreset.mts";
import type { GateResult, GateRow } from "./comparePaintMeasured.types.mts";

type RowCheckOptions = {
  result: GateResult;
  baselineRow: Readonly<GateRow>;
  currentRow: Readonly<GateRow>;
};

function _isSameList(
  options: Readonly<{ left: readonly string[]; right: readonly string[] }>,
): boolean {
  const { left, right } = options;
  return left.length === right.length && left.join() === right.join();
}

/** Adds one row's verdict change, if any, to the list it belongs in. */
function _addVerdictChange(options: Readonly<RowCheckOptions>): void {
  const { result, baselineRow, currentRow } = options;
  const isComparable = !(baselineRow.isInvalid && currentRow.isInvalid);
  if (!isComparable || baselineRow.isOk === currentRow.isOk) {
    return;
  }
  if (currentRow.themeId === "classic") {
    result.classicVerdict.push(currentRow.key);
    return;
  }
  if (currentRow.stressId !== NO_STRESS) {
    result.stressChanged.push({
      key: currentRow.key,
      before: baselineRow.issues,
      after: currentRow.issues,
    });
    return;
  }
  if (baselineRow.isOk) {
    result.curatedStricter.push(currentRow.key);
    return;
  }
  result.curatedLoosened.push({
    key: currentRow.key,
    baselineIssues: baselineRow.issues,
  });
}

/** Adds one row's markup, position and drawing failures to the result. */
function _addDrawingFailures(options: Readonly<RowCheckOptions>): void {
  const { result, baselineRow, currentRow } = options;
  const isClassic = currentRow.themeId === "classic";
  if (
    isClassic &&
    !_isSameList({
      left: baselineRow.frameHashes,
      right: currentRow.frameHashes,
    })
  ) {
    result.classicMarkup.push(currentRow.key);
  }
  const hasBothDrawn = !baselineRow.hasDrawThrown && !currentRow.hasDrawThrown;
  if (
    hasBothDrawn &&
    !_isSameList({
      left: baselineRow.textPositions,
      right: currentRow.textPositions,
    })
  ) {
    result.curatedPositions.push(currentRow.key);
  }
  if (!currentRow.isInvalid && !currentRow.isOk && !currentRow.hasDrawThrown) {
    result.drawsFailingInput.push(currentRow.key);
  }
  if (currentRow.isOk && currentRow.hasDrawThrown) {
    result.throwsOnPassingInput.push(currentRow.key);
  }
}

/**
 * Compares the rows computed now with the recorded baseline rows, matched by
 * key, and lists each row that breaks a gate or changed its verdict. A
 * baseline row with no current row counts as a classic verdict change.
 * Called by the `comparePaintMeasured` script outside `MODE=baseline`.
 */
export function makeGateResultFromRows(
  options: Readonly<{
    baseline: readonly GateRow[];
    current: readonly GateRow[];
  }>,
): GateResult {
  const { baseline, current } = options;
  const result: GateResult = {
    classicMarkup: [],
    classicVerdict: [],
    curatedStricter: [],
    curatedPositions: [],
    drawsFailingInput: [],
    throwsOnPassingInput: [],
    curatedLoosened: [],
    stressChanged: [],
  };
  const currentByKey = new Map(
    current.map((row) => {
      return [row.key, row] as const;
    }),
  );
  baseline.forEach((baselineRow) => {
    const currentRow = currentByKey.get(baselineRow.key);
    if (!currentRow) {
      result.classicVerdict.push(`${baselineRow.key} (missing now)`);
      return;
    }
    _addVerdictChange({ result, baselineRow, currentRow });
    _addDrawingFailures({ result, baselineRow, currentRow });
  });
  return result;
}
