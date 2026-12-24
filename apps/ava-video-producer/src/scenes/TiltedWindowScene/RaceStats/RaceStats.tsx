import { getSteadyProgress } from "../../../stock/primitives/getSteadyProgress/getSteadyProgress";
import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { TiltedWindowLayout } from "../TiltedWindowLayout";
import { type WindowStage } from "../WindowMotion/WindowMotion.types";
import { RaceBadge } from "./RaceBadge";
import { RaceCounter } from "./RaceCounter";
import { RaceLabel } from "./RaceLabel";
import { RaceStat } from "./RaceStat";
import { type StatLineProps } from "./RaceStatsShared/RaceStatsShared.types";
import type { RaceColumn, TiltedWindowSceneProps } from "../../scenes.types";
import type { CSSProperties, ReactNode } from "react";

type Props = TiltedWindowSceneProps & {
  width: number;
  height: number;
  column: RaceColumn;
  side: number;
  labelsAt: number;
  /** The frame the plan names for the lines to appear, if it names one. */
  labelsCue: number | undefined;
  stage: WindowStage;
};

/**
 * How the lines fade in: from nothing on `labelsAt`, or on the plan's own cue.
 * They are not drawn before a cue and already show on it, whatever curve the
 * theme names, so the same fade starts one frame ahead of it.
 */
function _getArrivalStyle({
  frame,
  labelsAt,
  labelsCue,
  motion,
}: Readonly<
  Pick<Props, "frame" | "labelsAt" | "labelsCue"> & {
    motion: WindowStage["motion"];
  }
>): CSSProperties | undefined {
  if (labelsCue === undefined) {
    return motion.enter(frame, labelsAt, { y: 0 });
  }
  return frame < labelsCue
    ? undefined
    : {
        opacity: getSteadyProgress({
          frame,
          from: labelsCue - 1,
          to: labelsCue - 1 + motion.panel,
          easing: motion.entrance.easing,
        }),
      };
}

/** How far the lines have faded out with the windows' exit. */
function _getExitOpacity({
  frame,
  exit,
  motion,
}: Readonly<
  Pick<Props, "frame" | "exit"> & { motion: WindowStage["motion"] }
>): number {
  return exit
    ? 1 -
        motion.ramp(
          frame,
          exit.atFrame + 1,
          motion.chip,
          motion.dissolve.easing,
        )
    : 1;
}

/**
 * One column's label, counter and stat, outside the flipping card, in the
 * `text.stage.windowHeadline` weight. The counter turns from the foreground
 * to the brand colour as it finishes. The counter and stat are left out of a
 * pair that hides its metrics.
 */
export function RaceStats({
  frame,
  column,
  side,
  width,
  height,
  badge,
  labelsAt,
  labelsCue,
  exit,
  stage: { motion },
  showPairMetrics,
}: Props): ReactNode {
  const { fontWeight } = useVideoTokens().text.stage.windowHeadline;
  const arrive = _getArrivalStyle({ frame, labelsAt, labelsCue, motion });
  if (!arrive) {
    return null;
  }
  const hasMetrics = TiltedWindowLayout.hasPairMetrics({ showPairMetrics });
  const ownBadge = side === 1 ? badge : undefined;
  const line: StatLineProps = { width, height, side, fontWeight, arrive };
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        opacity: _getExitOpacity({ frame, exit, motion }),
      }}
    >
      <RaceLabel {...line} label={column.label} badge={ownBadge} />
      {ownBadge ? <RaceBadge {...line} badge={ownBadge} /> : null}
      {hasMetrics ? (
        <RaceCounter
          {...line}
          frame={frame}
          counter={column.counter}
          motion={motion}
        />
      ) : null}
      {hasMetrics && column.stat ? (
        <RaceStat {...line} stat={column.stat} />
      ) : null}
    </div>
  );
}
