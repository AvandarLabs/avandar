import { Motion } from "../../../motion";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DashboardCheckedLabel } from "./DashboardCheckedLabel";
import type { Input } from "./DashboardSlotAssembly.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
};
/** Shared context settles after panels dock, preserving all supplied copy. */
export function DashboardContext({ input, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g>
      <DashboardCheckedLabel slotId="boardTitle" />
      {input.scopeLabel ? (
        <g
          opacity={Motion.ramp({
            frame,
            at: 112,
            dur: motion.hero,
            easing: motion.reveal.easing,
          })}
        >
          <StockRect
            x={24}
            y={80}
            width={912}
            height={28}
            rx={scales.corner(tokens.corner.chip)}
            fill={tokens.color.elevated}
          />
          <DashboardCheckedLabel
            slotId="scopeLabel"
            color={tokens.color.textMuted}
          />
        </g>
      ) : undefined}
    </g>
  );
}
