import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMarketProductPositionFromInputAndFrame } from "./getMarketProductPositionFromInputAndFrame";
import { MarketProductFace } from "./MarketProductFace";
import type { getMarketPicks } from "./getMarketSchedule";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = {
  product: Input["products"][number];
  pick: ReturnType<typeof getMarketPicks>[number] | undefined;
  frame: number;
  index: number;
  accent: string;
};
/** One physical shelf product moves only when the household chose it. */
export function MarketProduct({
  product,
  pick,
  frame,
  index,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { x, y, travel } = getMarketProductPositionFromInputAndFrame({
    motion,
    pick,
    frame,
    index,
  });
  const emphasis = product.chosen ? 1 : 1 - tokens.alpha.tint;
  return (
    <g
      data-product={product.id}
      data-owner={travel === 1 ? "basket" : travel === 0 ? "shelf" : "shopper"}
      data-x={x}
      data-y={y}
      opacity={emphasis}
      transform={`translate(${x} ${y})`}
    >
      <MarketProductFace symbol={product.symbol} accent={accent} />
    </g>
  );
}
