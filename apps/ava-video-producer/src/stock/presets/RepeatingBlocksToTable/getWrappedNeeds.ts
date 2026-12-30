import { prop } from "@avandar/utils";
import { getCellFromFieldId } from "./getCellFromFieldId";
import { getTypeMetrics, LINE } from "./layout/layout.constants";
import {
  BOX_PAD,
  CARD_PAD,
  getWrappedColumnWidth,
  LINES_PAD,
  NAME_WIDTH,
  SECTION_WIDTH,
} from "./wrappedLayout.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { LabelMeasure, MeasuredLabel } from "./makeLabelMeasure";
import type { Input } from "./RepeatingBlocksToTable.schema";

type NeedsOptions = {
  input: Input;
  fontSize: FitTextSize;
  measure: LabelMeasure;
};

/** What the words need at one type size. */
export type WrappedNeeds = {
  /** Whether no word is broken anywhere. */
  isWhole: boolean;
  /** The room a number takes before a name. 0 without numbers. */
  ordinalWidth: number;
  /** The height of the heads and of a row, around their longest words. */
  headHeight: number;
  rowHeight: number;
  /** The height of a field's name and what a section says about it. */
  fieldHeight: number;
  /** Whether what is said about a field stands under the field's name. */
  isStacked: boolean;
  /** How wide the name of each field is in a section. */
  labelWidths: number[];
};

/** All words of the graphic, measured in the columns they stand in. */
type WrappedLabels = {
  ordinalWidth: number;
  labelWidths: number[];
  heads: MeasuredLabel[];
  /** The words on the cards of the rows: names and values. */
  cards: MeasuredLabel[];
  /** What the sections say, on one line and wrapped in their column. */
  lines: MeasuredLabel[];
  said: MeasuredLabel[];
};

/** A label that the theme cannot set. */
const UNKNOWN: MeasuredLabel = {
  width: Infinity,
  roomWidth: Infinity,
  numLines: 1,
  isWhole: false,
};

/** The height of a card around the longest of its labels. */
function _getCardHeight({
  labels,
  fontSize,
}: Readonly<{ labels: MeasuredLabel[]; fontSize: FitTextSize }>): number {
  const numLines = Math.max(...labels.map(prop("numLines")));
  return (
    (numLines - 1) * LINE * fontSize + fontSize + 2 * (BOX_PAD + LINES_PAD)
  );
}

function _measureLabels({
  input,
  fontSize,
  measure,
}: Readonly<NeedsOptions>): WrappedLabels {
  const { blocks, fields, showBlockNumbers } = input;
  const getLabels = ({
    texts,
    width,
  }: Readonly<{ texts: string[]; width?: number }>): MeasuredLabel[] => {
    return texts.map((text) => {
      return measure({ text, fontSize, width }) ?? UNKNOWN;
    });
  };
  const values = blocks.flatMap((_, blockIndex) => {
    return fields.map(({ id }) => {
      return getCellFromFieldId({ input, blockIndex, fieldId: id }).text;
    });
  });
  const labels = fields.map(prop("label"));
  const [ordinal] = getLabels({ texts: [String(blocks.length)] });
  const ordinalWidth = showBlockNumbers
    ? ordinal.width + getTypeMetrics(fontSize).gap
    : 0;
  const cellWidth = getWrappedColumnWidth(input) - 2 * CARD_PAD;
  const nameWidth = NAME_WIDTH - 2 * CARD_PAD - ordinalWidth;
  const names = blocks.map(prop("heading"));
  return {
    ordinalWidth,
    labelWidths: getLabels({
      texts: labels.map((label) => {
        return `${label}:`;
      }),
    }).map(prop("width")),
    heads: getLabels({ texts: labels, width: cellWidth }),
    cards: [
      ...getLabels({ texts: values, width: cellWidth }),
      ...getLabels({ texts: names, width: nameWidth }),
    ],
    lines: getLabels({ texts: values }),
    said: getLabels({ texts: values, width: SECTION_WIDTH }),
  };
}

/** Measures what all words need when the long ones take several lines. */
export function getWrappedNeeds(options: Readonly<NeedsOptions>): WrappedNeeds {
  const { fontSize } = options;
  const { half, gap } = getTypeMetrics(fontSize);
  const labels = _measureLabels(options);
  const { ordinalWidth, labelWidths, heads, cards, lines, said } = labels;
  const isStacked = lines.some(({ roomWidth }, index) => {
    const labelWidth = labelWidths[index % labelWidths.length];
    return labelWidth + gap + 2 * BOX_PAD + roomWidth > SECTION_WIDTH;
  });
  const mostSaid = Math.max(...said.map(prop("numLines")));
  return {
    isWhole: [...heads, ...cards, ...said].every(prop("isWhole")),
    ordinalWidth,
    headHeight: _getCardHeight({ labels: heads, fontSize }),
    rowHeight: _getCardHeight({ labels: cards, fontSize }),
    fieldHeight: isStacked
      ? fontSize + 3 + (mostSaid - 1) * LINE * fontSize + 2 * half
      : 2 * half + 4,
    isStacked,
    labelWidths,
  };
}
