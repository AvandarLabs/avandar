import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getShuttleBand, getWeaveStagger } from "../weaveGeometryHelpers";
import { WeftBandAndCrossings } from "./WeftBandAndCrossings/WeftBandAndCrossings";
import type { Input } from "../ContributionWeave.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  contributor: Input["weft"][number];
  index: number;
  input: Input;
  frame: number;
  id: string;
};

type PatternOptions = {
  contributor: Readonly<Props>["contributor"];
  index: Readonly<Props>["index"];
  input: Readonly<Props>["input"];
  frame: Readonly<Props>["frame"];
  id: Readonly<Props>["id"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

type PatternResult = Omit<
  ComponentProps<typeof WeftBandAndCrossings>,
  "contributor" | "input"
>;

/** Samples the weave shuttle pattern state for the current authored frame. */
function _getWeaveShuttlePatternState({
  contributor,
  index,
  input,
  frame,
  id,
  motion,
}: Readonly<PatternOptions>): PatternResult {
  const pattern = `url(#${id}-band-${input.warp.length + index})`;
  const clipId = `${id}-shuttle-${index}`;
  const band = getShuttleBand(input, index, frame, motion);
  const end = {
    x: 300,
    y: band.y,
    width: 30,
    height: band.height,
    fill: pattern,
  };
  const label = {
    text: contributor.label,
    x: 40,
    y: band.y + band.height / 2 - 3,
    width: 240,
    fontSize: 12 as const,
    maxLines: 3,
    breakLongWords: true,
    normalizeWhitespace: true,
  };
  const crossingProps = { row: index, weft: contributor, input, id };
  return { pattern, clipId, band, end, label, crossingProps };
}

/** A single clipped shuttle pass reveals alternating over-under patches. */
export function WeaveShuttle({
  contributor,
  index,
  input,
  frame,
  id,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { pattern, clipId, band, end, label, crossingProps } =
    _getWeaveShuttlePatternState({
      contributor,
      index,
      input,
      frame,
      id,
      motion,
    });
  return (
    <g
      opacity={getSteadyProgress({
        frame,
        from: 11,
        to: Math.min(
          36,
          12 + motion.scale(10) + index * getWeaveStagger(motion),
        ),
        easing: motion.reveal.easing,
      })}
    >
      <WeftBandAndCrossings
        contributor={contributor}
        input={input}
        pattern={pattern}
        clipId={clipId}
        band={band}
        end={end}
        label={label}
        crossingProps={crossingProps}
      />
    </g>
  );
}
