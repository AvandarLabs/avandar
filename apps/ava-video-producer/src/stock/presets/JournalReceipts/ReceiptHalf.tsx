import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getJournalGeometryFromFrame } from "./getJournalGeometryFromFrame";
import {
  RECEIPT_CUE,
  RECEIPT_STAGGER_FRAMES,
  REGISTER_CUE,
} from "./journalTiming";
import { ReceiptText } from "./ReceiptText";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";
/** Inputs for getReceiptTravel. */
type GetReceiptTravelArguments = {
  frame: number;
  index: number;
  motion: VideoMotion;
};

type Props = {
  receipt: Input["receipts"][number];
  index: number;
  input: Input;
  frame: number;
  accent: string;
};

/** A receipt's size and the pocket it leaves from, by fold direction. */
function _getReceiptSize(foldDirection: Input["foldDirection"]): {
  width: number;
  height: number;
  pocketX: number;
} {
  const horizontal = foldDirection === "horizontal";
  return {
    width: horizontal ? 150 : 260,
    height: horizontal ? 104 : 62,
    pocketX: horizontal ? 800 : 690,
  };
}

/**
 * When a receipt leaves its pocket and how far it has travelled, 0 to 1. Each
 * receipt registers on its entry's cue, as that fold starts to close.
 */
function _getReceiptTravel({
  frame,
  index,
  motion,
}: Readonly<GetReceiptTravelArguments>): { leaveAt: number; progress: number } {
  const leaveAt =
    RECEIPT_CUE + index * motion.scaleStagger(RECEIPT_STAGGER_FRAMES);
  return {
    leaveAt,
    progress: Motion.ramp({
      frame,
      at: leaveAt,
      dur: REGISTER_CUE - RECEIPT_CUE,
      easing: motion.travel.easing,
    }),
  };
}

type TravelPosition = {
  progress: number;
  pocketX: number;
  index: number;
  receiptX: number;
  receiptY: number;
};

function _getCanvasOffset({
  progress,
  pocketX,
  index,
  receiptX,
  receiptY,
}: Readonly<TravelPosition>) {
  return {
    x: Motion.mix({ t: progress, from: pocketX, to: receiptX }),
    y: Motion.mix({ t: progress, from: 280 + index * 12, to: receiptY }),
  };
}

function useReceiptPose({
  receipt,
  index,
  input,
  frame,
}: Readonly<Omit<Props, "accent">>) {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const entryIndex = input.entries.findIndex(propEq("id", receipt.entryId));
  const position = getJournalGeometryFromFrame({
    index: entryIndex,
    frame,
    direction: input.foldDirection,
    motion,
  });
  const { leaveAt, progress } = _getReceiptTravel({ frame, index, motion });
  if (frame < leaveAt) {
    return undefined;
  }
  const { width, height, pocketX } = _getReceiptSize(input.foldDirection);
  const canvasOffset = _getCanvasOffset({
    progress,
    pocketX,
    index,
    ...position,
  });
  return { position, width, height, canvasOffset };
}

/**
 * A receipt emerges from a separate pocket and registers at its referenced
 * entry.
 */
export function ReceiptHalf({
  receipt,
  index,
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const pose = useReceiptPose({ receipt, index, input, frame });
  if (!pose) {
    return undefined;
  }
  const { position, width, height, canvasOffset } = pose;
  return (
    <g
      data-receipt={receipt.entryId}
      data-target-x={position.receiptX}
      data-target-y={position.receiptY}
      transform={`translate(${canvasOffset.x} ${canvasOffset.y})`}
    >
      <SketchedShape
        shape={{
          kind: "path",
          d: `M0 0 h${width} v${height} h-${width} l4 -6 l-4 -6 z`,
        }}
        profile={tokens.sketch.shape}
        fill={tokens.color.elevated}
        stroke={accent}
      />
      <ReceiptText
        {...{ receipt, input, accent, index, width, height, canvasOffset }}
      />
    </g>
  );
}
