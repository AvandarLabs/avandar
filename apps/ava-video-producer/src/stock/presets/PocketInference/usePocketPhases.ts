import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Easing } from "../../../motion.types";

/**
 * What the theme's tempo stretches: the last frame before each, how long it
 * takes at tempo 1, and the frame the next step needs it to be over on.
 */
const TEMPO_PHASES = {
  cartridge: { from: 20, numFrames: 6, latest: 32 },
  border: { from: 84, numFrames: 6, latest: 90 },
} as const;

/** The last frame before each phase, and the frame it is over on. */
const PHASES = {
  seat: { from: 20, to: 32 },
  instruction: { from: 32, to: 42 },
  // The pulse shows on f61, still at the instruction's port.
  toModel: { from: 61, to: 67 },
  scan: { from: 67, to: 77 },
  toResponse: { from: 77, to: 84 },
  answer: { from: 90, to: 103 },
} as const;

/** The last frame before the pulse shows. */
const PULSE_FROM = 60;

/** How much of a phase shows on its first frame, however a curve sets out. */
const FIRST_SHARE = 0.2;

/**
 * How much of a phase that others wait for goes at an even pace. The rest
 * follows the theme's curve, which alone may be as good as there well before
 * the phase's last frame, or as good as still after its first.
 */
const EVEN_SHARE = 0.6;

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

/** How much shows of something on its way in, and nothing before that. */
function _getShareFromProgress(progress: number): number {
  return progress > 0 ? FIRST_SHARE + (1 - FIRST_SHARE) * progress : 0;
}

/**
 * One schedule for the whole device. Each step waits for the one before it on
 * the same frame under every theme: the model is seated, the instruction whole
 * and the pulse at a port on their own frames, whatever the theme's tempo. Its
 * curves shape the way there. The tempo sets how long the cartridge's fade and
 * the response's border take, but they are over before anything waits for them.
 */
export function usePocketPhases(frame: number): PocketPhases {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { travel, entrance } = motion;
  const getTempoProgress = (phase: keyof typeof TEMPO_PHASES): number => {
    const { from, numFrames, latest } = TEMPO_PHASES[phase];
    const to = Math.min(latest, from + motion.scale(numFrames));
    return getSteadyProgress({ frame, from, to, easing: entrance.easing });
  };
  const getExactProgress = ({
    phase,
    easing,
  }: Readonly<{ phase: keyof typeof PHASES; easing: Easing }>): number => {
    const { from, to } = PHASES[phase];
    const even = Math.min(1, Math.max(0, (frame - from) / (to - from)));
    const themed = getSteadyProgress({ frame, from, to, easing });
    return EVEN_SHARE * even + (1 - EVEN_SHARE) * themed;
  };
  const getOpacity = (phase: "instruction" | "answer"): number => {
    const progress = getExactProgress({ phase, easing: entrance.easing });
    return _getShareFromProgress(progress);
  };
  const getTravel = (phase: keyof typeof PHASES): number => {
    return getExactProgress({ phase, easing: travel.easing });
  };
  return {
    seat: getTravel("seat"),
    cartridgeOpacity: _getShareFromProgress(getTempoProgress("cartridge")),
    instructionOpacity: getOpacity("instruction"),
    pulse: {
      toModel: getTravel("toModel"),
      scan: getTravel("scan"),
      toResponse: getTravel("toResponse"),
      isPulsing: frame > PULSE_FROM && frame <= PHASES.toResponse.to,
    },
    border: getTempoProgress("border"),
    answerOpacity: getOpacity("answer"),
  };
}
