import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import type { HandoverReceiptLook } from "../handoverLook/handoverReceiptLook.types";
import type { ReactNode } from "react";

/** The paper of the master receipt. */
export function MasterReceiptPaper({
  paper,
  strokeWidth,
  container,
  line,
}: Readonly<HandoverReceiptLook>): ReactNode {
  return (
    <SteadyRect
      data-master-receipt
      {...{
        x: container.left,
        y: container.top,
        width: container.width,
        height: container.height,
        rx: container.radius,
        fill: paper,
        stroke: line,
        strokeWidth,
      }}
    />
  );
}
