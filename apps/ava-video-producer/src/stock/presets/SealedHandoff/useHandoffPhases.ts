import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./SealedHandoff.schema";

/** The last frame before each phase, and the frame it is over on. */
const PHASES = {
  sheet: { from: 36, to: 45 },
  foldLower: { from: 43, to: 54 },
  foldSides: { from: 51, to: 62 },
  foldTop: { from: 58, to: 70 },
  travel: { from: 81, to: 109 },
  unfoldTop: { from: 124, to: 134 },
  // The sides are the last flaps off the brief, however long its lines are.
  // Under the built-in themes' curve, no whole frame leaves their edge at the
  // empty corner of a round letter, where its box and its ink differ.
  unfoldSides: { from: 130, to: 139 },
  unfoldLower: { from: 131, to: 141 },
} as const;

/**
 * The fades, which the theme's tempo stretches: the last frame before each,
 * how long it takes at tempo 1, and the frame the next step needs it to be
 * over on.
 */
const FADES = {
  address: { from: 70, numFrames: 8, latest: 81 },
  addressLeaves: { from: 124, numFrames: 4, latest: 128 },
} as const;

type Fade = keyof typeof FADES;
type Pose = keyof typeof PHASES;

/**
 * How much of a pose changes at an even pace. The rest follows the theme's
 * curve, which alone may be as good as there well before the last frame.
 */
const EVEN_SHARE = 0.6;

/** How much of the address shows on its first frame under any curve. */
const FIRST_SHARE = 0.2;

/** How far each flap is folded over the brief, from 0 to 1. */
export type FlapFolds = { lower: number; sides: number; top: number };

/** The envelope's pose on one frame, which its titles and address follow. */
export type HandoffPhases = {
  /** How far the brief's sheet has slid into the envelope. */
  sheet: number;
  folds: FlapFolds;
  addressOpacity: number;
  /** How far the envelope is on its way to the tray. */
  travel: number;
  /** Every flap lies on the brief. */
  isClosed: boolean;
};

/** Reads how far a pose is, always over the same frames. */
function usePoseProgress(frame: number): (pose: Pose) => number {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  return (pose) => {
    const { from, to } = PHASES[pose];
    const even = Math.min(1, Math.max(0, (frame - from) / (to - from)));
    const themed = getSteadyProgress({ frame, from, to, easing });
    return EVEN_SHARE * even + (1 - EVEN_SHARE) * themed;
  };
}

/** Reads how far a fade is, at the theme's tempo but never past its latest. */
function useFadeProgress(frame: number): (fade: Fade) => number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (fade) => {
    const { from, numFrames, latest } = FADES[fade];
    const to = Math.min(latest, from + motion.scale(numFrames));
    const { easing } = motion.entrance;
    return getSteadyProgress({ frame, from, to, easing });
  };
}

/**
 * One schedule for the whole handoff. The envelope is closed before it sets
 * out, and lies on the tray before a recipient opens it. It closes, lands and
 * opens on the same frames under every theme, whose curves shape the way
 * there. The tempo sets how long the address takes to fade in, which is
 * over before the envelope sets out.
 */
export function useHandoffPhases({
  frame,
  revealRule,
}: Readonly<{
  frame: number;
  revealRule: Input["revealRule"];
}>): HandoffPhases {
  const getPose = usePoseProgress(frame);
  const getFade = useFadeProgress(frame);
  const isOpening = revealRule === "recipient";
  const getOpening = (pose: Pose): number => {
    return isOpening ? getPose(pose) : 0;
  };
  const folds = {
    lower: getPose("foldLower") * (1 - getOpening("unfoldLower")),
    sides: getPose("foldSides") * (1 - getOpening("unfoldSides")),
    top: getPose("foldTop") * (1 - getOpening("unfoldTop")),
  };
  const appearing =
    frame > FADES.address.from
      ? FIRST_SHARE + (1 - FIRST_SHARE) * getFade("address")
      : 0;
  const leaving = isOpening ? getFade("addressLeaves") : 0;
  return {
    sheet: getPose("sheet"),
    folds,
    addressOpacity: appearing * (1 - leaving),
    travel: getPose("travel"),
    isClosed: Math.min(folds.lower, folds.sides, folds.top) === 1,
  };
}
