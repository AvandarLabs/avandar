import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { REPORT_COPY } from "./reportScene.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../ReportPageBind.schema";

/** Lines each wrapping text of a report takes, in source order. */
export type ReportLineCounts = {
  title: number;
  sections: Array<{ heading: number; body: number }>;
};

function _getNumLines({
  text,
  copy,
  role,
}: Readonly<{
  text: string;
  copy: (typeof REPORT_COPY)[keyof typeof REPORT_COPY];
  role: ResolvedTypeStyle;
}>): number {
  const measured = getStockTextLayoutFromSlot(
    getWrappedSlotFromHint({
      ...copy,
      text,
      role,
      item: "report-page-bind",
      tokenPath: "text.graphic.data",
      x: 0,
      y: 0,
      normalizeWhitespace: true,
      breakLongWords: true,
    }),
  );
  // Text no font can draw is reported where it paints, not here.
  return measured.ok
    ? Math.max(1, getTextLinesFromLayout(measured.value).length)
    : 1;
}

/**
 * Measures how many lines the title, headings and bodies wrap to in the
 * theme's type. `getReportLayoutFromInput` makes room for them.
 */
export function getReportLineCountsFromInput({
  input,
  role,
}: Readonly<{ input: Input; role: ResolvedTypeStyle }>): ReportLineCounts {
  return {
    title: _getNumLines({
      text: input.reportTitle,
      copy: REPORT_COPY.title,
      role,
    }),
    sections: input.sections.map(({ heading, body }) => {
      return {
        heading: _getNumLines({
          text: heading,
          copy: REPORT_COPY.heading,
          role,
        }),
        body: _getNumLines({ text: body, copy: REPORT_COPY.body, role }),
      };
    }),
  };
}
