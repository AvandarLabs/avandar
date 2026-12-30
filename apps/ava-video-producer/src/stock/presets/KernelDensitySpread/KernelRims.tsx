import { useId } from "react";
import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { KERNEL_CUES } from "./kernelCues.constants";
import { PLOT } from "./kernelPlaces.constants";
import { KernelRim } from "./KernelRim";
import type { Input } from "./KernelDensitySpread.schema";
import type { ReactNode } from "react";

type Props = {
  points: Input["points"];
  radius: number;
  shares: readonly number[];
  frame: number;
  accent: string;
};

/**
 * How far each point reaches. A circle takes the color of the field while its
 * point adds its part. Circles end at the edge of the plot.
 */
export function KernelRims({
  points,
  radius,
  shares,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const clipId = useId();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  return (
    <CueFadeIn
      frame={frame}
      cue={KERNEL_CUES.rims}
      last={KERNEL_CUES.rimsWhole}
      step="reveal"
    >
      <clipPath id={clipId}>
        <rect x={PLOT.x} y={PLOT.y} width={PLOT.size} height={PLOT.size} />
      </clipPath>
      <g clipPath={`url(#${clipId})`} fill="none">
        {points.map((point) => {
          return (
            <KernelRim
              key={point.id}
              {...{ point, radius }}
              color={quiet}
              data-kernel-boundary={point.id}
            />
          );
        })}
        {points.map((point, index) => {
          return shares[index] > 0 ? (
            <KernelRim
              key={point.id}
              {...{ point, radius }}
              color={accent}
              opacity={shares[index]}
              data-kernel-added={point.id}
            />
          ) : undefined;
        })}
      </g>
    </CueFadeIn>
  );
}
