import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  numCrates: number;
  slotId: string;
  /** The middle of the digit. */
  x: number;
  /** Where the digit's place is: standing on a line, or hanging under one. */
  y: { baseline: number } | { top: number };
  /** Names the legend entry a tally belongs to. */
  tally?: string;
};

/** The largest digit that fits between two rows of the legend. */
const LARGEST_SIZE = 27;
/** The height of a digit as a share of its type size, in every font here. */
const DIGIT_HEIGHT = 0.73;

/** One counted number in the legend, in the theme's type for values. */
export function CustodyCount({
  numCrates,
  slotId,
  x,
  y,
  tally,
}: Readonly<Props>): ReactNode {
  const { value } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const fontSize = Math.min(value.fontSize, LARGEST_SIZE);
  return (
    <MeasuredSvgText role="value" fit={{ slotId, fieldPath: ["crates"] }}>
      <text
        data-fact-total={tally}
        x={x}
        y={"top" in y ? y.top + DIGIT_HEIGHT * fontSize : y.baseline}
        fill={value.color}
        fontFamily={value.fontFamily}
        fontWeight={value.fontWeight}
        fontSize={fontSize}
        textAnchor="middle"
      >
        {numCrates}
      </text>
    </MeasuredSvgText>
  );
}
