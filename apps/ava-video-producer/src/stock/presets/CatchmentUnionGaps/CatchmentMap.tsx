import { useId } from "react";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AreaOutlines } from "./AreaOutlines";
import { CATCHMENT_CUES } from "./catchmentCues.constants";
import { CatchmentDefinitions } from "./CatchmentDefinitions/CatchmentDefinitions";
import { MAP } from "./catchmentPlaces.constants";
import { UnionArea } from "./UnionArea";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { Home } from "./getHomesFromInput";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  homes: readonly Home[];
  frame: number;
  accent: string;
};

/** The areas one by one, and then the one area they make together. */
export function CatchmentMap({
  input,
  homes,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const identity = useId();
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const progress = getCueProgress({
    frame,
    cue: CATCHMENT_CUES.union,
    frames: motion.reveal.duration,
    last: CATCHMENT_CUES.unionWhole,
    easing: motion.reveal.easing,
  });
  return (
    <g>
      <CatchmentDefinitions
        input={input}
        definitionId={identity}
        accent={accent}
      />
      <rect
        {...MAP.card}
        rx={scales.corner(corner.cell)}
        fill={color.surface}
      />
      {progress > 0 ? (
        <UnionArea {...{ input, identity, accent, progress }} />
      ) : undefined}
      <AreaOutlines {...{ input, homes, frame, accent, progress }} />
    </g>
  );
}
