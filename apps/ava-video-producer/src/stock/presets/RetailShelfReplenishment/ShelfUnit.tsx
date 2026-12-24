import { match } from "ts-pattern";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ShelfUnitCustody } from "./getShelfUnitsFromInputAndFrame";
import type { ShopColors } from "./shopLook/useShopColors";
import type { Point } from "./shopMotion/getPointOnPath";
import type { ReactNode } from "react";

type Props = {
  unit: ShelfUnitCustody;
  pose: Point;
  colors: ShopColors;
};

type GoodSymbol = ShelfUnitCustody["good"]["symbol"];

/** The mark on each kind of good, around the middle of its box. */
const SYMBOLS: Record<GoodSymbol, string> = {
  grain: "M0 9 V-8 M0 -3 L-6 -7 M0 2 L6 -2",
  beans: "M-5 -5 Q5 -11 6 0 Q5 11 -5 5 Q1 0 -5 -5",
  vegetables: "M0 6 Q-9 -4 0 -8 Q9 -4 0 6 M0 -8 V-11",
};

function _getSymbolColor({
  symbol,
  colors,
}: Readonly<{ symbol: GoodSymbol; colors: ShopColors }>): string {
  return match(symbol)
    .with("grain", () => {
      return colors.accent;
    })
    .with("beans", () => {
      return colors.highlight;
    })
    .with("vegetables", () => {
      return colors.positive;
    })
    .exhaustive();
}

/** One authored unit, drawn once, at whoever has it. */
export function ShelfUnit({
  unit: { good, unitIndex, owner },
  pose,
  colors,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { symbol } = good;
  const isRound = symbol === "vegetables";
  return (
    <g
      data-good={good.id}
      data-unit={unitIndex}
      data-owner={owner}
      transform={`translate(${pose.x} ${pose.y})`}
    >
      <SteadyRect
        x={-12}
        y={-14}
        width={24}
        height={28}
        rx={scales.corner(isRound ? tokens.corner.card : tokens.corner.chip)}
        fill={colors.face}
        stroke={colors.accent}
        strokeWidth={Math.min(3, scales.stroke(tokens.stroke.default))}
      />
      <SteadyShape
        shape={{ kind: "path", d: SYMBOLS[symbol] }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={_getSymbolColor({ symbol, colors })}
        strokeWidth={Math.min(2, scales.stroke(tokens.stroke.outline))}
      />
    </g>
  );
}
