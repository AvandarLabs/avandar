import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { MeasuredSvgTextFit } from "../../../graphics-common/MeasuredSvgText";
import type { ReactNode } from "react";

/** The type step of a count, and the largest one there is room for. */
const STEP = "4xl";
const LARGEST = 25.5;

/** How far figures reach over their baseline, by type size. */
const FIGURE_RISE = 0.72;

type Props = {
  count: number;
  x: number;
  /** The height that the figures are in the middle of. */
  middle: number;
  anchor: "start" | "end";
  color: string;
  fit: MeasuredSvgTextFit;
  /** The `data-*` name and value that tell what is counted. */
  data: Record<`data-${string}`, string | number>;
};

/** How many credits are in one place right now. */
export function FundingCount({
  count,
  x,
  middle,
  anchor,
  color,
  fit,
  data,
}: Readonly<Props>): ReactNode {
  const { fontFamily, fontWeight } =
    GraphicThemeHooks.useGraphicTokens().text.graphic.value;
  const fontSize = Math.min(
    LARGEST,
    GraphicThemeHooks.useGraphicFontSize(STEP),
  );
  return (
    <MeasuredSvgText role="value" fit={fit}>
      <text
        {...data}
        x={x}
        y={middle + (FIGURE_RISE * fontSize) / 2}
        textAnchor={anchor}
        fill={color}
        fontSize={fontSize}
        fontFamily={fontFamily}
        fontWeight={fontWeight}
      >
        {count}
      </text>
    </MeasuredSvgText>
  );
}
