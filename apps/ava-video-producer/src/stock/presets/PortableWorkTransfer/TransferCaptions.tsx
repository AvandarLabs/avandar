import { TransferCheckedText } from "./TransferCheckedText";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; folioX: number };
/**
 * State captions identify their actual source, moving folio and destination.
 */
export function TransferCaptions({
  input,
  frame,
  folioX,
}: Readonly<Props>): ReactNode {
  const dynamicSlotId =
    frame < 93
      ? "labels.copies"
      : frame >= 130
        ? input.transferState === "accepted"
          ? "labels.received"
          : "labels.pending"
        : "labels.portable";
  const dynamicX =
    frame < 93
      ? folioX
      : frame >= 130 && input.transferState === "accepted"
        ? 350
        : 640;
  return (
    <g>
      <TransferCheckedText slotId="tools.source" />
      <TransferCheckedText slotId="tools.destination" />
      <TransferCheckedText slotId="labels.originals" />
      <TransferCheckedText slotId={dynamicSlotId} x={dynamicX} />
      <TransferCheckedText slotId="labels.example" />
      <TransferCheckedText slotId="ownerLabel" />
    </g>
  );
}
