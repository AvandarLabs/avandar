import { ExpertiseCheckedText } from "../ExpertiseCheckedText";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ReactNode } from "react";

type Props = {
  index: number;
  input: Input;
};

/** Renders the labels with authored geometry. */
export function ExpertiseParticipantLabels({
  index,
  input,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <ExpertiseCheckedText slotId={`people.${index}.label`} />
      {input.showJobRoles ? (
        <ExpertiseCheckedText slotId={`people.${index}.roleLabel`} />
      ) : null}
    </g>
  );
}
