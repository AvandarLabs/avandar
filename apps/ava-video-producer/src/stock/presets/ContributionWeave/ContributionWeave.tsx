import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ContributionWeaveDefinitions } from "./ContributionWeaveDefinitions/ContributionWeaveDefinitions";
import { ContributionWeaveWarpLayer } from "./ContributionWeaveWarpLayer/ContributionWeaveWarpLayer";
import { WeaveCaptions } from "./WeaveCaptions";
import { WeaveShuttle } from "./WeaveShuttle/WeaveShuttle";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ContributionWeave.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = GraphicProps & { input: Input };

const LOOM = { x: 320, y: 180, width: 550, height: 300 } satisfies Pick<
  ComponentProps<"rect">,
  "x" | "y" | "width" | "height"
>;

/** Distinct bands interlock by alternating visible crossing ownership. */
export function ContributionWeave({
  frame,
  accent,
  id,
  input,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const colors = [accent, tokens.color.accentAlt, tokens.color.highlight];
  const warpProps = { numWarp: input.warp.length, input, frame, id };
  const shuttleProps = { input, frame, id };
  return (
    <g>
      <SteadyRect
        {...LOOM}
        rx={scales.corner(tokens.corner.card)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        opacity={getSteadyProgress({
          frame,
          from: 11,
          to: 11 + Math.max(1, Math.min(25, motion.word)),
          easing: motion.reveal.easing,
        })}
      />
      <ContributionWeaveDefinitions {...{ input, id, colors }} />
      <ContributionWeaveWarpLayer input={input} warpProps={warpProps} />
      {input.weft.map((contributor, index) => {
        return (
          <WeaveShuttle
            key={contributor.id}
            contributor={contributor}
            index={index}
            {...shuttleProps}
          />
        );
      })}
      {input.showLabels && frame >= 12 ? (
        <WeaveCaptions copy={input.copy} frame={frame} />
      ) : undefined}
    </g>
  );
}
