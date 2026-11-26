import { CoordinationCheckedLabel } from "../CoordinationCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  index: number;
};

/** Renders the checked place label with authored geometry. */
export function CoordinationPlaceName({ index }: Readonly<Props>): ReactNode {
  return <CoordinationCheckedLabel slotId={`places.${index}.label`} />;
}
