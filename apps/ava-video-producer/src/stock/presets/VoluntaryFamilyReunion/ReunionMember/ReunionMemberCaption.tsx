import { ReunionCheckedLabel } from "../ReunionCheckedLabel";
import type { Input } from "../VoluntaryFamilyReunion.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  groupIndex: number;
  index: number;
  x: number;
};

/** Renders the reunion member caption in authored paint order. */
export function ReunionMemberCaption(options: Readonly<Props>): ReactNode {
  return (
    <>
      {options.input.showMemberLabels ? (
        <ReunionCheckedLabel
          slotId={`groups.${options.groupIndex}.members.${options.index}.label`}
          text={
            options.input.groups[options.groupIndex].members[options.index]
              .label
          }
          x={options.x}
        />
      ) : undefined}
    </>
  );
}
