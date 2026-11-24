import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { InferredLayoutHeading } from "./InferredLayoutHeading";
import type { Input } from "../PdfGridReconstruction.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** Page, evidence and result captions keep their own readable rails. */
export function GridSceneHeadings({ input }: Readonly<Props>): ReactNode {
  const contextSlot = useStockWrappedTextSlot("copy.context");
  const evidenceSlot = useStockWrappedTextSlot("evidenceLabel");
  const sourceSlot = useStockWrappedTextSlot("copy.source");
  const resultSlot = useStockWrappedTextSlot("copy.result");
  return (
    <g>
      {" "}
      <LabelSlots
        labels={[
          [input.copy.context, 52, 42, 856, 18, 2],
          [input.evidenceLabel, 52, 82, 856, 14, 2],
          [input.copy.source, 52, 146, 400, 14, 3],
          [input.copy.result, 508, 146, 400, 14, 3],
        ]}
        slotContexts={[contextSlot, evidenceSlot, sourceSlot, resultSlot]}
      />
      {input.signal === "whitespace" ? <InferredLayoutHeading /> : undefined}
    </g>
  );
}
