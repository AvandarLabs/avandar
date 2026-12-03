import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassroomCheckedLabel } from "./ClassroomCheckedLabel";
import { ClassroomRoster } from "./ClassroomRoster";
import type { Input } from "./ClassroomAccessRearrangement.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Authored labels occupy fixed slots with complete text at every accepted
 * bound.
 */
export function ClassroomLabels({ input, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <ClassroomCheckedLabel slotId="activity.label" />
      <ClassroomCheckedLabel
        slotId={frame < 72 ? "phaseLabels.before" : "phaseLabels.after"}
      />
      <ClassroomCheckedLabel slotId="caption" color={tokens.color.inactive} />
      {input.adaptations.map((adaptation, index) => {
        return (
          <ClassroomCheckedLabel
            key={adaptation.id}
            slotId={`adaptations.${index}.label`}
            color={tokens.color.positive}
          />
        );
      })}
      <ClassroomRoster input={input} />
    </g>
  );
}
