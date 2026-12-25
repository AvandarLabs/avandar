import { type Props as FoodSymbolSharedProps } from "./FoodSymbolShared/FoodSymbolShared.types";
import type { ReactNode } from "react";

type Props = Pick<FoodSymbolSharedProps, "symbol">;

/** Two grains, or two beans. */
export function StapleSymbol({ symbol }: Readonly<Props>): ReactNode {
  if (symbol === "grain") {
    return (
      <>
        <path d="M-4 -8 C-0.4 -6 -0.4 0 -4 2 C-7.6 0 -7.6 -6 -4 -8 Z" />
        <path d="M4 -2 C7.6 0 7.6 6 4 8 C0.4 6 0.4 0 4 -2 Z" />
      </>
    );
  }
  return symbol === "beans" ? (
    <>
      <path d="M-8 -4 Q0 -10 2 -3 Q4 4 -4 4 Q-10 3 -8 -4" />
      <path d="M1 4 Q7 -1 9 5 Q9 10 3 10 Z" />
    </>
  ) : undefined;
}
