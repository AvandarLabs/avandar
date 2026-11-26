import { CoordinationCheckedLabel } from "../CoordinationCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  index: number;
};

/** Renders the checked team label with authored geometry. */
export function CoordinationTeamName({ index }: Readonly<Props>): ReactNode {
  return <CoordinationCheckedLabel slotId={`teams.${index}.label`} />;
}
