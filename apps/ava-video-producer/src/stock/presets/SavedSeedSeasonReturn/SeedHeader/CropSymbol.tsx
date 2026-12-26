import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  symbol: Input["crop"]["symbol"];
  /** The middle of the symbol. */
  x: number;
  y: number;
};

const SHAPES = {
  bean: "M7 -9 C-13 -11 -13 11 -1 9 C15 7 -1 -2 7 -9 Z",
  grain: "M0 -11 V11 M0 -3 l-8 -6 M0 3 l8 -8",
};

/** The crop as a small drawing in front of its name. */
export function CropSymbol({
  accent,
  symbol,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-crop-symbol={symbol} transform={`translate(${x} ${y})`}>
      <SteadyShape
        shape={{ kind: "path", d: SHAPES[symbol] }}
        profile={sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={useCappedStroke("default")}
      />
    </g>
  );
}
