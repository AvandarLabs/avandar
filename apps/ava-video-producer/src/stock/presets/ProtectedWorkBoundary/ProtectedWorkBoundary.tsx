import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BOUNDARY_CUES } from "./boundaryCues.constants";
import { BoundaryPlan } from "./BoundaryPlan";
import { BoundaryRequest } from "./BoundaryRequest/BoundaryRequest";
import { BoundaryWorker } from "./BoundaryWorker";
import { getProtectedLabelPlace } from "./getProtectedLabelPlace";
import { getRequestPositionFromInputAndFrame } from "./getRequestPositionFromInputAndFrame";
import { PlanNotes } from "./PlanNotes";
import { ProtectedGroups } from "./ProtectedGroups/ProtectedGroups";
import { RequestRail } from "./RequestRail";
import { RequestResult } from "./RequestResult/RequestResult";
import { useBoundaryType } from "./useBoundaryType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ProtectedWorkBoundary.schema";
import type { ReactNode } from "react";

/** Frame-driven finite schedule and authored request disposition. */
export type Props = GraphicProps & { input: Input };

/** Turns a request away from protected time, to wait or to a free block. */
export function ProtectedWorkBoundary({
  frame,
  input,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const type = useBoundaryType(input);
  const { fontSize } = type;
  const place = getProtectedLabelPlace({ input, role, fontSize });
  const position = getRequestPositionFromInputAndFrame({
    frame,
    input,
    motion,
  });
  const { request, workerLabel, labels } = input;
  return (
    <g>
      <RequestRail frame={frame} accent={accent} />
      <ProtectedGroups {...{ frame, input, accent, type, place }} />
      <BoundaryPlan {...{ frame, input, accent, id, type }} />
      <PlanNotes labels={labels} />
      <BoundaryRequest {...{ frame, request, position, accent, type }} />
      <BoundaryWorker
        {...{ accent, type }}
        hand={position.hand}
        label={workerLabel}
      />
      {frame < BOUNDARY_CUES.result ? null : (
        <RequestResult
          {...{ input, accent, type, label: place }}
          cardWidth={position.width}
        />
      )}
    </g>
  );
}
