import { CONTINUITY_STAGE } from "../../continuityStage";
import { getStageCopyFromText } from "./getStageCopyFromText";
import type {
  ResolvedVideoComponents,
  ResolvedVideoSemantic,
} from "../../../videoTheme/videoTheme.types";
import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";

/** Each step a title gets smaller by until it fits, and the last one. */
const SHRINK_STEP = 0.02;
const NUM_SHRINK_STEPS = 45;

type GetSettledHeadingScaleOptions = {
  beat: Pick<ContinuityBeat, "title" | "subtitle">;
  stage: ResolvedVideoSemantic["text"]["stage"];
  inset: ResolvedVideoSemantic["layout"]["stage"]["headingInset"];
  /** Between the title and the subtitle. */
  gap: number;
  /** Where the theme's area for the statement starts. */
  statementTop?: number;
};

/**
 * The share of its size a settled statement's title and subtitle are drawn at,
 * so that they end above the statement: 1 unless they are too long for that.
 */
export function getSettledHeadingScale({
  beat: { title, subtitle },
  stage,
  inset: { x: side = 0, top: above = 0 },
  gap,
  statementTop = 0,
}: Readonly<GetSettledHeadingScaleOptions>): number {
  const getHeight = (scale: number): number => {
    const [heading, below] = [
      { text: title, role: stage.heading },
      { text: subtitle, role: stage.subtitle },
    ].map(({ text, role }) => {
      const { rows, lineHeight } = getStageCopyFromText({
        text,
        role,
        fontSize: role.fontSize * scale,
        width: CONTINUITY_STAGE.width - 2 * side,
      });
      return rows.length * lineHeight;
    });
    return heading + gap + below;
  };
  const shrink = (step: number): number => {
    const scale = 1 - step * SHRINK_STEP;
    return step === NUM_SHRINK_STEPS ||
      above + getHeight(scale) + gap <= statementTop
      ? scale
      : shrink(step + 1);
  };
  return shrink(0);
}
