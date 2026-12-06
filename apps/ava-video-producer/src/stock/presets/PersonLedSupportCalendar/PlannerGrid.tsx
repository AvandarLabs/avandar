import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PlannerColumns } from "./PlannerColumns";
import { PlannerTimeBands } from "./PlannerTimeBands";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Fixed tabletop grid keeps all authored commitments in discrete cells. */
export function PlannerGrid({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const board = { x: 180, y: 110, width: 620, height: 355 };
  const radius = scales.corner(tokens.corner.panel);
  return (
    <g>
      <StockRect
        {...board}
        rx={radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <PlannerColumns
        input={input}
        board={{
          left: board.x,
          top: board.y,
          width: board.width,
          height: board.height,
          radius,
          stroke: 0.5,
        }}
      />
      <PlannerTimeBands input={input} />
    </g>
  );
}
