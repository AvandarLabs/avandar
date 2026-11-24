import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import type { getQuarantineStateFromFrame } from "../getQuarantineStateFromFrame";
import type { InvalidTableQuarantine } from "../InvalidTableQuarantine";
import type { ReactNode } from "react";

type Props = {
  readable: ReturnType<typeof getQuarantineStateFromFrame>["readable"];
  input: Parameters<typeof InvalidTableQuarantine>[0]["input"];
};

/** Renders the labels with authored geometry. */
export function InvalidTableQuarantineLabels({
  readable,
  input,
}: Readonly<Props>): ReactNode {
  const side = useStockWrappedTextSlot(
    readable ? "labels.readable.side" : "labels.blocked",
  );
  const heading = useStockWrappedTextSlot(
    readable ? "labels.readable.heading" : "labels.invalid",
  );
  return (
    <LabelSlots
      slotContexts={[side, heading]}
      labels={[
        [
          readable ? input.labels.readable : input.labels.blocked,
          side.x,
          side.y,
          side.width,
          20,
          5,
        ],
        [
          readable ? input.labels.readable : input.labels.invalid,
          heading.x,
          heading.y,
          heading.width,
          18,
          3,
        ],
      ]}
    />
  );
}
