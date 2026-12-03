import { ObservationCheckedLabel } from "../ObservationCheckedLabel";
import { ObservationCoverageLabel } from "../ObservationCoverageLabel/ObservationCoverageLabel";
import type { ReactNode } from "react";

type Props = {
  role: "observed" | "missing";
};

/** Renders the checked coverage label, numeric total, and area unit. */
export function ObservationCoverageTotal({ role }: Readonly<Props>): ReactNode {
  return (
    <g>
      <ObservationCoverageLabel role={role} />
      <ObservationCheckedLabel slotId={`coverage.${role}Value`} />
      <ObservationCheckedLabel slotId={`coverage.${role}Unit`} />
    </g>
  );
}
