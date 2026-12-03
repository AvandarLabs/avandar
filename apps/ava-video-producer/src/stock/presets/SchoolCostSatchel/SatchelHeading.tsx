import { SatchelCheckedLabel } from "./SatchelCheckedLabel";
import type { ReactNode } from "react";

/** Draws the scene's SatchelHeading group with fixed authored geometry. */
export function SatchelHeading(): ReactNode {
  return (
    <>
      <SatchelCheckedLabel slotId="periodLabel" />
      <SatchelCheckedLabel slotId="unitLabel" />
      <SatchelCheckedLabel slotId="sceneLabels.school" />
    </>
  );
}
