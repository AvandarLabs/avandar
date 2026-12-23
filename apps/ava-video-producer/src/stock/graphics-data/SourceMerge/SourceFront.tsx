import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMergeSubpath } from "./mergeTravel";
import { TRAVEL_FROM } from "./SourceMerge.constants";
import type { Point } from "../../graphics-common/graphicCommon.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  index: number;
  frame: number;
  color: string;
  samples: readonly Point[];
  progress: number;
}>;

/** The bright revealed part of one source edge, up to its traveling tip. */
export function SourceFront({
  index,
  frame,
  color,
  samples,
  progress,
}: Props): ReactNode {
  const edge = GraphicThemeHooks.useGraphicProps({
    name: "Edge",
    props: { color },
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (frame < TRAVEL_FROM) {
    return null;
  }
  return (
    <g data-merge-front={index}>
      <SteadyShape
        shape={{ kind: "path", d: getMergeSubpath({ samples, progress }) }}
        profile={edge.sketch}
        fill="none"
        stroke={color}
        strokeWidth={scales.stroke(edge.strokeWidth)}
        strokeLinecap={edge.cap}
      />
    </g>
  );
}
