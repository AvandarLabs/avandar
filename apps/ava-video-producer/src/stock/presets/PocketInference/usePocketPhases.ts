import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Easing } from "../../../motion.types";

/** The last frame before each phase, and the frame it is over on at most. */
const PHASES = {
  seat: { from: 20, to: 32 },
  cartridge: { from: 20, to: 26 },
  instruction: { from: 32, to: 42 },
  toModel: { from: 60, to: 67 },
  scan: { from: 67, to: 77 },
  toResponse: { from: 77, to: 84 },
  border: { from: 84, to: 90 },
  answer: { from: 90, to: 103 },
} as const;

/** How much of a phase shows on its first frame, however a curve sets out. */
const FIRST_SHARE = 0.2;

/** How far the pulse is on each leg of its way. */
export type PulsePhases = {
  toModel: number;
  scan: number;
  toResponse: number;
  /** Whether the pulse is on its way. */
  isPulsing: boolean;
};

/** How far each step of the illustrated computation is on one frame. */
export type PocketPhases = {
  /** The cartridge's way into its socket. */
  seat: number;
  cartridgeOpacity: number;
  instructionOpacity: number;
  /** The pulse's way from the instruction to the response. */
  pulse: PulsePhases;
  /** How far the response's border has opened. */
  border: number;
  answerOpacity: number;
};

/**
 * One schedule for the whole device. Each step waits for the one before it on
 * the same frame under every theme. A theme's tempo can only make a step
 * shorter, so no step runs into the next.
 */
export function usePocketPhases(frame: number): PocketPhases {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const getProgress = ({
    phase,
    easing,
  }: Readonly<{ phase: keyof typeof PHASES; easing: Easing }>) => {
    const { from, to } = PHASES[phase];
    const frames = Math.min(to - from, motion.scale(to - from));
    return getSteadyProgress({ frame, from, to: from + frames, easing });
  };
  const getOpacity = (phase: keyof typeof PHASES): number => {
    const { easing } = motion.entrance;
    return frame > PHASES[phase].from
      ? FIRST_SHARE + (1 - FIRST_SHARE) * getProgress({ phase, easing })
      : 0;
  };
  const { travel, entrance } = motion;
  // The pulse gets to each end of a leg on one frame whatever the tempo, as
  // the next leg, or the response, sets out from there.
  const getLeg = (leg: "toModel" | "scan" | "toResponse"): number => {
    return getSteadyProgress({ frame, ...PHASES[leg], easing: travel.easing });
  };
  return {
    seat: getProgress({ phase: "seat", easing: travel.easing }),
    cartridgeOpacity: getOpacity("cartridge"),
    instructionOpacity: getOpacity("instruction"),
    pulse: {
      toModel: getLeg("toModel"),
      scan: getLeg("scan"),
      toResponse: getLeg("toResponse"),
      isPulsing: frame > PHASES.toModel.from && frame <= PHASES.toResponse.to,
    },
    border: getProgress({ phase: "border", easing: entrance.easing }),
    answerOpacity: getOpacity("answer"),
  };
}
