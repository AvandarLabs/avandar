/*
 * Portable frame-based motion for product demo films. Keeps legacy exports for
 * copied/private films; app code uses Motion. Keep free of runtime imports.
 */
import type { CSSProperties } from "react";
import type * as Types from "./motion.types";

/** Mirrors Root's frame rate without introducing its composition cycle. */
const FPS = 30;

function _getCubicFromPoints(
  points: Readonly<Types.CubicPoints>,
): Types.CubicCurve {
  const linear = 3 * points.first;
  const quadratic = 3 * (points.second - points.first) - linear;
  const cubic = 1 - linear - quadratic;
  return {
    value: (progress) => {
      return ((cubic * progress + quadratic) * progress + linear) * progress;
    },
    slope: (progress) => {
      return (3 * cubic * progress + 2 * quadratic) * progress + linear;
    },
  };
}

function _getProgressFromBezierInput({
  input,
  curve,
}: Readonly<Types.BezierProgressInput>): number {
  let progress = input;
  for (let iteration = 0; iteration < 8; iteration++) {
    const error = curve.value(progress) - input;
    if (Math.abs(error) < 1e-6) {
      return progress;
    }
    const derivative = curve.slope(progress);
    if (Math.abs(derivative) < 1e-6) {
      break;
    }
    progress -= error / derivative;
  }
  let [lowerBound, upperBound] = [0, 1];
  progress = input;
  while (upperBound - lowerBound > 1e-6) {
    if (curve.value(progress) < input) {
      lowerBound = progress;
    } else {
      upperBound = progress;
    }
    progress = (lowerBound + upperBound) / 2;
  }
  return progress;
}

/** CSS cubic-bezier easing with clamped endpoints and interior overshoot. */
function _bezier(points: Readonly<Types.BezierParameters>): Types.Easing {
  const { x1, y1, x2, y2 } = points;
  const inputCurve = _getCubicFromPoints({ first: x1, second: x2 });
  const outputCurve = _getCubicFromPoints({ first: y1, second: y2 });
  return (input) => {
    if (input <= 0 || input >= 1) {
      return input <= 0 ? 0 : 1;
    }
    const solved = _getProgressFromBezierInput({ input, curve: inputCurve });
    return outputCurve.value(solved);
  };
}

/** Product CSS curves: arrivals ease out, departures in, travel in-out. */
export const EASE = {
  /** ease-out-expo for entrances and responsive feedback. */
  out: _bezier({ x1: 0.16, y1: 1, x2: 0.3, y2: 1 }),
  /** One restrained overshoot for an element landing in its slot. */
  outBack: _bezier({ x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 }),
  /** Symmetric travel for something already visible. */
  inOut: _bezier({ x1: 0.45, y1: 0, x2: 0.55, y2: 1 }),
  /** Symmetric cubic for a cursor travelling between targets. */
  inOutCubic: (progress: number) => {
    return progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - (-2 * progress + 2) ** 3 / 2;
  },
  /** Masked words, staged fades, growing bars, and rising columns. */
  word: _bezier({ x1: 0.22, y1: 1, x2: 0.36, y2: 1 }),
  /** Accelerating departures. Never for an arrival. */
  in: _bezier({ x1: 0.55, y1: 0, x2: 1, y2: 0.45 }),
  /** Fly-through travel that lingers, surges, then settles before the cut. */
  surge: _bezier({ x1: 0.7, y1: 0, x2: 0.2, y2: 1 }),
} as const;

/** Explanatory product-demo durations, in frames at 30 fps. */
export const DUR = {
  /** 133 ms: a press answering back. */
  press: 4,
  /** 200 ms: a chip changing state. */
  chip: 6,
  /** 300 ms: a row, card, or panel arriving. */
  panel: 9,
  /** 433 ms: a sheet or full column. */
  sheet: 13,
  /** 600 ms: one hero beat. */
  hero: 18,
  /** 500 ms: one word rising out of its mask. */
  word: 15,
  /** 267 ms: a whip-out or column wipe, shorter than the entrance. */
  whip: 8,
} as const;
/** Frames between list siblings: about 67 ms, avoiding a pasted-in group. */
export const STAGGER = 2;
/** Fractional frames between wipe columns for sub-frame interpolation. */
export const STAGGER_COLUMN = 0.5;

