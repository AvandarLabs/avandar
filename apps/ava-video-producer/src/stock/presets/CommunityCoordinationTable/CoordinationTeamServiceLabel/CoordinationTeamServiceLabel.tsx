import { CoordinationCheckedLabel } from "../CoordinationCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  index: number;
};

/** Renders the checked service label with authored geometry. */
export function CoordinationTeamServiceLabel({
  index,
}: Readonly<Props>): ReactNode {
  return <CoordinationCheckedLabel slotId={`teams.${index}.serviceLabel`} />;
}
