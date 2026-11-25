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

type ReceiptFrameState = {
  width: number;
  height: number;
  receiptX: number;
  receiptY: number;
  currentX: number;
  currentY: number;
};

type GetReceiptFrameStateOptions = {
  receipt: Input["receipts"][number];
  index: number;
  input: Input;
  frame: number;
  motion: VideoMotion;
};

function _getReceiptFrameState({
  receipt,
  index,
  input,
  frame,
  motion,
}: Readonly<GetReceiptFrameStateOptions>): ReceiptFrameState | undefined {
  const entryIndex = input.entries.findIndex(propEq("id", receipt.entryId));
  const { receiptX, receiptY } = getJournalGeometryFromFrame({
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
  return {
    width,
    height,
    receiptX,
    receiptY,
    currentX: Motion.mix({ t: progress, from: pocketX, to: receiptX }),
    currentY: Motion.mix({ t: progress, from: 280 + index * 12, to: receiptY }),
  };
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
  const motion = GraphicThemeHooks.useGraphicMotion();
  const state = _getReceiptFrameState({ receipt, index, input, frame, motion });
  if (!state) {
    return undefined;
  }
  return (
    <g
      data-receipt={receipt.entryId}
      data-target-x={state.receiptX}
      data-target-y={state.receiptY}
      transform={`translate(${state.currentX} ${state.currentY})`}
    >
      <SketchedShape
        shape={{
          kind: "path",
          d: `M0 0 h${state.width} v${state.height} h-${state.width} l4 -6 l-4 -6 z`,
        }}
        profile={tokens.sketch.shape}
        fill={tokens.color.elevated}
        stroke={accent}
      />
      <ReceiptText
        receiptIndex={index}
        input={input}
        accent={accent}
        width={state.width}
      />
    </g>
  );
}
