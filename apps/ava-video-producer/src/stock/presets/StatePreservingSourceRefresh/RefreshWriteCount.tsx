import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { useStatePreservingSourceRefreshPresentation } from "./useStatePreservingSourceRefreshPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useStatePreservingSourceRefreshPresentation>,
  "frame" | "writes" | "tokens" | "scales"
>;
/** Render the refresh write count. */
export function RefreshWriteCount({
  frame,
  writes,
  tokens,
  scales,
}: Readonly<Props>): ReactNode {
  const writeSlot = useStockWrappedTextSlot("writeCount");
  const countText = String(frame >= 139 ? writes : 0);
  return (
    <g data-write-count={frame >= 139 ? writes : 0}>
      <SketchedShape
        shape={{ kind: "path", d: "M720 559 l12 -12 l5 5 l-12 12 l-7 2 Z" }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.accentAlt}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      <LabelSlots
        labels={[[countText, 755, 566, 145, 16, 1]]}
        slotContexts={[
          {
            ...writeSlot,
            text: countText,
            envelopeTexts: writes === 0 ? undefined : [String(writes), "0"],
          },
        ]}
      />
    </g>
  );
}
