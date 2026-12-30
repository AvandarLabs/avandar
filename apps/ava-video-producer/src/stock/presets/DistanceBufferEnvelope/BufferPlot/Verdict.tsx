import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { BUFFER_CUES } from "../bufferCues.constants";
import { MARK_REACH } from "../bufferLayout.constants";
import { MarkKey } from "../MarkKey";
import { SmallMark } from "../SmallMark";
import { BeyondMark } from "./BeyondMark";
import type { BufferPlace } from "../getBufferPlaces";
import type { BufferInks } from "../useBufferInks";
import type { ReactNode } from "react";

type Props = {
  place: BufferPlace;
  frame: number;
  inks: BufferInks;
  /** Whether nothing covers its number. */
  isNumbered: boolean;
};

/**
 * What the closed circle makes of a location: a filled disc says inside, and
 * an empty square says beyond.
 */
export function Verdict({
  place: { index, isInside, point },
  frame,
  inks: { ground, inside, beyond, onGround, onInside },
  isNumbered,
}: Readonly<Props>): ReactNode {
  return (
    <CueFadeIn
      data-judged={isInside ? "inside" : "outside"}
      frame={frame}
      cue={BUFFER_CUES.judge}
      last={BUFFER_CUES.judged}
      step="reveal"
    >
      {isInside ? (
        <SmallMark
          shape={{ kind: "circle", cx: point.x, cy: point.y, r: MARK_REACH }}
          fill={inside}
          stroke={inside}
        />
      ) : (
        <BeyondMark point={point} fill={ground} stroke={beyond} />
      )}
      {isNumbered ? (
        <MarkKey
          {...{ point, index }}
          part="verdict"
          ink={isInside ? onInside : onGround}
          fill={isInside ? inside : ground}
        />
      ) : undefined}
    </CueFadeIn>
  );
}
