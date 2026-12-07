import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatchFrame } from "./BatchFrame/BatchFrame";
import { BatchFrameShared } from "./BatchFrame/BatchFrameShared/BatchFrameShared";
import { BatchMembers } from "./BatchMembers";
import { BatchReleaseCaption } from "./BatchReleaseCaption";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./BatchRelease.schema";
import type { ReactNode } from "react";

type Props = {
  batch: Input["batches"][number];
  index: number;
  input: Input;
  frame: number;
  accent: string;
};
/** Frames the first batch takes to cross the dispatch boundary. */
const FIRST_DISPATCH_FRAMES = 30;
/** Frames the later batch takes to cross the dispatch boundary. */
const LATER_DISPATCH_FRAMES = 18;
/** How far before its first member a batch starts to fade in. */
const LEAD_IN_FRAMES = 6;
/** A batch's cues and its position as it crosses the dispatch boundary. */
function _getBatchLayout({
  frame,
  index,
  motion,
}: Readonly<{
  frame: number;
  index: number;
  motion: VideoMotion;
}>) {
  const dispatchAt = index ? 128 : 82;
  const dispatchDuration = motion.scale(
    index ? LATER_DISPATCH_FRAMES : FIRST_DISPATCH_FRAMES,
  );
  return {
    start: index ? 94 : 18,
    completeAt: index ? 124 : 68,
    x: Motion.mix({
      t: Motion.ramp({
        frame,
        at: dispatchAt,
        dur: dispatchDuration,
        easing: motion.travel.easing,
      }),
      from: 70,
      to: 560,
    }),
  };
}
/**
 * The open cradle closes only when all its members have reached their slots.
 */
export function BatchEnvelope({
  batch,
  index,
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { start, completeAt, x } = _getBatchLayout({ frame, index, motion });
  const y = 210 + index * 200;
  return (
    <g opacity={motion.reveal(frame, start - LEAD_IN_FRAMES)}>
      <BatchFrame
        batchId={batch.id}
        isComplete={frame >= completeAt}
        x={x}
        y={y}
        width={BatchFrameShared.WIDTH}
        frame={frame}
        completeAt={completeAt}
        accent={accent}
      />
      <BatchMembers
        batchIndex={index}
        batch={batch}
        input={input}
        frame={frame}
        accent={accent}
        layout={{ x, y, start, completeAt }}
      />
      <BatchReleaseCaption
        frame={frame}
        completeAt={completeAt}
        x={x}
        y={y}
        batchIndex={index}
        text={input.releaseLabel}
      />
    </g>
  );
}
