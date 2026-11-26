import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassroomFurniture } from "./ClassroomFurniture/ClassroomFurniture";
import { ClassroomLabels } from "./ClassroomLabels";
import { ClassroomLearner } from "./ClassroomLearner";
import { getClassroomAccessRearrangementTextSlots } from "./getClassroomAccessRearrangementTextSlots/getClassroomAccessRearrangementTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ClassroomAccessRearrangement.schema";
import type { ReactNode } from "react";
/** Inputs for ClassroomAccessRearrangement. */
type Props = GraphicProps & { input: Input };
/** The same learners join one activity after selected furniture adaptations. */
export function ClassroomAccessRearrangement({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getClassroomAccessRearrangementTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ClassroomFurniture input={input} frame={frame} accent={accent} />
        <ClassroomLabels input={input} frame={frame} />
        {input.learners.map((learner, index) => {
          return (
            <ClassroomLearner
              key={learner.id}
              input={input}
              index={index}
              frame={frame}
              accent={accent}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
