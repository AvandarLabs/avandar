import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

const SYMBOLS: Record<"grain" | "beans" | "vegetables" | "soap", string> = {
  grain: "M0 12 V-13 M0 1 L-9 -8 M0 -3 L9 -12",
  beans: "M-9 -10 C-20 7 -1 15 4 4 C8 -7 0 -15 -9 -10 M5 8 C16 19 23 3 14 -2",
  vegetables: "M-9 0 Q-20 -15 0 -12 Q20 -15 9 0 L0 15 Z",
  soap: "M-13 -7 Q0 -16 13 -7 V7 Q0 16 -13 7 Z",
};

/** Draws the painted case and symbol of a market product. */
export function MarketProductFace({
  symbol,
  accent,
}: Readonly<{
  symbol: Input["products"][number]["symbol"];
  accent: string;
}>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <SteadyRect
        x={-23}
        y={-24}
        width={46}
        height={48}
        rx={scales.corner(tokens.corner.chip)}
        fill={tokens.color.surface}
        stroke={accent}
        strokeWidth={Math.min(5, scales.stroke(tokens.stroke.default))}
      />
      <SteadyShape
        shape={{ kind: "path", d: SYMBOLS[symbol] }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={Math.min(4, scales.stroke(tokens.stroke.outline))}
      />
    </>
  );
}
