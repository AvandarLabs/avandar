import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCarrierOffset } from "../shopMotion/shelfUnitPoseHelpers";
import { CarrierDrive } from "./CarrierDrive";
import { CarrierWheel } from "./CarrierWheel";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ShopLayout } from "../shopLayout/getShopLayout";
import type { ShopColors } from "../shopLook/useShopColors";
import type { ReactNode } from "react";

type Props = {
  deliveryMode: Input["deliveryMode"];
  layout: ShopLayout;
  frame: number;
  colors: ShopColors;
};

/** How long the deck is that carries the load. */
const DECK = 66;

/** The carrier rolls to its dock with the arriving units and stays there. */
export function ShelfCarrier({
  deliveryMode,
  layout,
  frame,
  colors,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { left, deck } = layout.carrier;
  const end = left + DECK;
  const stroke = colors.carrier;
  const rearWheel =
    deliveryMode === "cargo-bike"
      ? { cx: end + 54, r: 15 }
      : { cx: end - 12, r: 9 };
  return (
    <g
      data-carrier={deliveryMode}
      transform={`translate(${getCarrierOffset({ layout, frame, motion })} 0)`}
    >
      <SteadyShape
        data-deck
        shape={{ kind: "path", d: `M${left} ${deck} H${end}` }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={stroke}
        strokeWidth={Math.min(4, scales.stroke(tokens.stroke.emphasis))}
        strokeLinecap="round"
      />
      <CarrierDrive {...{ deliveryMode, end, deck, colors }} />
      <CarrierWheel cx={left + 12} r={9} stroke={stroke} />
      <CarrierWheel {...rearWheel} stroke={stroke} />
    </g>
  );
}
