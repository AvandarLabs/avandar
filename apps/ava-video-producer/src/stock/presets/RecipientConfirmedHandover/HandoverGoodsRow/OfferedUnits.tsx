import { HandoverUnit } from "../HandoverUnit/HandoverUnit";
import type { getHandoverSchedule } from "../handoverScheduleHelpers";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
  selections: ReturnType<typeof getHandoverSchedule>;
};

/** Every unit that is offered of one good, chosen or not. */
export function OfferedUnits({
  input,
  index,
  frame,
  accent,
  selections,
}: Readonly<Props>): ReactNode {
  const content = input.contents[index];
  return Array.from({ length: content.offeredUnits }, (_, unitIndex) => {
    return (
      <HandoverUnit
        key={unitIndex}
        selection={selections.find((selection) => {
          return (
            selection.contentIndex === index &&
            selection.unitIndex === unitIndex
          );
        })}
        input={input}
        frame={frame}
        contentIndex={index}
        unitIndex={unitIndex}
        accent={accent}
      />
    );
  });
}
