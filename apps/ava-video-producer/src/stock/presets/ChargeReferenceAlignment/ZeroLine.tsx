import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLaneTop, LANES } from "./chargePlaces";
import type { ReactNode } from "react";

/** The one zero both bars start from. */
export function ZeroLine({ accent }: Readonly<{ accent: string }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const x = LANES.zeroX - strokeWidth / 2;
  const bottom = getLaneTop(1) + LANES.heights.amounts + 2;
  return (
    <g data-amount-zero="">
      <SteadyShape
        shape={{ kind: "path", d: `M${x} ${getLaneTop(0) - 4} V${bottom}` }}
        profile={sketch.shape}
        fill="none"
        {...{ stroke, strokeWidth }}
      />
    </g>
  );
}
