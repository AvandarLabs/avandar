import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPageRoomBottom } from "../reportScene/getPageRoomBottom";
import {
  INK,
  NUMBER_SLOT_WIDTH,
  PAPER_INSET,
  PAPER_WIDTH,
} from "../reportScene/reportScene.constants";
import type { ReportLayout } from "../reportScene/getReportLayoutFromInput";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  index: number;
  layout: ReportLayout;
  opacity: number;
  accent: string;
};

/** Right edge of the column beside the copy, at the bound paper's margin. */
const NUMBER_RIGHT = PAPER_WIDTH.bound - PAPER_INSET.x * 2;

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
      height: PAPER_INSET.y + getPageRoomBottom(pageHeight),
    },
  };
}

/**
 * A bound page's number. It sits on the heading's baseline, and one too tall
 * for that row grows down the empty column beside the copy.
 */
export function ReportPageNumber({
  index,
  layout,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const { fontFamily, fontWeight } =
    GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { numberSize, pageHeight, pages } = layout;
  const { headingBaseline, bound } = pages[index];
  return (
    <MeasuredSvgText
      role="data"
      fit={_getNumberFit({ index, pageHeight })}
      offset={bound}
      nativePresentation={{ opacity }}
    >
      <text
        data-page-number={index + 1}
        x={NUMBER_RIGHT}
        y={Math.max(headingBaseline, numberSize * INK.above)}
        fill={accent}
        fontFamily={fontFamily}
        fontWeight={fontWeight}
        fontSize={numberSize}
        textAnchor="end"
        opacity={opacity}
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}
