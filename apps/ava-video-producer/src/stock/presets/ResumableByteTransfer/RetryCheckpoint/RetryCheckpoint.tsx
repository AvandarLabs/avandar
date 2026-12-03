import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ByteTransferGeometry as geometry } from "../ByteTransferGeometry";
import { RetryCaptionLink } from "./RetryCaptionLink";
import type { ReactNode } from "react";

type Props = { label: string; checkpoint: number; frame: number };
/** A complete bounded caption connects to the exact acknowledged byte. */
export function RetryCheckpoint({
  label,
  checkpoint,
  frame,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const caption = useStockWrappedTextSlot("labels.retry");
  const captionX = caption.x;
  return (
    <g opacity={motion.ramp(frame, 56, motion.scale(10))}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${checkpoint} ${geometry.checkpointTop} V${geometry.checkpointBottom}`,
        }}
        profile={tokens.sketch.shape}
        data-checkpoint-line="true"
        stroke={tokens.color.highlight}
        strokeDasharray={atomic.dash.spaced.join(" ")}
      />
      <LabelSlots
        slotContexts={[caption]}
        labels={[
          [label, captionX, caption.y, caption.width, 16, caption.maxLines],
        ]}
      />
      <RetryCaptionLink captionX={captionX} checkpoint={checkpoint} />
    </g>
  );
}
