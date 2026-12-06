import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useByteCounterEnvelope } from "./useByteCounterEnvelope";
import type { Input } from "./ResumableByteTransfer.schema";
import type { ReactNode } from "react";

type Props = { input: Input; confirmed: number; remaining: number };
/**
 * The two counters always partition the exact file size, with offsets hidden.
 */
export function ByteCounters({
  input,
  confirmed,
  remaining,
}: Readonly<Props>): ReactNode {
  const labels: Parameters<typeof LabelSlots>[0]["labels"] = [
    [input.labels.confirmed, 84, 482, 360, 14, 2],
    [input.labels.remaining, 530, 482, 360, 14, 2],
    [`${confirmed} / ${input.file.sizeBytes}`, 84, 539, 360, 20, 1],
    [String(remaining), 530, 539, 360, 20, 1],
    [input.labels.unit, 84, 574, 360, 14, 2],
    [input.labels.unit, 530, 574, 360, 14, 2],
  ];
  const confirmedFit = {
    slotId: "counters.confirmed",
    fieldPath: ["file", "sizeBytes"],
  };
  const remainingFit = {
    slotId: "counters.remaining",
    fieldPath: ["file", "sizeBytes"],
  };
  useByteCounterEnvelope(input, labels[2], confirmedFit, "confirmed");
  useByteCounterEnvelope(input, labels[3], remainingFit, "remaining");
  return (
    <g
      data-byte-counters="true"
      data-confirmed-bytes={confirmed}
      data-remaining-bytes={remaining}
    >
      <LabelSlots
        labels={labels}
        fits={[
          { slotId: "labels.confirmed", fieldPath: ["labels", "confirmed"] },
          { slotId: "labels.remaining", fieldPath: ["labels", "remaining"] },
          confirmedFit,
          remainingFit,
          { slotId: "labels.unit.confirmed", fieldPath: ["labels", "unit"] },
          { slotId: "labels.unit.remaining", fieldPath: ["labels", "unit"] },
        ]}
      />
    </g>
  );
}
