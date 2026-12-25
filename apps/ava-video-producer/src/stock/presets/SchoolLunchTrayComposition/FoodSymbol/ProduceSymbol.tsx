import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { type Props as FoodSymbolSharedProps } from "./FoodSymbolShared/FoodSymbolShared.types";
import type { ReactNode } from "react";

type Props = FoodSymbolSharedProps & { strokeWidth: number };

/** A fruit with its stem, or a vegetable with its rib. */
export function ProduceSymbol({
  symbol,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (symbol === "fruit") {
    return (
      <>
        <circle r={8} />
        <SteadyShape
          shape={{ kind: "path", d: "M0 -8 Q1 -13 6 -12" }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
        />
      </>
    );
  }
  return symbol === "vegetables" ? (
    <>
      <path d="M-8 -2 Q0 -13 8 -2 L0 10 Z" />
      <SteadyShape
        shape={{ kind: "path", d: "M0 -10 V9" }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.surface}
        strokeWidth={strokeWidth}
      />
    </>
  ) : undefined;
}
