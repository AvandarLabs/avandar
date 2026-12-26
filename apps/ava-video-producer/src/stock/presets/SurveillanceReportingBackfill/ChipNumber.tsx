import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { MeasuredSvgTextFit } from "../../graphics-common/MeasuredSvgText";
import type { Point } from "./backfillScene/dayColumnHelpers";
import type { ReactNode } from "react";

type Props = Point & {
  number: number;
  /** The slot of the number, with the box that it has to stay in. */
  fit: MeasuredSvgTextFit;
};

/** The largest type in which two figures fit a chip. */
const LARGEST_TYPE = 12.5;
/** From a baseline to the middle of figures, as a share of the type size. */
const FIGURE_MIDDLE = 0.36;

/** The number of a report, around the middle of its chip. */
export function ChipNumber({ x, y, number, fit }: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("3xs");
  const fontSize = Math.min(themeSize, LARGEST_TYPE);
  const ink = useCardInk("surface") ?? data.color;
  return (
    <MeasuredSvgText role="data" fit={fit}>
      <text
        x={x}
        y={y + FIGURE_MIDDLE * fontSize}
        fontFamily={data.fontFamily}
        fontWeight={data.fontWeight}
        fontSize={fontSize}
        fill={ink}
        textAnchor="middle"
      >
        {number}
      </text>
    </MeasuredSvgText>
  );
}
