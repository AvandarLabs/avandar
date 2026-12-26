import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import {
  CONTRAST_FOOTER_TEXT,
  CONTRAST_HEADING_TEXT,
  CONTRAST_LABEL_TEXT,
  CONTRAST_VALUE_TEXT,
} from "./getContrastRowLayout/getContrastRowLayout";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../PairedContrast.schema";
import type {
  ContrastRowLineCounts,
  ContrastTextSpec,
} from "./getContrastRowLayout/getContrastRowLayout";

/** Fitted line counts for every text slot the row layout reserves. */
export type ContrastLineCounts = {
  rows: ContrastRowLineCounts[];
  headingLines: number;
  footerLines: number;
};

type GetLineCountOptions = {
  text: string;
  spec: ContrastTextSpec;
  role: Readonly<ResolvedTypeStyle>;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
};

function _getLineCount({
  text,
  spec,
  role,
  slotId,
  fieldPath,
}: Readonly<GetLineCountOptions>): number {
  const slot = getWrappedSlotFromHint({
    item: "paired-contrast",
    role,
    tokenPath: "text.graphic.data",
    text,
    fontSize: spec.fontSize,
    x: 0,
    y: 0,
    width: spec.width,
    maxLines: spec.maxLines,
    anchor: "middle",
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId, fieldPath },
  });
  const result = getStockTextLayoutFromSlot(slot);
  if (!result.ok) {
    return spec.maxLines;
  }
  return Math.max(1, getTextLinesFromLayout(result.value).length);
}

type CountOptions = {
  input: Readonly<Input>;
  role: Readonly<ResolvedTypeStyle>;
};

function _getRowLineCounts({
  input,
  role,
}: Readonly<CountOptions>): ContrastRowLineCounts[] {
  return input.criteria.map((row, index) => {
    return {
      label: _getLineCount({
        text: row.label,
        spec: CONTRAST_LABEL_TEXT,
        role,
        slotId: `criteria.${index}.label`,
        fieldPath: ["criteria", index, "label"],
      }),
      left: _getLineCount({
        text: row.leftText,
        spec: CONTRAST_VALUE_TEXT,
        role,
        slotId: `criteria.${index}.leftText`,
        fieldPath: ["criteria", index, "leftText"],
      }),
      right: _getLineCount({
        text: row.rightText,
        spec: CONTRAST_VALUE_TEXT,
        role,
        slotId: `criteria.${index}.rightText`,
        fieldPath: ["criteria", index, "rightText"],
      }),
    };
  });
}

function _getHeadingLineCount({ input, role }: Readonly<CountOptions>): number {
  return Math.max(
    ...input.alternatives.map((alternative, index) => {
      return _getLineCount({
        text: alternative.label,
        spec: CONTRAST_HEADING_TEXT,
        role,
        slotId: `alternatives.${index}.label`,
        fieldPath: ["alternatives", index, "label"],
      });
    }),
  );
}

/**
 * Measures how many lines each paired-contrast slot wraps to under the
 * current text role, for `getContrastRowLayout` to place the rows before
 * anything draws. A slot that cannot be measured counts at its line
 * budget, so layout stays conservative and the fit check that owns the
 * failure reports it. For example, the fallback covers glyphs a curated
 * face does not carry.
 */
export function getContrastLineCountsFromInput(
  options: Readonly<CountOptions>,
): ContrastLineCounts {
  return {
    rows: _getRowLineCounts(options),
    headingLines: _getHeadingLineCount(options),
    footerLines: _getLineCount({
      text: options.input.comparisonLabel,
      spec: CONTRAST_FOOTER_TEXT,
      role: options.role,
      slotId: "comparisonLabel",
      fieldPath: ["comparisonLabel"],
    }),
  };
}
