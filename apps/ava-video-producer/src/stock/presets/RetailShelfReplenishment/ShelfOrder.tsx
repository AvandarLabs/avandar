import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSlipPose } from "./shopMotion/getSlipPose";
import type { ShopLayout } from "./shopLayout/getShopLayout";
import type { ShopColors } from "./shopLook/useShopColors";
import type { ReactNode } from "react";

type Props = {
  layout: ShopLayout;
  frame: number;
  colors: ShopColors;
  showOrderSlip: boolean;
};

/** The counter over the dock, and the order slip the retailer places on it. */
export function ShelfOrder({
  layout,
  frame,
  colors,
  showOrderSlip,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { left, right, y } = layout.counter;
  const slip = getSlipPose({ layout, frame, motion });
  const brackets = `M${left + 12} ${y} V${y + 10} M${right - 12} ${y} V${y + 10}`;
  return (
    <g>
      <SteadyShape
        data-counter
        shape={{ kind: "path", d: `M${left} ${y} H${right} ${brackets}` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={Math.min(4, scales.stroke(tokens.stroke.emphasis))}
      />
      {showOrderSlip ? (
        <g data-order-slip transform={`translate(${slip.x} ${slip.y})`}>
          <SteadyRect
            x={0}
            y={0}
            width={72}
            height={24}
            fill={colors.face}
            stroke={colors.highlight}
          />
          <SteadyShape
            shape={{ kind: "path", d: "M20 8 H62 M20 16 H50" }}
            profile={tokens.sketch.shape}
            stroke={colors.highlight}
          />
        </g>
      ) : undefined}
    </g>
  );
}
