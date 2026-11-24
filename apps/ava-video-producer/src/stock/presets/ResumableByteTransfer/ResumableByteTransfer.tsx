import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ByteChunk } from "./ByteChunk/ByteChunk";
import { ByteCounters } from "./ByteCounters";
import { ByteTransferGeometry } from "./ByteTransferGeometry";
import { getByteTransferFromFrame } from "./getByteTransferFromFrame";
import { getByteTransferTextSlots } from "./getByteTransferTextSlots";
import { RetryCheckpoint } from "./RetryCheckpoint";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ResumableByteTransfer.schema";
import type { ReactNode } from "react";
/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };
/**
 * Confirm a prefix, interrupt one segment, then resume at its durable offset.
 */
export function ResumableByteTransfer({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getByteTransferTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <TransferContent input={input} frame={frame} accent={accent} />
    </StockTextSlotsContext.Provider>
  );
}
function TransferContent({
  input,
  frame,
  accent,
}: Readonly<Pick<Props, "input" | "frame" | "accent">>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const transfer = getByteTransferFromFrame({ motion, input, frame });
  const checkpoint = ByteTransferGeometry.retry(input).checkpoint;
  return (
    <g data-resume-offset={input.acknowledgedBytes}>
      <ByteFileHeading label={input.file.label} />
      <RetryCheckpoint
        label={input.labels.retry}
        checkpoint={checkpoint}
        frame={frame}
      />
      <SketchedShape
        shape={{ kind: "path", d: "M900 207 V407 l-5 -8 m5 8 l5 -8" }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        fill="none"
      />
      {transfer.chunks.map((chunk) => {
        return (
          <ByteChunk
            key={chunk.start}
            chunk={chunk}
            input={input}
            frame={frame}
            accent={accent}
          />
        );
      })}
      <ByteCounters
        input={input}
        confirmed={transfer.confirmed}
        remaining={transfer.remaining}
      />
    </g>
  );
}

function ByteFileHeading({ label }: Readonly<{ label: string }>): ReactNode {
  const slot = useStockWrappedTextSlot("file.label");
  return (
    <LabelSlots
      slotContexts={[slot]}
      labels={[[label, slot.x, slot.y, slot.width, 20, slot.maxLines]]}
    />
  );
}
