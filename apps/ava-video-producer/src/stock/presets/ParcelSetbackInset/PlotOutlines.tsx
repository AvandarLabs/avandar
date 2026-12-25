import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { SETBACK_CUES } from "./setbackCues.constants";
import type { Plot } from "./getPlotsFromInput";
import type { ReactNode } from "react";

type Props = { plots: readonly Plot[]; frame: number; accent: string };

/** The heaviest outline that leaves a narrow strip visible. */
const HEAVIEST = 3;

/** Every plot as it was at first. */
export function PlotOutlines({
  plots,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const strokeWidth = Math.min(useCappedStroke("default"), HEAVIEST);
  return (
    <CueFadeIn
      frame={frame}
      cue={SETBACK_CUES.plots}
      last={SETBACK_CUES.plotsDrawn}
      step="reveal"
    >
      {plots.map(({ id, box }) => {
        return (
          <SteadyRect
            key={id}
            data-original-parcel={id}
            {...box}
            fill="none"
            stroke={quiet}
            strokeWidth={strokeWidth}
          />
        );
      })}
    </CueFadeIn>
  );
}
