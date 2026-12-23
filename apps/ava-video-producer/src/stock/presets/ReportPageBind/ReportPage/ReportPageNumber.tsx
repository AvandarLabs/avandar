import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CLEARANCE,
  INK,
  PAPER_INSET,
  PAPER_WIDTH,
} from "../reportScene/reportScene.constants";
import type { ReportPageLayout } from "../reportScene/getReportLayoutFromInput";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  index: number;
  page: ReportPageLayout;
  pageHeight: number;
  opacity: number;
  accent: string;
};

/** Column beside the copy, up to the bound paper's right margin. */
const NUMBER_RIGHT = PAPER_WIDTH.bound - PAPER_INSET.x * 2;
const NUMBER_SLOT_WIDTH = 43;
/** Widest digit of any theme's font, as a share of its size. */
const DIGIT_WIDTH = 0.75;

/** The strip a lip or the next page covers is as deep as the top inset. */
function _getSlotHeight(pageHeight: number): number {
  return pageHeight - PAPER_INSET.y * 2 - CLEARANCE;
}

/** The number's own column of one page, for the text fit report. */
function _getNumberFit({
  index,
  pageHeight,
}: Readonly<{ index: number; pageHeight: number }>): ComponentProps<
  typeof MeasuredSvgText
>["fit"] {
  return {
    slotId: `sections.${index}.pageNumber`,
    fieldPath: ["showPageNumbers"],
    bounds: {
      x: NUMBER_RIGHT - NUMBER_SLOT_WIDTH,
      y: -PAPER_INSET.y,
      width: NUMBER_SLOT_WIDTH + PAPER_INSET.x / 2,
      height: PAPER_INSET.y + _getSlotHeight(pageHeight),
    },
  };
}

/**
 * A bound page's number. It sits on the heading's baseline, and one too tall
 * for that row grows down the empty column beside the copy.
 */
export function ReportPageNumber({
  index,
  page,
  pageHeight,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const { fontFamily, fontWeight, fontSize } =
    GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const size = Math.min(
    fontSize,
    NUMBER_SLOT_WIDTH / DIGIT_WIDTH,
    _getSlotHeight(pageHeight) / (INK.above + INK.below),
  );
  return (
    <MeasuredSvgText
      role="data"
      fit={_getNumberFit({ index, pageHeight })}
      offset={page.bound}
      nativePresentation={{ opacity }}
    >
      <text
        data-page-number={index + 1}
        x={NUMBER_RIGHT}
        y={Math.max(page.headingBaseline, size * INK.above)}
        fill={accent}
        fontFamily={fontFamily}
        fontWeight={fontWeight}
        fontSize={size}
        textAnchor="end"
        opacity={opacity}
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}
