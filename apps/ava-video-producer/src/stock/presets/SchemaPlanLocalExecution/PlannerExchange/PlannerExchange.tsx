import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPlanSceneFromFrame } from "../getPlanSceneFromFrame";
import { PLAN_CUES } from "../planCues.constants";
import { PLAN_NOTES } from "../planLayout.constants";
import { usePanelContainer } from "../usePanelContainer";
import { PlannerPlan } from "./PlannerPlan";
import { PlannerQuestion } from "./PlannerQuestion";
import type { Input } from "../SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** The left edge of the words about the question. */
const NOTE_X = 640;

/**
 * What goes over the border: the question with the names of the columns, and
 * the plan that comes back.
 */
export function PlannerExchange({
  input: { boundaryLabels, columns, request },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const container = usePanelContainer("remote");
  const scene = getPlanSceneFromFrame({ frame, motion });
  const received = { ...PLAN_NOTES.received, text: boundaryLabels.outbound };
  const noteType = useRoomyType({
    step: "xs",
    rooms: [
      received,
      { ...PLAN_NOTES.description, text: boundaryLabels.inbound },
    ],
  });
  return (
    <g>
      <CueFadeIn frame={frame} {...PLAN_CUES.received} step="reveal">
        <RoomyLabel
          {...received}
          x={NOTE_X}
          type={noteType}
          card="surface"
          fit={{
            slotId: "boundaryLabels.outbound",
            fieldPath: ["boundaryLabels", "outbound"],
            container,
          }}
        />
      </CueFadeIn>
      <PlannerQuestion {...{ columns, request }} pose={scene.question} />
      <CueFadeIn frame={frame} {...PLAN_CUES.plan} step="reveal">
        <PlannerPlan
          {...{ boundaryLabels, request, noteType, accent }}
          pose={scene.plan}
        />
      </CueFadeIn>
    </g>
  );
}
