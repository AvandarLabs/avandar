import { CoordinationCheckedLabel } from "../CoordinationCheckedLabel";
import type { ReactNode } from "react";

/** Keeps community and scenario copy in the reserved lower rails. */
export function CoordinationContextLabels(): ReactNode {
  return (
    <>
      <CoordinationCheckedLabel slotId="communityLabel" />
      <CoordinationCheckedLabel slotId="scenarioCaption" />
    </>
  );
}
