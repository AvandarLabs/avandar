import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MAP_CUES } from "./mapCues";
import { ZoneShape } from "./ZoneShape";
import type { MapMeasure } from "./getMeasureFromFrame";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  measure: MapMeasure | undefined;
};

/**
 * The zones on their card. Nothing on it moves: only the color of the zones
 * goes and comes back as another measure, and their outlines gain weight.
 */
export function ZoneMap({
  input,
  frame,
  ...zones
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const weights = [useCappedStroke("default"), useCappedStroke("emphasis")];
  const emphasis = getSteadyProgress({
    frame,
    from: MAP_CUES.rates,
    to: MAP_CUES.settled,
    easing: motion.reveal.easing,
  });
  return (
    <g>
      <rect
        x={40}
        y={155}
        width={530}
        height={305}
        rx={scales.corner(tokens.corner.cell)}
        fill={tokens.color.surface}
      />
      {input.zones.map((zone) => {
        return (
          <ZoneShape
            key={zone.id}
            zone={zone}
            input={input}
            {...zones}
            outlineWidth={weights[0] + (weights[1] - weights[0]) * emphasis}
          />
        );
      })}
    </g>
  );
}
