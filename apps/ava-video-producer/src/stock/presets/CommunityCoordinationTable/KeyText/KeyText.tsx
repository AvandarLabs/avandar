import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StagePoint } from "../coordinationPlan/coordinationPlan.types";
import type { ReactNode } from "react";

type Props = {
  /** The one letter or number. */
  children: string;

  /** The point the letter or number is centered on. */
  middle: StagePoint;

  /** The largest size that stays inside the shape around it. */
  cap: number;
  color: string;

  /** The shape around it, which it has to stay inside of. */
  frame: Readonly<{
    x: number;
    y: number;
    width: number;
    height: number;
    radius: number;
    line: number;
  }>;

  /** The data attribute that says what it is for. */
  part: `data-${string}`;

  /** Names it for text fit messages. */
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
};

/** How far the baseline is under the middle, for the size of the text. */
const BASELINE_SHARE = 1 / 3;

/** The letter of a place or the number of a team, inside its shape. */
export function KeyText({
  children,
  middle,
  cap,
  color,
  frame: { x, y, width, height, radius, line },
  part,
  slotId,
  fieldPath,
}: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { fontFamily, fontWeight } = data;
  const size = Math.min(data.fontSize, cap);
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        slotId,
        fieldPath,
        container: { left: x, top: y, width, height, radius, stroke: line / 2 },
      }}
    >
      <text
        {...{ [part]: true, fontFamily, fontWeight }}
        x={middle.x}
        y={middle.y + size * BASELINE_SHARE}
        fontSize={size}
        textAnchor="middle"
        fill={color}
      >
        {children}
      </text>
    </MeasuredSvgText>
  );
}
