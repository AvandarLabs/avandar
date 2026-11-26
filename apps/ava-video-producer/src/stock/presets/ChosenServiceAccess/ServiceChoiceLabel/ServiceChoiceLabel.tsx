import { ChosenServiceAccessCheckedLabel } from "../ChosenServiceAccessCheckedLabel";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; selected: boolean };

/** Identifies the chosen service after its choice cue. */
export function ServiceChoiceLabel({
  input,
  frame,
  selected,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {selected && input.showChoiceLabel && frame >= 30 ? (
        <g data-choice-label>
          <ChosenServiceAccessCheckedLabel slotId="labels.choice" />
        </g>
      ) : undefined}
    </>
  );
}
