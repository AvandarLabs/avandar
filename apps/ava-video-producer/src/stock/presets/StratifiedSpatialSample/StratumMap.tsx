import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMapPathFromPolygon } from "./getMapPathFromPolygon";
import { getSlotCuesFromIndex } from "./getSlotCuesFromIndex";
import { MAP } from "./samplePlaces.constants";
import { StratumAreas } from "./StratumAreas";
import { StratumBorder } from "./StratumBorder";
import type { Input } from "./StratifiedSpatialSample.schema";
import type { ReactNode } from "react";

type Props = {
  strata: Input["strata"];
  frame: number;
  accent: string;
  /** The prefix of the textures. */
  identity: string;
};

/**
 * The map in its parts, each with its own texture inside one quiet border.
 * The part that is being sampled has a heavier one.
 */
export function StratumMap({
  strata,
  frame,
  accent,
  identity,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const active = strata.find((_stratum, index) => {
    const { rings, end } = getSlotCuesFromIndex(index);
    return frame >= rings && frame < end;
  });
  return (
    <g>
      <rect
        {...MAP.card}
        rx={scales.corner(corner.cell)}
        fill={color.surface}
      />
      <StratumAreas {...{ strata, frame, accent, identity }} />
      {active ? (
        <g data-active-stratum={active.id}>
          <StratumBorder
            accent={accent}
            path={getMapPathFromPolygon(active.polygon)}
            weight="emphasis"
          />
        </g>
      ) : undefined}
    </g>
  );
}
