import { NO_STRESS } from "./makeGateRowsFromPreset.mts";
import type { GateResult, GateRow } from "./comparePaintMeasured.types.mts";

type RowCheckOptions = {
  result: GateResult;
  before: Readonly<GateRow>;
  after: Readonly<GateRow>;
};

function _isSameList(
  options: Readonly<{ left: readonly string[]; right: readonly string[] }>,
): boolean {
  const { left, right } = options;
  return left.length === right.length && left.join() === right.join();
}

/** Adds one row's verdict change, if any, to the list it belongs in. */
function _checkVerdict(options: Readonly<RowCheckOptions>): void {
  const { result, before, after } = options;
  const isComparable = !(before.isInvalid && after.isInvalid);
  if (!isComparable || before.isOk === after.isOk) {
    return;
  }
  if (after.themeId === "classic") {
    result.classicVerdict.push(after.key);
    return;
  }
  if (after.stressId !== NO_STRESS) {
    result.stressChanged.push({
      key: after.key,
      before: before.issues,
      after: after.issues,
    });
    return;
  }
  if (before.isOk) {
    result.curatedStricter.push(after.key);
    return;
  }
  result.curatedLoosened.push({
    key: after.key,
    baselineIssues: before.issues,
  });
}

/** Adds one row's markup, position and drawing failures to the result. */
function _checkDrawing(options: Readonly<RowCheckOptions>): void {
  const { result, before, after } = options;
  const isClassic = after.themeId === "classic";
  if (
    isClassic &&
    !_isSameList({ left: before.frameHashes, right: after.frameHashes })
  ) {
    result.classicMarkup.push(after.key);
  }
  const hasBothDrawn = !before.hasDrawThrown && !after.hasDrawThrown;
  if (
    hasBothDrawn &&
    !_isSameList({ left: before.textPositions, right: after.textPositions })
  ) {
    result.curatedPositions.push(after.key);
  }
  if (!after.isInvalid && !after.isOk && !after.hasDrawThrown) {
    result.drawsFailingInput.push(after.key);
  }
  if (after.isOk && after.hasDrawThrown) {
    result.throwsOnPassingInput.push(after.key);
  }
}

/**
 * Compares the rows computed now with the recorded baseline rows, matched by
 * key, and lists each row that breaks a gate or changed its verdict. A
 * baseline row with no current row counts as a classic verdict change.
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
  baseline.forEach((before) => {
    const after = currentByKey.get(before.key);
    if (!after) {
      result.classicVerdict.push(`${before.key} (missing now)`);
      return;
    }
    _checkVerdict({ result, before, after });
    _checkDrawing({ result, before, after });
  });
  return result;
}
