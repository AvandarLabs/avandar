import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FEET } from "../shopLayout/shopLayout.constants";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ShopColors } from "../shopLook/useShopColors";
import type { ReactNode } from "react";

type Props = {
  deliveryMode: Input["deliveryMode"];
  /** The right end of the deck. */
  end: number;
  /** How high the deck is. */
  deck: number;
  colors: ShopColors;
};

/** The ridden half of a cargo bike: handlebar, frame, saddle, rear fork. */
function _getBikePath({
  end,
  deck,
}: Readonly<Pick<Props, "end" | "deck">>): string {
  const crank = end + 34;
  return [
    `M${end} ${deck} L${end + 6} ${FEET - 88} h11`,
    `M${end + 3} ${FEET - 54} L${crank} ${deck} H${end}`,
    `M${crank} ${deck} L${crank - 7} ${FEET - 68}`,
    `M${crank - 15} ${FEET - 68} h16`,
    `M${crank} ${deck} L${end + 54} ${FEET - 12}`,
  ].join(" ");
}

/** What moves the deck: a push handle, or the ridden half of a cargo bike. */
export function CarrierDrive({
  deliveryMode,
  end,
  deck,
  colors,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isBike = deliveryMode === "cargo-bike";
  const d = isBike
    ? _getBikePath({ end, deck })
    : `M${end} ${deck} V${FEET - 98} h10`;
  return (
    <SteadyShape
      shape={{ kind: "path", d }}
      profile={tokens.sketch.shape}
      fill="none"
      stroke={isBike ? colors.accent : colors.carrier}
      strokeWidth={Math.min(4, scales.stroke(tokens.stroke.emphasis))}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  );
}
