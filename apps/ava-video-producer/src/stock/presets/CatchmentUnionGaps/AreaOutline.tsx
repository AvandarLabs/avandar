import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { AreaStyle } from "./useAreaStyles";
import type { ReactNode } from "react";

type Props = {
  id: string;
  points: string;
  style: AreaStyle;
  frame: number;
  /** When it comes, and when it stands under every theme. */
  cue: number;
  last: number;
  accent: string;
  isAnswering: boolean;
  /** How far the common area has taken over. */
  progress: number;
};

/**
 * One area in its own line, heavier while it answers on a home. Under the
 * common area the line is thin and quiet and keeps its dashes.
 */
export function AreaOutline({
  id,
  points,
  style,
  frame,
  cue,
  last,
  accent,
  isAnswering,
  progress,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const usualWidth = useCappedStroke("default");
  const answerWidth = useCappedStroke("emphasis");
  const quietWidth = useCappedStroke("hairline");
  const shape = { kind: "path", d: `M${points}Z` } as const;
  const profile = sketch.shape;
  return (
    <CueFadeIn
      {...{ frame, cue, last }}
      data-catchment-outline={id}
      step="reveal"
    >
      {progress < 1 ? (
        <g opacity={1 - progress}>
          <SteadyShape
            {...{ shape, profile, ...style }}
            strokeWidth={isAnswering ? answerWidth : usualWidth}
          />
        </g>
      ) : undefined}
      {progress > 0 ? (
        <g opacity={progress} data-inner-outline={id}>
          <SteadyShape
            {...{ shape, profile, ...style }}
            stroke={quiet}
            strokeWidth={quietWidth}
          />
        </g>
      ) : undefined}
    </CueFadeIn>
  );
}
