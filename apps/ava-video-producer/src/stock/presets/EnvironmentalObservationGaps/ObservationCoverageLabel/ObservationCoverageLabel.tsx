import { ObservationCheckedLabel } from "../ObservationCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  role: "observed" | "missing";
};

/** Renders the checked coverage label with authored geometry. */
export function ObservationCoverageLabel({ role }: Readonly<Props>): ReactNode {
  return <ObservationCheckedLabel slotId={`copy.${role}`} />;
}