function _getSpringMetrics(
  config: Readonly<Types.SpringConfig>,
): Types.SpringMetrics {
  const { damping, stiffness, mass } = config;
  const frequency = Math.sqrt(stiffness / mass);
  const dampingRatio = damping / (2 * Math.sqrt(stiffness * mass));
  const isUnderdamped = dampingRatio < 1;
  const dampedFrequency = isUnderdamped
    ? frequency * Math.sqrt(1 - dampingRatio * dampingRatio)
    : frequency;
  return { frequency, dampingRatio, isUnderdamped, dampedFrequency };
}

function _oscillator(options: Readonly<Types.OscillatorInput>): number {
  const { time, config } = options;
  const { frequency, dampingRatio, isUnderdamped, dampedFrequency } =
    _getSpringMetrics(config);
  if (!isUnderdamped) {
    return 1 - Math.exp(-frequency * time) * (1 + frequency * time);
  }
  const decay = Math.exp(-dampingRatio * frequency * time);
  const angle = dampedFrequency * time;
  const ratio = (dampingRatio * frequency) / dampedFrequency;
  return 1 - decay * (Math.cos(angle) + ratio * Math.sin(angle));
}

function _getSettleTimeFromSpring(
  config: Readonly<Types.SpringConfig>,
): number {
  const { frequency, dampingRatio, isUnderdamped, dampedFrequency } =
    _getSpringMetrics(config);
  const decay = isUnderdamped ? dampingRatio * frequency : frequency;
  const amplitude = isUnderdamped
    ? Math.sqrt(1 + ((dampingRatio * frequency) / dampedFrequency) ** 2)
    : 2;
  return Math.max(1e-3, -Math.log(1e-3 / amplitude) / decay);
}

