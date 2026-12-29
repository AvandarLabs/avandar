import { prop } from "@avandar/utils";
import { getCellFromFieldId } from "./getCellFromFieldId";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { LabelSpan } from "./layout/layout.types";
import type { LabelMeasure } from "./makeLabelMeasure";
import type { Input } from "./RepeatingBlocksToTable.schema";

/** What a layout is made from at one type size. */
export type TravelingOptions = {
  input: Input;
  fontSize: FitTextSize;
  /** The size of the section's name on a value that is on its way. */
  tagSize: FitTextSize;
  measure: LabelMeasure;
};

/** How wide the words of the graphic are, each on one line. */
export type TravelingWidths = {
  ordinal: number;
  fields: LabelSpan[];
  blocks: Array<{
    heading: LabelSpan;
    tag: LabelSpan;
    values: Array<LabelSpan & { isMissing: boolean }>;
  }>;
};

/** A label that the theme cannot set. */
const UNKNOWN: LabelSpan = { width: Infinity, roomWidth: Infinity };

/** Measures all words, or returns undefined if one cannot be set. */
export function measureTravelingWidths({
  input,
  fontSize,
  tagSize,
  measure,
}: Readonly<TravelingOptions>): TravelingWidths | undefined {
  const getSpan = (text: string): LabelSpan => {
    return measure({ text, fontSize }) ?? UNKNOWN;
  };
  const widths = {
    ordinal: input.showBlockNumbers
      ? Math.max(
          ...input.blocks.map((_, index) => {
            return getSpan(String(index + 1)).width;
          }),
        )
      : 0,
    fields: input.fields.map(({ label }) => {
      return getSpan(`${label}:`);
    }),
    blocks: input.blocks.map(({ heading }, blockIndex) => {
      return {
        heading: getSpan(heading),
        tag: measure({ text: heading, fontSize: tagSize }) ?? UNKNOWN,
        values: input.fields.map(({ id }) => {
          const cell = getCellFromFieldId({ input, blockIndex, fieldId: id });
          return { ...getSpan(cell.text), isMissing: cell.isMissing };
        }),
      };
    }),
  };
  const isKnown = [
    widths.ordinal,
    ...widths.fields.map(prop("width")),
    ...widths.blocks.flatMap(({ heading, tag, values }) => {
      return [heading, tag, ...values].map(prop("width"));
    }),
  ].every(Number.isFinite);
  return isKnown ? widths : undefined;
}
