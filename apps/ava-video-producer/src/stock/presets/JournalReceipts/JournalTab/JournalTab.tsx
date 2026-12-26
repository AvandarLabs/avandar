import { propEq } from "@avandar/utils";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getJournalGeometryFromFrame } from "../getJournalGeometryFromFrame";
import { CLOSE_FRAMES, TRAVEL_FRAMES } from "../journalTimingHelpers";
import { JournalFoldFace } from "./JournalFoldFace";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "../JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = {
  entry: Input["entries"][number];
  index: number;
  input: Input;
  frame: number;
  accent: string;
  /** The frame each receipt departs on, in authored order. */
  departures: readonly number[];
};

/** How far a raised tab stands out from its note. */
const RISE = 28;

/** Where the dot of a note's state stays clear of its words and receipt. */
const STATE_DOTS: Record<
  Input["foldDirection"],
  Readonly<{ cx: number; cy: number }>
> = {
  horizontal: { cx: 138, cy: 7 },
  vertical: { cx: 6, cy: 54 },
};

/** A tab starts to close once its own receipt has docked, and never before. */
function _getClosingProgress({
  frame,
  input,
  entry,
  departures,
  motion,
}: Readonly<
  Omit<Props, "index" | "accent"> & { motion: VideoMotion }
>): number {
  const receiptIndex = input.receipts.findIndex(propEq("entryId", entry.id));
  if (receiptIndex < 0) {
    return 0;
  }
  const from = departures[receiptIndex] + TRAVEL_FRAMES;
  return getSteadyProgress({
    frame,
    from,
    to: from + Math.min(CLOSE_FRAMES, motion.scale(CLOSE_FRAMES)),
    easing: motion.entrance.easing,
  });
}

/** An unmatched fold stays raised even after every supplied receipt arrives. */
export function JournalTab({
  entry,
  index,
  input,
  frame,
  accent,
  departures,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { x, y, width, height, receiptX, receiptY } =
    getJournalGeometryFromFrame({
      index,
      frame,
      direction: input.foldDirection,
      motion,
    });
  const closing = _getClosingProgress({
    ...{ entry, input, frame, departures, motion },
  });
  const rise = RISE * (1 - closing);
  const isClosed = closing === 1;
  return (
    <g
      data-journal-entry={entry.id}
      data-tab-rise={rise}
      data-target-x={receiptX}
      data-target-y={receiptY}
      transform={`translate(${x} ${y})`}
    >
      <JournalFoldFace
        {...{ entry, index, input, frame, accent }}
        {...{ isClosed, rise, width, height }}
        canvasOffset={{ x, y }}
      />
      <circle
        {...STATE_DOTS[input.foldDirection]}
        r={3}
        fill={isClosed ? accent : tokens.color.highlight}
      />
    </g>
  );
}
