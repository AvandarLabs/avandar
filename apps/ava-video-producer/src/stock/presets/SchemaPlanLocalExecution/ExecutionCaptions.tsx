import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { CheckedWrappedTextSlotContext } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

type ExecutionCaptionLabel = [
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: 14 | 18,
  maxLines: number,
];

function useExecutionCaptionSlots(frame: number): {
  activeSlots: CheckedWrappedTextSlotContext[];
} {
  const localSlot = useStockWrappedTextSlot("boundaryLabels.local");
  const remoteSlot = useStockWrappedTextSlot("boundaryLabels.remote");
  const contextSlot = useStockWrappedTextSlot("copy.context");
  const beforeSlot = useStockWrappedTextSlot("copy.before");
  const afterSlot = useStockWrappedTextSlot("copy.after");
  const outboundSlot = useStockWrappedTextSlot("boundaryLabels.outbound");
  const inboundSlot = useStockWrappedTextSlot("boundaryLabels.inbound");
  return {
    activeSlots: [
      localSlot,
      remoteSlot,
      contextSlot,
      frame >= 140 ? afterSlot : beforeSlot,
      ...(frame >= 55 ? [outboundSlot] : []),
      ...(frame >= 56 ? [inboundSlot] : []),
    ],
  };
}

/**
 * Authored boundary and phase copy preserves the actual planning distinction.
 */
export function ExecutionCaptions({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const { activeSlots } = useExecutionCaptionSlots(frame);
  const outboundLabel: ExecutionCaptionLabel = [
    input.boundaryLabels.outbound,
    640,
    284,
    268,
    14,
    3,
  ];
  const inboundLabel: ExecutionCaptionLabel = [
    input.boundaryLabels.inbound,
    640,
    222,
    268,
    14,
    3,
  ];
  const labels: ExecutionCaptionLabel[] = [
    [input.boundaryLabels.local, 40, 30, 520, 18, 3],
    [input.boundaryLabels.remote, 630, 30, 286, 18, 4],
    [input.copy.context, 40, 566, 880, 14, 1],
    [frame >= 140 ? input.copy.after : input.copy.before, 40, 588, 880, 14, 1],
    ...(frame >= 55 ? [outboundLabel] : []),
    ...(frame >= 56 ? [inboundLabel] : []),
  ];
  return <LabelSlots labels={labels} slotContexts={activeSlots} />;
}
