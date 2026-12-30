import { Motion } from "../../motion";
import { getSteadyProgress } from "../../stock/primitives/getSteadyProgress/getSteadyProgress";
import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import { useVideoShapeScales } from "../../videoTheme/useVideoShapeScales";
import {
  useVideoTheme,
  useVideoTokens,
} from "../../videoTheme/videoThemeHelpers";
import { SceneGeometry } from "../layout/SceneGeometry";
import { TextLayout } from "../layout/TextLayout";
import { getMetricInksFromScene } from "./getMetricInksFromScene";
import { MetricLayout } from "./MetricLayout";
import type { MetricSceneProps as Props } from "../scenes.types";
import type { MetricCard } from "./MetricCard/MetricCard";
import type { ComponentProps } from "react";

type ResolvedMetricInput = Props &
  Required<
    Pick<
      Props,
      | "width"
      | "height"
      | "from"
      | "precision"
      | "countAtFrame"
      | "countDurationInFrames"
      | "settled"
    >
  >;
/** Fits the metric stack and samples its displayed figure. */
function _makeMetricStateFromScene({
  input,
  tokens,
  motion,
  scales,
  lineHeights,
}: Readonly<MetricStateOptions>): ComponentProps<typeof MetricCard> {
  const { width, height, title, kicker } = input;
  const bounds = SceneGeometry.sceneBounds({
    width,
    height,
    hasHeading: Boolean(title || kicker),
  });
  const layout = MetricLayout.fitContent({
    props: input,
    bounds,
    text: tokens.text,
  });
  const display = _getMetricDisplayFromFrame({ ...input, motion });

  return {
    ...input,
    unit: input.unit,
    tokens,
    motion,
    scales,
    lineHeights,
    scene: tokens.color.scene,
    inks: getMetricInksFromScene({
      scene: tokens.color.scene,
      isSettled: input.settled,
    }),
    bounds,
    layout,
    display,
    // Room for every value of the count, so what stands beside it stays put.
    widestDisplay: input.settled
      ? TextLayout.getCounterRangeEnvelope({
          from: input.from,
          to: input.value,
          precision: input.precision,
          fontSize: layout.numberSize,
          role: tokens.text.stage.figure,
        }).widestText
      : undefined,
  };
}

/** Rejects invalid metric count timing and starting values. */
function _assertMetricTiming({
  from,
  countAtFrame,
  countDurationInFrames,
}: Readonly<{
  from: number;
  countAtFrame: number;
  countDurationInFrames: number;
}>): void {
  SceneGeometry.assertFinite({
    value: from,
    name: "metric from",
  });
  SceneGeometry.assertFrame({
    value: countAtFrame,
    name: "countAtFrame",
  });
  SceneGeometry.assertFrame({
    value: countDurationInFrames,
    name: "countDurationInFrames",
  });
  if (!countDurationInFrames) {
    throw new Error("countDurationInFrames must be positive");
  }
}

type GetMetricDisplayFromFrameArgs = {
  frame: number;
  countAtFrame: number;
  countDurationInFrames: number;
  motion: ReturnType<typeof useVideoMotion>;
  from: number;
  value: number;
  precision: number;
  settled: boolean;
};

/**
 * How far the count has come. A settled number goes one way and stops at its
 * end also on a theme curve that turns back or swings past.
 */
function _getCountProgress({
  frame,
  countAtFrame,
  countDurationInFrames,
  motion,
  settled,
}: Readonly<
  Pick<
    GetMetricDisplayFromFrameArgs,
    "frame" | "countAtFrame" | "countDurationInFrames" | "motion" | "settled"
  >
>): number {
  const { easing } = motion.reveal;
  return settled
    ? getSteadyProgress({
        frame,
        from: countAtFrame,
        to: countAtFrame + countDurationInFrames,
        easing,
      })
    : motion.ramp(frame, countAtFrame, countDurationInFrames, easing);
}

/** Formats the interpolated metric value at one frame. */
function _getMetricDisplayFromFrame({
  from,
  value,
  precision,
  ...count
}: Readonly<GetMetricDisplayFromFrameArgs>): string {
  return TextLayout.formatMetric({
    value: Motion.mix({
      t: _getCountProgress(count),
      from,
      to: value,
    }),
    precision,
  });
}

/** Keeps metric validation and theme reads in their original order. */
export function useMetricScene({
  input,
}: Readonly<{ input: ResolvedMetricInput }>): ComponentProps<
  typeof MetricCard
> {
  const { from, countAtFrame, countDurationInFrames } = input;

  _assertMetricTiming({ from, countAtFrame, countDurationInFrames });
  const tokens = useVideoTokens();
  const motion = useVideoMotion();
  const scales = useVideoShapeScales();
  const lineHeights = useVideoTheme().mantine.lineHeights;

  return _makeMetricStateFromScene({
    input,
    tokens,
    motion,
    scales,
    lineHeights,
  });
}

type MetricStateOptions = {
  input: ResolvedMetricInput;
  tokens: ReturnType<typeof useVideoTokens>;
  motion: ReturnType<typeof useVideoMotion>;
  scales: ReturnType<typeof useVideoShapeScales>;
  lineHeights: ReturnType<typeof useVideoTheme>["mantine"]["lineHeights"];
};