/** Stateless, portable frame math shared by compositions and themed motion. */
export const Motion = {
  /** CSS cubic-bezier curve with exact 0 and 1 endpoints. */
  bezier: _bezier,
  /** Clamped progress across the cue window, with optional easing overshoot. */
  ramp: (options: Readonly<Types.RampParameters>): number => {
    const { frame, at, dur = DUR.panel, easing = EASE.out } = options;
    if (at + dur === at) {
      return 1;
    }
    const clamped = Math.min(1, Math.max(0, (frame - at) / (at + dur - at)));
    return 0 + (1 - 0) * easing(clamped);
  },
  /** Numeric interpolation without clamping the supplied progress. */
  mix: ({ t, from, to }: Readonly<Types.BlendParameters<number>>): number => {
    return from + (to - from) * t;
  },
  /** OKLab token interpolation, clamped and rounded to whole percentages. */
  mixToken: (options: Readonly<Types.BlendParameters<string>>): string => {
    const { t, from, to } = options;
    const percentage = Math.round(Math.min(1, Math.max(0, t)) * 100);
    return `color-mix(in oklab, ${to} ${percentage}%, ${from})`;
  },
  /** Composited entrance opacity, translation, and optional starting scale. */
  enter: (options: Readonly<Types.EntranceParameters>): CSSProperties => {
    const { frame, at, opts = {} } = options;
    const { dur = DUR.panel, y = 12, x = 0, scale = 1 } = opts;
    const easing = opts.easing ?? EASE.out;
    const progress = Motion.ramp({ frame, at, dur, easing });
    const offsetX = Motion.mix({ t: progress, from: x, to: 0 }).toFixed(2);
    const offsetY = Motion.mix({ t: progress, from: y, to: 0 }).toFixed(2);
    const transforms = [`translate(${offsetX}px, ${offsetY}px)`];
    if (scale !== 1) {
      const scaled = Motion.mix({ t: progress, from: scale, to: 1 }).toFixed(4);
      transforms.push(`scale(${scaled})`);
    }
    return { opacity: progress, transform: transforms.join(" ") };
  },
  /** Entrance delayed by the sibling index times STAGGER. */
  enterAt: (options: Readonly<Types.EnterAtParameters>): CSSProperties => {
    const { frame, at, index, opts = {} } = options;
    return Motion.enter({ frame, at: at + index * STAGGER, opts });
  },
  /** Fade and translate away from rest. The shared scale option is ignored. */
  leave: (options: Readonly<Types.EntranceParameters>): CSSProperties => {
    const { frame, at, opts = {} } = options;
    const { dur = DUR.chip, y = 12, x = 0, easing = EASE.out } = opts;
    const progress = Motion.ramp({ frame, at, dur, easing });
    const offsetX = Motion.mix({ t: progress, from: 0, to: x }).toFixed(2);
    const offsetY = Motion.mix({ t: progress, from: 0, to: y }).toFixed(2);
    const transform = `translate(${offsetX}px, ${offsetY}px)`;
    return { opacity: 1 - progress, transform };
  },
  /** Frame-anchored analytical spring, fitted to its requested duration. */
  pop: (options: Readonly<Types.PopParameters>): number => {
    const { frame, at, config = {}, durationInFrames = DUR.sheet } = options;
    const springConfig = { damping: 14, stiffness: 120, mass: 0.8, ...config };
    const elapsed = frame - at;
    if (elapsed <= 0 || elapsed >= durationInFrames) {
      return elapsed <= 0 ? 0 : 1;
    }
    const time =
      (elapsed / durationInFrames) * _getSettleTimeFromSpring(springConfig);
    return _oscillator({ time, config: springConfig });
  },
  /** Bell-shaped press returning to 1 outside its eight-frame window. */
  press: (options: Readonly<Types.PressParameters>): number => {
    const { frame, at, depth = 0.04 } = options;
    const duration = DUR.press * 2;
    if (frame < at || frame >= at + duration) {
      return 1;
    }
    return 1 - depth * Math.sin(Math.PI * ((frame - at) / (duration - 1)));
  },
  /** Rounded counter rising from zero to its final value. */
  countTo: (options: Readonly<Types.CountToParameters>): number => {
    const { frame, at, to, dur = DUR.sheet } = options;
    const progress = Motion.ramp({ frame, at, dur, easing: EASE.out });
    return Math.round(0 + (to - 0) * progress);
  },
  /** Caret visibility alternating every half-second. */
  caretOn: (frame: number): boolean => {
    return Math.floor(frame / (FPS / 2)) % 2 === 0;
  },
  /** Text revealed at a character rate, empty at and before its cue. */
  typed: (options: Readonly<Types.TypedParameters>): string => {
    const { frame, at, text, cps = 28 } = options;
    const length = Math.floor(((frame - at) / FPS) * cps);
    return frame <= at ? "" : text.slice(0, length);
  },
  /** Periodic progress, deterministic for positive and negative offsets. */
  loopPhase: (options: Readonly<Types.LoopParameters>): number => {
    const { frame, period, offset = 0 } = options;
    if (![frame, period, offset].every(Number.isFinite) || period <= 0) {
      throw new Error(
        "Loop timing requires finite frames and a positive period",
      );
    }
    return ((((frame - offset) % period) + period) % period) / period;
  },
  /** Smooth 0..1..0 ambient pulse without an abrupt reset. */
  wave: (options: Readonly<Types.LoopParameters>): number => {
    const { frame, period, offset = 0 } = options;
    const phase = Motion.loopPhase({ frame, period, offset });
    return (1 - Math.cos(phase * Math.PI * 2)) / 2;
  },
  /** Fade to and from the same ground on both boundary frames of a loop. */
  loopEnvelope: (options: Readonly<Types.LoopEnvelopeParameters>): number => {
    const { frame, duration, fadeFrames = 12 } = options;
    if (
      ![frame, duration, fadeFrames].every(Number.isFinite) ||
      duration < 2 ||
      fadeFrames <= 0 ||
      fadeFrames * 2 >= duration
    ) {
      throw new Error(
        "Loop envelope requires duration > twice the positive fade length",
      );
    }
    const dur = fadeFrames;
    const fadeIn = Motion.ramp({ frame, at: 0, dur, easing: EASE.inOut });
    const at = duration - 1 - dur;
    const fadeOut = Motion.ramp({ frame, at, dur, easing: EASE.inOut });
    return fadeIn * (1 - fadeOut);
  },
};

function _hasLegacyArguments<
  Options extends object,
  Arguments extends [number, ...unknown[]],
>(values: [Readonly<Options>] | Arguments): values is Arguments {
  return typeof values[0] === "number";
}

function _withLegacyArguments<
  Options extends object,
  Arguments extends [number, ...unknown[]],
  Result,
