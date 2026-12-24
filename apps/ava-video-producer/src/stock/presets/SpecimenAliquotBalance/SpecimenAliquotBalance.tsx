import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AliquotCaption } from "./AliquotCaption";
import { AliquotEquation } from "./AliquotEquation";
import { AliquotLedger } from "./AliquotLedger";
import { AliquotTubes } from "./AliquotTubes";
import { getAliquotAnimation } from "./getAliquotAnimation";
import { useAliquotLayout } from "./useAliquotLayout";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";
/** Authored sample volumes and explicit frame. */
export type Props = GraphicProps & { input: Input };

const OPENING = { start: 12, end: 33, latestStart: 18, stagger: 2 };
/** The balance has to be readable this soon after it appears. */
const BALANCE_FRAMES = 8;

/** How far a part has appeared, first seen on its cue. */
function _getOpacity({
  frame,
  motion,
  cue,
  latest,
}: Readonly<{
  frame: number;
  motion: Pick<VideoMotion, "hero" | "reveal">;
  cue: number;
  /** The frame by which it is whole under any theme. */
  latest: number;
}>): number {
  // Between two frames nothing of it shows early either.
  return frame < cue
    ? 0
    : getSteadyProgress({
        frame,
        from: cue - 1,
        to: Math.min(cue - 1 + motion.hero, latest),
        easing: motion.reveal.easing,
      });
}

/** How far each part of the opening has appeared, by its place in it. */
function _getOpeningOpacity({
  index,
  ...at
}: Readonly<{
  frame: number;
  motion: VideoMotion;
  index: number;
}>): number {
  // A theme with neither tempo nor stagger gives no number at all here.
  const stagger = index * at.motion.scaleStagger(OPENING.stagger) || 0;
  const cue = Math.min(OPENING.start + stagger, OPENING.latestStart);
  return _getOpacity({ ...at, cue, latest: OPENING.end });
}

/**
 * Divides one specimen among its children, one child at a time, so that each
 * gain can be read against what the parent has lost.
 */
export function SpecimenAliquotBalance({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const layout = useAliquotLayout(input);
  const animation = getAliquotAnimation({ input, frame, motion });
  const { transferred, remainder } = animation;
  const { balanceAt } = animation.schedule;
  const getOpeningOpacity = (index: number) => {
    return _getOpeningOpacity({ frame, motion, index });
  };
  return (
    <g>
      <g data-opening="caption" opacity={getOpeningOpacity(0)}>
        <AliquotCaption input={input} />
      </g>
      <AliquotTubes
        {...{ input, frame, accent, motion, animation, layout }}
        getOpacity={getOpeningOpacity}
      />
      <g
        data-opening="ledger"
        opacity={getOpeningOpacity(input.aliquots.length)}
      >
        <AliquotLedger
          {...{ input, transferred, remainder, layout: layout.ledger }}
        />
      </g>
      {input.showEquation && frame >= balanceAt ? (
        <AliquotEquation
          {...{ input, tubeXs: layout.tubeXs, type: layout.equation }}
          opacity={_getOpacity({
            frame,
            motion,
            cue: balanceAt,
            latest: balanceAt + BALANCE_FRAMES,
          })}
        />
      ) : undefined}
    </g>
  );
}
