import { QuantityBand } from "../../../primitives/QuantityBand/QuantityBand";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HABITAT_PLACES } from "../habitatPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  owner: "before" | "after";
  accent: string;
  y: number;
  habitat: number;
  total: number;
  opacity?: number;
};

const { x, width, height } = HABITAT_PLACES.band;

/** The whole region as a band: its habitat first, then the other land. */
export function LandBand({
  owner,
  accent,
  y,
  habitat,
  total,
  opacity,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <g data-land-band={owner} opacity={opacity}>
        <QuantityBand
          {...{ x, y, width, height }}
          denominator={total}
          values={[
            { value: Math.min(habitat, total), color: accent },
            { value: Math.max(0, total - habitat), color: color.line },
          ]}
        />
      </g>
      <SteadyRect
        {...{ x, y, width, height }}
        fill="none"
        stroke={useHolderLine()}
        strokeWidth={useCappedStroke("hairline")}
      />
    </>
  );
}
