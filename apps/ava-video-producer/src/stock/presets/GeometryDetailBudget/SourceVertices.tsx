import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getStepCue } from "../../primitives/CueFadeIn/getStepCue/getStepCue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DETAIL_CUES } from "./detailCues.constants";
import { getPlotPointFromVertex } from "./getPlotPointFromVertex";
import { getVertexNumberPlacesFromInput } from "./getVertexNumberPlacesFromInput";
import { VertexLeader } from "./VertexLeader";
import { VertexMark } from "./VertexMark";
import { VertexNumber } from "./VertexNumber";
import type { Input } from "./GeometryDetailBudget.schema";
import type { VertexState } from "./getDetailStateFromInput";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  vertexStates: readonly VertexState[];
};

/** Whether a point that stays lies on the same place as this one. */
function _isAroundKept({
  vertices,
  vertexStates,
  index,
}: Readonly<{
  vertices: Input["vertices"];
  vertexStates: readonly VertexState[];
  index: number;
}>): boolean {
  const [x, y] = vertices[index];
  return (
    vertexStates[index] !== "kept" &&
    vertices.some(([otherX, otherY], other) => {
      return vertexStates[other] === "kept" && otherX === x && otherY === y;
    })
  );
}

/** Every point of the original line with its number. None of them moves. */
export function SourceVertices({
  input: { vertices, ...input },
  frame,
  accent,
  vertexStates,
}: Readonly<Props>): ReactNode {
  const { reveal, stagger } = GraphicThemeHooks.useGraphicMotion();
  const places = getVertexNumberPlacesFromInput({ vertices, ...input });
  return vertices.map((vertex, index) => {
    const point = getPlotPointFromVertex(vertex);
    const { x, y, hasLeader } = places[index];
    const cue = getStepCue({
      cue: DETAIL_CUES.original,
      end: DETAIL_CUES.originalWhole,
      index,
      numSteps: vertices.length,
      needed: reveal.duration,
      stagger: stagger.list,
    });
    return (
      <CueFadeIn
        key={index}
        {...{ frame, cue }}
        last={DETAIL_CUES.originalWhole}
        step="reveal"
        data-vertex-number={index}
      >
        {hasLeader ? (
          <VertexLeader from={point} to={{ x, y }} accent={accent} />
        ) : undefined}
        <VertexMark
          {...{ ...point, accent, index }}
          state={vertexStates[index]}
          isAround={_isAroundKept({ vertices, vertexStates, index })}
        />
        <VertexNumber {...{ index, x, y }} />
      </CueFadeIn>
    );
  });
}
