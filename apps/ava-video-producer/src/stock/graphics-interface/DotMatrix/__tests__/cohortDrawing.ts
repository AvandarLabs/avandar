import {
  BUILT_IN_THEMES,
  readStock,
  type StockDrawing,
} from "../../../graphics-data/DataPipeline/__tests__/stockDrawing";
import {
  DOT_MATRIX_DEFAULT_INPUT,
  dotMatrixChangedInput,
  dotMatrixDenseInput,
} from "../../../presets/DotMatrix/DotMatrix.fixtures";
import type { DotMatrixInput } from "../../../presets/DotMatrix/DotMatrix.schema";

/** A cohort of selected and other examples. */
export function makeCohortInput({
  selected,
  other,
}: Readonly<{ selected: number; other: number }>): DotMatrixInput {
  return {
    ...DOT_MATRIX_DEFAULT_INPUT,
    groups: [
      { label: "needed now", value: selected, selected: true },
      { label: "other work", value: other, selected: false },
    ],
  };
}

/** Cohorts of every kind with the count each one ends on. */
export const COHORTS: ReadonlyArray<readonly [string, DotMatrixInput, number]> =
  [
    ["default", DOT_MATRIX_DEFAULT_INPUT, 64],
    ["dense", dotMatrixDenseInput, 50],
    ["changed", dotMatrixChangedInput, 3],
    ["none of 40", makeCohortInput({ selected: 0, other: 40 }), 0],
    ["all of 100", makeCohortInput({ selected: 100, other: 0 }), 100],
    ["one of one", makeCohortInput({ selected: 1, other: 0 }), 1],
    ["32 of 100", makeCohortInput({ selected: 32, other: 68 }), 32],
  ];

/** Draws and reads one frame of the preset. */
export function readCohort({
  frame,
  input = DOT_MATRIX_DEFAULT_INPUT,
  extreme = BUILT_IN_THEMES[0],
}: Readonly<{
  frame: number;
  input?: DotMatrixInput;
  extreme?: (typeof BUILT_IN_THEMES)[number];
}>): StockDrawing {
  return readStock({
    request: { preset: "dot-matrix", input },
    frame,
    extreme,
  });
}

/** Every visible text, top to bottom as it is painted. */
export function getVisibleTexts(drawing: Readonly<StockDrawing>): string[] {
  return drawing
    .all("text")
    .filter((text) => {
      return drawing.opacity(text) > 0;
    })
    .map((text) => {
      return text.textContent ?? "";
    });
}

/** The count on screen, or undefined while its place is bare. */
export function getPaintedCount(
  drawing: Readonly<StockDrawing>,
): number | undefined {
  const count = getVisibleTexts(drawing).find((text) => {
    return /^-?\d+$/u.test(text);
  });
  return count === undefined ? undefined : Number(count);
}

/** Indices of the dots painted solid. */
export function getFilledDots(drawing: Readonly<StockDrawing>): number[] {
  return drawing.all("[data-cohort-dot]").flatMap((dot, index) => {
    const disc = dot.querySelector("circle")!;
    return disc.getAttribute("fill-opacity") === null ? [index] : [];
  });
}
