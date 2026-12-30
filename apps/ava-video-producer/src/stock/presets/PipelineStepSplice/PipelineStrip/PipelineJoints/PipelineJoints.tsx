import { prop } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SpliceJoint } from "../../SpliceJoint";
import { SpliceModuleShared } from "../../SpliceModule/SpliceModuleShared/SpliceModuleShared";
import { EditedJoint } from "../EditedJoint";
import type { PipelineJointsProps } from "./PipelineJoints.types";
import type { ReactNode } from "react";

/**
 * Every joint of the chain. The one the new card goes into gives way to two
 * accented ones on the frame the card lands. The others stay on both of their
 * cards all the time. Drawn by `PipelineStrip` under the cards.
 */
export function PipelineJoints(
  props: Readonly<PipelineJointsProps>,
): ReactNode {
  const { steps, schedule, joinStyle, frame, accent, opacities } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const at = steps.findIndex(prop("isInserted"));
  const isLanded = frame >= schedule.landing.to;
  return (
    <g>
      {isLanded ? undefined : <EditedJoint {...props} />}
      {steps.slice(1).map((step, index) => {
        const isNew = index === at || index + 1 === at;
        return isNew && !isLanded ? undefined : (
          <g
            key={step.id}
            opacity={Math.min(opacities[index], opacities[index + 1])}
          >
            <g
              data-final-join={index}
              data-from={steps[index].id}
              data-to={step.id}
            >
              <SpliceJoint
                left={steps[index].x + SpliceModuleShared.STEP_BOX.width}
                right={step.x}
                joinStyle={joinStyle}
                color={isNew ? accent : tokens.color.inactive}
                hasTab
              />
            </g>
          </g>
        );
      })}
    </g>
  );
}
