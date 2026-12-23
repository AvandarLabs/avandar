import { Motion } from "../../../../motion";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassroomBoardText } from "../ClassroomBoardText";
import type { Input } from "../ClassroomAccessRearrangement.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  hasBoard: boolean;
  progress: number;
  accent: string;
};
/** The board, outlined more heavily as a large-print adaptation lands. */
export function ClassroomBoard({
  input,
  frame,
  hasBoard,
  progress,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const bounds = { x: 340, y: 100, width: 350, height: 105 };
  const radius = scales.corner(tokens.corner.cell);
  const strokeWidth = scales.stroke(
    Motion.mix({
      t: progress,
      from: tokens.stroke.hairline,
      to: tokens.stroke.emphasis,
    }),
  );
  return (
    <>
      <StockRect
        data-board-adaptation={hasBoard}
        {...bounds}
        rx={radius}
        fill={tokens.color.surface}
        stroke={hasBoard ? accent : tokens.color.line}
        strokeWidth={strokeWidth}
      />
      <ClassroomBoardText
        input={input}
        frame={frame}
        hasBoard={hasBoard}
        container={{
          left: bounds.x,
          top: bounds.y,
          width: bounds.width,
          height: bounds.height,
          radius,
          stroke: strokeWidth / 2,
        }}
      />
    </>
  );
}
