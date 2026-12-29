import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { HANDOVER_LABEL_SIZE } from "./handoverLabels.constants";
import { HandoverReceiptCount } from "./HandoverReceiptCount";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = {
  content: Input["contents"][number];
  received: number;
  index: number;
  container: TextFitContainer;
  ink: string;
  countInk: string;
};

/** Matches one receipt label with the quantity that has physically docked. */
export function HandoverReceiptRow({
  content,
  received,
  index,
  container,
  ink,
  countInk,
}: Readonly<Props>): ReactNode {
  const y = 152 + index * 54;
  return (
    <g data-receipt={content.id} data-selected={received}>
      <LabelInRoom
        fit={{
          slotId: `receipt.rows.${index}.label`,
          fieldPath: ["contents", index, "label"],
          container,
        }}
        text={content.label}
        x={705}
        y={y}
        width={164}
        bottom={y + 32}
        fontSize={HANDOVER_LABEL_SIZE}
        maxLines={4}
        color={ink}
      />
      <HandoverReceiptCount
        selectedUnits={content.selectedUnits}
        {...{ index, received, container, y, ink: countInk }}
      />
    </g>
  );
}
