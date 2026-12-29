import { propEq } from "@avandar/utils";
import { getHeldContactsFromInput } from "./getHeldContactsFromInput";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ReferralConsentWithdrawal.schema";

/** The first frame and the last of something that moves. */
export type Span = { from: number; to: number };

/** When slips turn and contacts are set aside, by the ID of each. */
export type ConsentSchedule = {
  turns: ReadonlyMap<string, Span>;
  slides: ReadonlyMap<string, Span>;
};

/** The first turn, and the most frames from one to the next. */
const TURNS = { from: 36, gap: 8 };
/** The first contact set aside, and the most frames from one to the next. */
const SLIDES = { from: 60, gap: 16 };

type GetSpansOptions = {
  ids: readonly string[];
  from: number;
  gap: number;
  duration: number;
  motion: VideoMotion;
};

/**
 * One span for each ID, never two at a time: there is one hand for all of
 * them. A theme may bring them closer together, but never past the gap.
 */
function _getSpans({
  ids,
  from,
  gap,
  duration,
  motion,
}: Readonly<GetSpansOptions>): ReadonlyMap<string, Span> {
  const numFrames = Math.min(gap, duration);
  const step = Math.min(
    gap,
    Math.max(motion.scaleStagger(gap) || 0, numFrames),
  );
  return new Map(
    ids.map((id, place) => {
      const start = from + place * step;
      return [id, { from: start, to: start + numFrames }];
    }),
  );
}

/**
 * When each withdrawn slip turns and each contact that hangs on one is set
 * aside. All slips have turned before the first contact moves, and the last
 * contact lies in its hold place by frame 108 under every theme.
 */
export function getConsentSchedule({
  input,
  motion,
}: Readonly<{ input: Input; motion: VideoMotion }>): ConsentSchedule {
  return {
    turns: _getSpans({
      ids: input.permissions.filter(propEq("withdrawn", true)).map(({ id }) => {
        return id;
      }),
      ...TURNS,
      duration: motion.chip,
      motion,
    }),
    slides: _getSpans({
      ids: getHeldContactsFromInput(input).map(({ id }) => {
        return id;
      }),
      ...SLIDES,
      duration: motion.scale(SLIDES.gap),
      motion,
    }),
  };
}
