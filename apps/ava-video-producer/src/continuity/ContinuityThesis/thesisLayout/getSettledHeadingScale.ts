import { CONTINUITY_STAGE } from "../../continuityStage";
import { getHeadingBottom } from "./getHeadingBottom";
import { getStageCopyFromText } from "./getStageCopyFromText";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";
import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";
import type { HeadingPlace } from "./getHeadingBottom";
import type { ThesisLayout } from "./getThesisLayoutFromContent";

/** Each step a title gets smaller by until it fits, and the last one. */
const SHRINK_STEP = 0.02;
const NUM_SHRINK_STEPS = 45;

/**
 * The share of its size a settled statement's title and subtitle are drawn at:
 * 1, unless their letters would come so near the first row of the statement
 * that the subtitle reads as one of its lines: nearer than its own type size.
 */
export function getSettledHeadingScale({
  beat: { title, subtitle },
  stage,
  place,
  statement: {
    lines: [{ rows, baseline }],
  },
}: Readonly<{
  beat: Pick<ContinuityBeat, "title" | "subtitle">;
  stage: ResolvedVideoSemantic["text"]["stage"];
  place: HeadingPlace;
  /** Where the statement below the title stands. */
  statement: ThesisLayout;
}>): number {
  const statementTop = rows[0].top + baseline - rows[0].above;
  const fitsAt = (scale: number): boolean => {
    const [heading, below] = [
      { text: title, role: stage.heading },
      { text: subtitle, role: stage.subtitle },
    ].map(({ text, role }) => {
      return getStageCopyFromText({
        text,
        role,
        fontSize: role.fontSize * scale,
        width: CONTINUITY_STAGE.width - 2 * (place.inset.x ?? 0),
      });
    });
    const bottom = getHeadingBottom({
      place,
      title: heading,
      subtitle: below,
    });
    return bottom + below.fontSize <= statementTop;
  };
  const shrink = (step: number): number => {
    const scale = 1 - step * SHRINK_STEP;
    return step === NUM_SHRINK_STEPS || fitsAt(scale)
      ? scale
      : shrink(step + 1);
  };
  return shrink(0);
}
