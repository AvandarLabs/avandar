import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { HANDOVER_LABEL_SIZE } from "./handoverLabels.constants";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { heading: string; container: TextFitContainer; ink: string };

/** Places the title inside the fixed receipt panel. */
export function HandoverReceiptHeading({
  heading,
  container,
  ink,
}: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      fit={{
        slotId: "receiptLabels.heading",
        fieldPath: ["receiptLabels", "heading"],
        container,
      }}
      text={heading}
      x={705}
      y={101}
      bottom={130}
      width={207}
      fontSize={HANDOVER_LABEL_SIZE}
      maxLines={3}
      color={ink}
    />
  );
}
