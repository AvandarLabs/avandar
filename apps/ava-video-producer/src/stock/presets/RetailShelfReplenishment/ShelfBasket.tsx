import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPersonAnchors } from "./shopLayout/getPersonAnchors";
import type { ShopLayout } from "./shopLayout/getShopLayout";
import type { ReactNode } from "react";

type Props = { layout: ShopLayout; shopperX: number; stroke: string };

/** The shopper's basket, held at its handle and open at the top. */
export function ShelfBasket({
  layout: { basket },
  shopperX,
  stroke,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const left = shopperX + basket.left;
  const right = left + basket.width;
  const { leftHand } = getPersonAnchors(shopperX);
  return (
    <SteadyShape
      data-basket
      shape={{
        kind: "path",
        d: `M${left} ${basket.rim} L${left + 6} ${basket.bottom} H${right - 6} L${right} ${basket.rim} L${leftHand.x} ${leftHand.y}`,
      }}
      profile={tokens.sketch.shape}
      fill="none"
      stroke={stroke}
      strokeWidth={Math.min(4, scales.stroke(tokens.stroke.default))}
      strokeLinejoin="round"
    />
  );
}
