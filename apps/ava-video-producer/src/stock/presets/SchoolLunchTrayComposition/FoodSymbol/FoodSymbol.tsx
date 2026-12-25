import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { type Props } from "./FoodSymbolShared/FoodSymbolShared.types";
import { ProduceSymbol } from "./ProduceSymbol";
import { StapleSymbol } from "./StapleSymbol";
import type { ReactNode } from "react";

/** A heavier line would close the cup. */
const HEAVIEST = 2;

/** Component-type silhouettes carry no portion or nutrition quantity. */
export function FoodSymbol({ symbol, color }: Readonly<Props>): ReactNode {
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  return (
    <g fill={color} stroke={color} strokeWidth={strokeWidth}>
      <StapleSymbol symbol={symbol} />
      <ProduceSymbol {...{ color, strokeWidth, symbol }} />
      {symbol === "cup" ? (
        <>
          <path d="M-7 -9 H7 L5 9 H-5 Z" fill="none" />
          <path d="M7 -5 Q15 -5 9 4" fill="none" />
        </>
      ) : undefined}
    </g>
  );
}
