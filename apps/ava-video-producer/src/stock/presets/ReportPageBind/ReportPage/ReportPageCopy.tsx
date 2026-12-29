import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PAPER_INSET,
  PAPER_WIDTH,
  REPORT_COPY,
} from "../reportScene/reportScene.constants";
import { ReportText } from "../ReportText";
import type { Input } from "../ReportPageBind.schema";
import type { ReportLayout } from "../reportScene/getReportLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  section: Input["sections"][number];
  index: number;
  layout: ReportLayout;
};

/** Left edge of a page's copy, clear of its accent line. */
const COPY_LEFT = 20;

/** The section's heading and body, set once for every place the page goes. */
export function ReportPageCopy({
  section,
  index,
  layout,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const page = layout.pages[index];
  const shared = {
    lineHeight: layout.lineHeight,
    // The loose paper is the narrower one, so copy that fits it always fits.
    paper: {
      left: -PAPER_INSET.x,
      top: -PAPER_INSET.y,
      width: PAPER_WIDTH.loose,
      height: layout.pageHeight,
      radius: scales.corner(tokens.corner.chip),
    },
    offset: page.bound,
    x: COPY_LEFT,
  };
  return (
    <>
      <ReportText
        {...shared}
        {...REPORT_COPY.heading}
        text={section.heading}
        fieldPath={["sections", index, "heading"]}
        y={page.headingBaseline}
      />
      <ReportText
        {...shared}
        {...REPORT_COPY.body}
        text={section.body}
        fieldPath={["sections", index, "body"]}
        y={page.bodyBaseline}
        color={tokens.color.textMuted}
      />
    </>
  );
}
