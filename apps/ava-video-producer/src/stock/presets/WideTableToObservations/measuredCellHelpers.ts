import { propEq } from "@avandar/utils";
import { getCellTurn } from "./observationCues";
import { missingMessage } from "./WideTableToObservations.controls";
import type { Turn } from "./observationCues";
import type { Input } from "./WideTableToObservations.schema";

/** One measurement: a cell of the wide table and the row it becomes. */
export type MeasuredCell = {
  /** The places of its subject and its measure, which no two cells share. */
  key: string;
  subjectIndex: number;
  measureIndex: number;
  /** Undefined when it is missing. Zero is a value like any other. */
  value: number | undefined;
  /** What the cell and its row say: the value, or that it is missing. */
  text: string;
  /** Where the value stands in the input. */
  fieldPath: Array<string | number>;
  /** Its place number, for example `2/1`. */
  place: string;
  turn: Turn;
  /** Whether it is missing and gets no row. */
  isOmitted: boolean;
  /** Its place among the rows. Left out cells do not take one. */
  rowIndex: number;
};

type CellWithoutRow = Omit<MeasuredCell, "rowIndex">;

function _getCell({
  input,
  subjectIndex,
  measureIndex,
}: Readonly<{
  input: Input;
  subjectIndex: number;
  measureIndex: number;
}>): CellWithoutRow {
  const { subjects, measures, missingPolicy } = input;
  const { values } = subjects[subjectIndex];
  // The schema makes sure that every subject has one value for each measure.
  const valueIndex = values.findIndex(
    propEq("measureId", measures[measureIndex].id),
  );
  const value = values[valueIndex].value ?? undefined;
  return {
    key: `${subjectIndex}:${measureIndex}`,
    subjectIndex,
    measureIndex,
    value,
    text: value === undefined ? missingMessage.message : String(value),
    fieldPath: ["subjects", subjectIndex, "values", valueIndex, "value"],
    place: `${subjectIndex + 1}/${measureIndex + 1}`,
    turn: getCellTurn(measureIndex * subjects.length + subjectIndex),
    isOmitted: value === undefined && missingPolicy === "omit-with-ledger",
  };
}

/**
 * All cells of the wide table in the order they become rows: measure by
 * measure, and in each one subject by subject. A value finds its measure by
 * ID, so the order of a subject's values does not matter.
 */
export function getMeasuredCells(input: Readonly<Input>): MeasuredCell[] {
  const cells = input.measures.flatMap((_measure, measureIndex) => {
    return input.subjects.map((_subject, subjectIndex) => {
      return _getCell({ input, subjectIndex, measureIndex });
    });
  });
  return cells.map((cell, index) => {
    const rowIndex = cells.slice(0, index).filter(({ isOmitted }) => {
      return !isOmitted;
    }).length;
    return { ...cell, rowIndex };
  });
}

/** What has become of the missing cells. */
export type MissingTally = { kept: number; omitted: number };

/** The missing cells that had their turn by a frame: kept, or left out. */
export function getMissingTally({
  cells,
  frame,
}: Readonly<{
  cells: readonly MeasuredCell[];
  frame: number;
}>): MissingTally {
  const missing = cells.filter(({ value, turn }) => {
    return value === undefined && frame >= turn.from;
  });
  const omitted = missing.filter(({ isOmitted }) => {
    return isOmitted;
  }).length;
  return { kept: missing.length - omitted, omitted };
}
