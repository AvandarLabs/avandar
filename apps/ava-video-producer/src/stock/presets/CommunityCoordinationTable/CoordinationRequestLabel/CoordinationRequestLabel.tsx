import { CoordinationCheckedLabel } from "../CoordinationCheckedLabel";
import type { ReactNode } from "react";

type Props = { index: number };
/** Displays the checked request copy below its place card. */
export function CoordinationRequestLabel({
  index,
}: Readonly<Props>): ReactNode {
  return <CoordinationCheckedLabel slotId={`places.${index}.requestLabel`} />;
}
