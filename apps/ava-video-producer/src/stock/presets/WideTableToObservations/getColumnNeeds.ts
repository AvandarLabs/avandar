import { prop, propEq } from "@avandar/utils";
import {
  BOX_PAD,
  getSidePad,
  getSignMetrics,
} from "./observationLayout/observationLayout.constants";
import { headingMessages } from "./WideTableToObservations.controls";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ColumnNeed } from "./columnHelpers";
import type { LabelMeasure } from "./makeLabelMeasure";
import type { MeasuredCell } from "./measuredCellHelpers";
import type { ObservationType } from "./observationLayout/observationLayout.types";
import type { Input } from "./WideTableToObservations.schema";

/** What the columns of both tables take to keep every label on one line. */
export type ColumnNeeds = {
  /** The wide table: the subjects, then a column for each measure. */
  table: ColumnNeed[];
  /** The result: subject, measure, value and unit. */
  result: ColumnNeed[];
  /** The widest place number, and what keeps it clear of the words. */
  placeWidth: number;
  /** How wide the word for a missing value is painted. 0 without one. */
  missingWidth: number;
};

/** Between a word and the place number after it. */
const PLACE_GAP = 10;
/** The place of the values among the columns of the result. */
const VALUE_COLUMN = 2;

type WidthMeasure = (
  options: Readonly<{ texts: string[]; fontSize: FitTextSize }>,
) => number;

/** Finds how wide the widest of some labels is, on one line. */
function _makeWidthMeasure(measure: LabelMeasure): WidthMeasure {
  return ({ texts, fontSize }) => {
    return Math.max(
      ...texts.map((text) => {
        return measure({ text, fontSize }).roomWidth;
      }),
    );
  };
}

/** What a missing value takes besides its word: its box and its sign. */
function _getMissingExtras(fontSize: FitTextSize): {
  box: number;
  sign: number;
} {
  const { radius, gap } = getSignMetrics(fontSize);
  return { box: 2 * BOX_PAD, sign: 2 * radius + gap };
}

/** The columns of the result, never narrower than their heads. */
function _getResultNeeds({
  widths,
  getHeadWidth,
}: Readonly<{
  /** Subject, measure, value and unit. */
  widths: readonly number[];
  getHeadWidth: (head: string) => number;
}>): ColumnNeed[] {
  return Object.values(headingMessages).map(({ message }, index) => {
    const headWidth = getHeadWidth(message);
    const width = Math.max(widths[index], headWidth);
    return { width, least: index === VALUE_COLUMN ? width : headWidth };
  });
}

/**
 * Measures how wide the columns have to be. Figures and heads are never
 * broken, so their columns name the least they can do with. The room for
 * dashed boxes, signs and place numbers does not depend on the policy for
 * missing cells or on the guides, so neither of them moves a word.
 */
export function getColumnNeeds({
  input: { subjects, measures },
  cells,
  type: { data: fontSize, side, place },
  measure,
}: Readonly<{
  input: Input;
  cells: readonly MeasuredCell[];
  type: ObservationType;
  measure: LabelMeasure;
}>): ColumnNeeds {
  const getWidest = _makeWidthMeasure(measure);
  const pads = 2 * getSidePad(fontSize);
  const missing = cells.find(propEq("value", undefined));
  const { box, sign } = missing
    ? _getMissingExtras(fontSize)
    : { box: 0, sign: 0 };
  const units = measures.map(prop("unit"));
  const [subject, name, unit, text] = [
    subjects.map(prop("label")),
    measures.map(prop("label")),
    units,
    cells.map(prop("text")),
  ].map((texts) => {
    return getWidest({ texts, fontSize }) + pads;
  });
  const placeWidth =
    getWidest({ texts: cells.map(prop("place")), fontSize: place }) + PLACE_GAP;
  const value = text + box;
  const cell = value + placeWidth + sign;
  const sideUnit = getWidest({ texts: units, fontSize: side }) + pads;
  const measureColumn = { width: Math.max(name, sideUnit, cell), least: cell };
  return {
    // The schema asks for exactly two measures.
    table: [{ width: subject }, measureColumn, measureColumn],
    result: _getResultNeeds({
      widths: [subject, name, value, unit],
      getHeadWidth: (head) => {
        return getWidest({ texts: [head], fontSize: side }) + pads;
      },
    }),
    placeWidth,
    missingWidth: missing ? measure({ text: missing.text, fontSize }).width : 0,
  };
}
