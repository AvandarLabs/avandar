import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { KERNEL_CUES } from "./kernelCues.constants";
import { usePaintedWidth } from "./usePaintedWidth";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  /** The value before the change. */
  initial: string;
  x: number;
  y: number;
  fontSize: FitTextSize;
  frame: number;
  fits: Readonly<{ initial: TextFitHint; arrow: TextFitHint }>;
  /** Paints the value as it is on this frame, from a place on. */
  children: (x: number) => ReactNode;
};

const ROOM_WIDTH = 120;
/** The free space on each side of the arrow, as a share of the type size. */
const GAP_SHARE = 0.45;

/**
 * A value that changes with the radius. Where it started stays, and from the
 * frame on which the radius sets out, the value it has now follows an arrow.
 */
export function KernelChange({
  initial,
  x,
  y,
  fontSize,
  frame,
  fits,
  children,
}: Readonly<Props>): ReactNode {
  const room = { width: ROOM_WIDTH, maxLines: 1, y, bottom: y + 8 };
  const gap = fontSize * GAP_SHARE;
  const arrowX =
    x + usePaintedWidth({ room: { ...room, text: initial }, fontSize }) + gap;
  const arrowWidth = usePaintedWidth({
    room: { ...room, text: "→" },
    fontSize,
  });
  return (
    <>
      <LabelInRoom
        {...{ ...room, x, fontSize }}
        text={initial}
        fit={fits.initial}
      />
      <CueFadeIn
        frame={frame}
        cue={KERNEL_CUES.spread}
        last={KERNEL_CUES.valuesWhole}
        step="reveal"
      >
        <LabelInRoom
          {...{ ...room, x: arrowX, fontSize }}
          text="→"
          fit={fits.arrow}
        />
        {children(arrowX + arrowWidth + gap)}
      </CueFadeIn>
    </>
  );
}
