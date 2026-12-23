import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./SealedHandoff.schema";

/** The last frame before each phase, and the frame it is over on at most. */
const PHASES = {
  sheet: { from: 36, to: 45 },
  foldLower: { from: 43, to: 54 },
  foldSides: { from: 51, to: 62 },
  foldTop: { from: 58, to: 70 },
  address: { from: 70, to: 80 },
  travel: { from: 81, to: 109 },
  addressLeaves: { from: 124, to: 128 },
  unfoldTop: { from: 124, to: 134 },
  unfoldSides: { from: 129, to: 138 },
  unfoldLower: { from: 132, to: 141 },
} as const;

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
  /** What the envelope has come to. */
  state: "contents" | "covered" | "received" | "opened";
};

type ProgressReader = (
  phase: keyof typeof PHASES,
  step?: "travel" | "entrance",
) => number;

/** Reads how far a phase is, on a theme's travel curve unless named. */
function usePhaseProgress(frame: number): ProgressReader {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (phase, step = "travel") => {
    const { from, to } = PHASES[phase];
    const frames = Math.min(to - from, motion.scale(to - from));
    const { easing } = motion[step];
    return getSteadyProgress({ frame, from, to: from + frames, easing });
  };
}

/** The furthest thing the envelope has come to. */
function _getStateFromPose({
  isClosed,
  isOpened,
  travel,
}: Readonly<{
  isClosed: boolean;
  isOpened: boolean;
  travel: number;
}>): HandoffPhases["state"] {
  if (isOpened) {
    return "opened";
  }
  if (travel === 1) {
    return "received";
  }
  return isClosed ? "covered" : "contents";
}

/**
 * One schedule for the whole handoff. The envelope is closed before it sets
 * out, and lies on the tray before a recipient opens it. A theme's tempo can
 * only make a step shorter, so no step runs into one it has to wait for.
 */
export function useHandoffPhases({
  frame,
  revealRule,
}: Readonly<{
  frame: number;
  revealRule: Input["revealRule"];
}>): HandoffPhases {
  const getProgress = usePhaseProgress(frame);
  const getOpening = (phase: keyof typeof PHASES): number => {
    return revealRule === "recipient" ? getProgress(phase) : 0;
  };
  const folds = {
    lower: getProgress("foldLower") * (1 - getOpening("unfoldLower")),
    sides: getProgress("foldSides") * (1 - getOpening("unfoldSides")),
    top: getProgress("foldTop") * (1 - getOpening("unfoldTop")),
  };
  const isClosed = Math.min(folds.lower, folds.sides, folds.top) === 1;
  const isOpened = getOpening("unfoldLower") === 1;
  const travel = getProgress("travel");
  const appearing =
    frame > PHASES.address.from
      ? FIRST_SHARE + (1 - FIRST_SHARE) * getProgress("address", "entrance")
      : 0;
  return {
    sheet: getProgress("sheet"),
    folds,
    addressOpacity: appearing * (1 - getOpening("addressLeaves")),
    travel,
    isClosed,
    state: _getStateFromPose({ isClosed, isOpened, travel }),
  };
}
