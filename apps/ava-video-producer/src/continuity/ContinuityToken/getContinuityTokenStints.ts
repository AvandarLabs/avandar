import { getOutlineExitDelay } from "./getOutlineExitDelay";
import type {
  ContinuityBeat,
  ContinuityPlan,
} from "../continuitySchema/continuitySchema";
import type { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";

/** One beat's share of a shared object's time on screen, in film frames. */
export type ContinuityTokenStint = {
  token: Token;
  /** The beat starts, and takes the object over from the previous one. */
  at: number;
  /** The object has finished arriving. */
  landedAt: number;
  /** The next beat takes the object over. */
  departsAt: number;
  /** The label is no longer drawn, if the beat authors its exit. */
  labelClearAt?: number;
  /** The outline is no longer drawn, if the beat authors its exit. */
  outlineClearAt?: number;
};
type Token = NonNullable<ContinuityBeat["token"]>;
type Options = {
  plan: ContinuityPlan;
  timing: ReturnType<typeof ContinuityTimeline.getContinuityTimeline>;
  /** The beat on screen. */
  index: number;
};
function _makeStint({
  plan,
  timing,
  index,
  token,
}: Readonly<Options & { token: Token }>): ContinuityTokenStint {
  const { start: at, end } = timing[index];
  const { labelFadeOutBy, outlineClearBy } = token;
  return {
    token,
    at,
    landedAt: timing[index - 1]?.end ?? at,
    departsAt: timing[index + 1]?.start ?? end,
    labelClearAt:
      labelFadeOutBy === undefined ? undefined : at + labelFadeOutBy,
    outlineClearAt:
      outlineClearBy === undefined
        ? undefined
        : at + outlineClearBy + getOutlineExitDelay(plan.beats[index]),
  };
}
/**
 * The stints of the object on screen, from the beat that introduced it to the
 * current one. Authored fades are read across all of them, so a handoff never
 * restarts one.
 */
export function getContinuityTokenStints({
  plan,
  timing,
  index,
}: Readonly<Options>): ContinuityTokenStint[] {
  const label = plan.beats[index].token?.label;
  const beats = plan.beats.slice(0, index + 1);
  const introducedAt = beats.reduce((start, { token }, position) => {
    return token?.label === label ? start : position + 1;
  }, 0);
  return beats.flatMap(({ token }, position) => {
    return token && position >= introducedAt
      ? [_makeStint({ plan, timing, index: position, token })]
      : [];
  });
}
