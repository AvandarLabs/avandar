import { SpecimenCheckedLabel } from "./SpecimenCheckedLabel";
import type { ReactNode } from "react";

/** Persistent fictional qualifier and common material unit. */
export function AliquotCaption(): ReactNode {
  return (
    <g>
      <SpecimenCheckedLabel slotId="sceneLabel" />
      <SpecimenCheckedLabel slotId="unitLabel" />
    </g>
  );
}
