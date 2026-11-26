import { ObservationCheckedLabel } from "../ObservationCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  index: number;
};

/** Renders the checked field check label with authored geometry. */
export function ObservationFieldCheckLabel({
  index,
}: Readonly<Props>): ReactNode {
  return <ObservationCheckedLabel slotId={`fieldChecks.${index}.label`} />;
}
