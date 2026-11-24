import { Text } from "../../graphics-common/Text";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { TRANSFER_CUE } from "./evidenceTiming";
import type { Input } from "./LateTypeEvidence.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Column captions retain provisional source context and explicit policy state.
 */
export function TypeEvidenceHeadings({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const context = useStockWrappedTextSlot("copy.context");
  const column = useStockWrappedTextSlot("labels.column");
  const source = useStockWrappedTextSlot("copy.source");
  const result = useStockWrappedTextSlot("copy.result");
  const provisional = useStockWrappedTextSlot("labels.provisional");
  const rows = useStockWrappedTextSlot("labels.rows");
  const count = useStockRawTextSlot("values.count");
  const contexts = [context, column, source, result, provisional, rows];
  const sizes = [16, 20, 12, 12, 12, 14] as const;
  return (
    <g>
      <LabelSlots
        slotContexts={contexts}
        labels={contexts.map((slot, index) => {
          return [
            slot.text,
            slot.x,
            slot.y,
            slot.width,
            sizes[index],
            slot.maxLines,
          ];
        })}
      />
      {frame >= TRANSFER_CUE ? (
        <EvidencePolicyHeading input={input} />
      ) : undefined}
      <Text x={count.x} y={count.y} anchor="end" slotContext={count}>
        {input.values.length}
      </Text>
    </g>
  );
}

function EvidencePolicyHeading({
  input,
}: Readonly<{ input: Input }>): ReactNode {
  const slot = useStockWrappedTextSlot(
    input.policy === "widen-to-text" ? "labels.text" : "labels.review",
  );
  return (
    <LabelSlots
      slotContexts={[slot]}
      labels={[[slot.text, slot.x, slot.y, slot.width, 12, slot.maxLines]]}
    />
  );
}
