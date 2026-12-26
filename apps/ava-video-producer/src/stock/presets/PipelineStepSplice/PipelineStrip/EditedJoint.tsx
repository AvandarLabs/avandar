import { prop } from "@avandar/utils";
import { SpliceModuleShared } from "../SpliceModule/SpliceModuleShared/SpliceModuleShared";
import { OpenedJoint } from "./OpenedJoint";
import type { PipelineJointsProps } from "./PipelineJoints/PipelineJoints.types";
import type { ReactNode } from "react";

/** The joint the new card goes into, whole or as two open halves. */
export function EditedJoint({
  steps,
  schedule,
  joinStyle,
  frame,
  accent,
  opacities,
}: Readonly<PipelineJointsProps>): ReactNode {
  const { opening } = schedule;
  const at = steps.findIndex(prop("isInserted"));
  const [before, , after] = steps.slice(at - 1);
  const openedShare = Math.min(
    1,
    Math.max(0, (frame - opening.from) / (opening.to - opening.from)),
  );
  return (
    <g
      data-edited-join={after.id}
      opacity={Math.min(opacities[at - 1], opacities[at + 1])}
    >
      <OpenedJoint
        left={before.x + SpliceModuleShared.STEP_BOX.width}
        right={after.x}
        joinStyle={joinStyle}
        accent={accent}
        emphasis={opacities[at] * (1 - openedShare)}
      />
    </g>
  );
}
