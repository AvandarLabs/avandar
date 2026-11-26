import { SpecimenCheckedLabel } from "./SpecimenCheckedLabel";
import type { ReactNode } from "react";

/** Exact source equality is displayed only after all transfers settle. */
export function AliquotEquation(): ReactNode {
  return <SpecimenCheckedLabel slotId="equation" />;
}
