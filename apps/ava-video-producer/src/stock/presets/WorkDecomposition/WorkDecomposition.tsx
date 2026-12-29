import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWorkPartitionFromInput } from "./getWorkPartitionFromInput";
import { OriginalWorkSlab } from "./OriginalWorkSlab";
import { WorkCutLines } from "./WorkCutLines";
import { WorkNames } from "./WorkNames";
import { WorkParentTitle } from "./WorkParentTitle";
import { WorkPiece } from "./WorkPiece";
import {
  getSeparationFromSchedule,
  getWorkSchedule,
} from "./workScheduleHelpers";
import { WorkSlabBracket } from "./WorkSlabBracket";
import { WorkTotal } from "./WorkTotal";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./WorkDecomposition.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};

/** The whole fades in from its first cue and stands before the first cut. */
const INTRO = { cue: 12, frames: 24 };

function _getIntroOpacity({
  frame,
  motion,
}: Readonly<{ frame: number; motion: VideoMotion }>): number {
  return getSteadyProgress({
    frame,
    from: INTRO.cue,
    to: INTRO.cue + Math.min(motion.scale(INTRO.frames), INTRO.frames),
    easing: motion.reveal.easing,
  });
}

/**
 * A slab of work is cut into pieces as large as their effort. Every piece
 * keeps its area while the gutters open, and its name stands in it or in a
 * list by the same letter.
 */
export function WorkDecomposition({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const pieces = getWorkPartitionFromInput(input);
  const schedule = getWorkSchedule({ numItems: pieces.length, motion });
  const separation = getSeparationFromSchedule({ frame, schedule, motion });
  const colors = pieces.map((_piece, index) => {
    return index % 2 === 0 ? accent : color.accentAlt;
  });
  const { cuts } = schedule;
  return (
    <g opacity={_getIntroOpacity({ frame, motion })}>
      <WorkSlabBracket />
      <OriginalWorkSlab accent={accent} separation={separation} />
      {pieces.map((piece, index) => {
        return (
          <WorkPiece
            key={piece.id}
            {...{ frame, piece, separation }}
            color={colors[index]}
            parentLabel={input.parentLabel}
            // The last cut seals both of the pieces it leaves.
            sealedAt={cuts[Math.min(index, cuts.length - 1)].end}
          />
        );
      })}
      <WorkCutLines
        {...{ frame, pieces, accent, schedule, separation }}
        layout={input.partitionLayout}
      />
      <WorkParentTitle text={input.parentLabel} />
      <WorkTotal {...{ input, accent }} />
      <WorkNames {...{ frame, input, accent, pieces, colors, schedule }} />
    </g>
  );
}