>(
  handlers: Readonly<Types.LegacyHandlers<Options, Arguments, Result>>,
): Types.LegacyMotionCall<Options, Arguments, Result> {
  return (...values) => {
    return _hasLegacyArguments(values)
      ? handlers.positional(...values)
      : handlers.named(values[0]);
  };
}
/** Legacy positional and named easing helper for existing films. */
export const bezier = _withLegacyArguments({
  named: Motion.bezier,
  positional: (...[x1, y1, x2, y2]: Types.BezierArgs) => {
    return Motion.bezier({ x1, y1, x2, y2 });
  },
});
/** Legacy positional and named progress helper for existing films. */
export const ramp = _withLegacyArguments({
  named: Motion.ramp,
  positional: (...[frame, at, dur, easing]: Types.RampArgs) => {
    return Motion.ramp({ frame, at, dur, easing });
  },
});
/** Legacy positional and named numeric blend helper for existing films. */
export const mix = _withLegacyArguments({
  named: Motion.mix,
  positional: (...[t, from, to]: Types.MixArgs) => {
    return Motion.mix({ t, from, to });
  },
});
/** Legacy positional and named token blend helper for existing films. */
export const mixToken = _withLegacyArguments({
  named: Motion.mixToken,
  positional: (...[t, from, to]: Types.MixTokenArgs) => {
    return Motion.mixToken({ t, from, to });
  },
});
/** Legacy positional and named entrance helper for existing films. */
export const enter = _withLegacyArguments({
  named: Motion.enter,
  positional: (...[frame, at, opts]: Types.EntranceArgs) => {
    return Motion.enter({ frame, at, opts });
  },
});
/** Legacy positional and named staggered entrance helper for existing films. */
export const enterAt = _withLegacyArguments({
  named: Motion.enterAt,
  positional: (...[frame, at, index, opts]: Types.EnterAtArgs) => {
    return Motion.enterAt({ frame, at, index, opts });
  },
});
/** Legacy positional and named departure helper for existing films. */
export const leave = _withLegacyArguments({
  named: Motion.leave,
  positional: (...[frame, at, opts]: Types.EntranceArgs) => {
    return Motion.leave({ frame, at, opts });
  },
});
/** Legacy positional and named spring helper for existing films. */
export const pop = _withLegacyArguments({
  named: Motion.pop,
  positional: (...[frame, at, config, durationInFrames]: Types.PopArgs) => {
    return Motion.pop({ frame, at, config, durationInFrames });
  },
});
/** Legacy positional and named press helper for existing films. */
export const press = _withLegacyArguments({
  named: Motion.press,
  positional: (...[frame, at, depth]: Types.PressArgs) => {
    return Motion.press({ frame, at, depth });
  },
});
/** Legacy positional and named counter helper for existing films. */
export const countTo = _withLegacyArguments({
  named: Motion.countTo,
  positional: (...[frame, at, to, dur]: Types.CountToArgs) => {
    return Motion.countTo({ frame, at, to, dur });
  },
});
/** Existing frame-only caret API. */
export const caretOn = Motion.caretOn;
/** Legacy positional and named typing helper for existing films. */
export const typed = _withLegacyArguments({
  named: Motion.typed,
  positional: (...[frame, at, text, cps]: Types.TypedArgs) => {
    return Motion.typed({ frame, at, text, cps });
  },
});
/** Legacy positional and named periodic progress helper for existing films. */
export const loopPhase = _withLegacyArguments({
  named: Motion.loopPhase,
  positional: (...[frame, period, offset]: Types.LoopArgs) => {
    return Motion.loopPhase({ frame, period, offset });
  },
});
/** Legacy positional and named periodic pulse helper for existing films. */
export const wave = _withLegacyArguments({
  named: Motion.wave,
  positional: (...[frame, period, offset]: Types.LoopArgs) => {
    return Motion.wave({ frame, period, offset });
  },
});
/** Legacy positional and named loop envelope helper for existing films. */
export const loopEnvelope = _withLegacyArguments({
  named: Motion.loopEnvelope,
  positional: (...[frame, duration, fadeFrames]: Types.LoopEnvelopeArgs) => {
    return Motion.loopEnvelope({ frame, duration, fadeFrames });
  },
});
