import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getMapPathFromPolygon } from "./getMapPathFromPolygon";
import { SAMPLE_CUES } from "./sampleCues.constants";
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

/** Every part with its texture and its border. */
export function StratumAreas({
  strata,
  frame,
  accent,
  identity,
}: Readonly<Props>): ReactNode {
  return (
    <CueFadeIn
      frame={frame}
      cue={SAMPLE_CUES.parts}
      last={SAMPLE_CUES.partsDrawn}
      step="reveal"
    >
      {strata.map(({ id, polygon }, index) => {
        return (
          <path
            key={id}
            data-stratum-texture={id}
            d={getMapPathFromPolygon(polygon)}
            fill={`url(#${identity}-${index})`}
          />
        );
      })}
      {strata.map(({ id, polygon }) => {
        return (
          <g key={id} data-stratum-boundary={id}>
            <StratumBorder
              accent={accent}
              path={getMapPathFromPolygon(polygon)}
              weight="default"
            />
          </g>
        );
      })}
    </CueFadeIn>
  );
}
