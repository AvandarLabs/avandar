/*
 * Portable frame-based motion for individual elements in product demo films.
 * This established public entry keeps legacy exports for copied/private films.
 * Maintained app code uses Motion. Keep this file free of runtime imports.
 */
import type { CSSProperties } from "react";

type Easing = (progress: number) => number;
type FrameCue = { frame: number; at: number };
type RampParameters = FrameCue & { dur?: number; easing?: Easing };
type BlendParameters<Value> = { t: number; from: Value; to: Value };
type BezierParameters = { x1: number; y1: number; x2: number; y2: number };
type SpringConfig = { damping: number; stiffness: number; mass: number };
type EntranceOptions = {
  /** Frames the entrance takes. Defaults to DUR.panel. */
  dur?: number;
  /** Pixels travelled. Positive rises from below, negative drops from above. */
  y?: number;
  /** Horizontal travel, for something arriving from a rail. */
  x?: number;
  /** Starting scale. Never 0: nothing appears from nothing. */
  scale?: number;
  easing?: Easing;
};
type EntranceParameters = FrameCue & { opts?: EntranceOptions };
type PopParameters = FrameCue & {
  config?: Partial<SpringConfig>;
  durationInFrames?: number;
};
type LoopParameters = { frame: number; period: number; offset?: number };

/** Mirrors Root's frame rate without introducing its composition cycle. */
const FPS = 30;

function _getCubicFromPoints(first: number, second: number) {
  const linear = 3 * first;
  const quadratic = 3 * (second - first) - linear;
  const cubic = 1 - linear - quadratic;
  return {
    value: (progress: number) => {
      return ((cubic * progress + quadratic) * progress + linear) * progress;
    },
    slope: (progress: number) => {
      return (3 * cubic * progress + 2 * quadratic) * progress + linear;
    },
  };
}

function _getProgressFromBezierInput(
  input: number,
  curve: ReturnType<typeof _getCubicFromPoints>,
): number {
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
  let lowerBound = 0;
  let upperBound = 1;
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
function _bezier({ x1, y1, x2, y2 }: Readonly<BezierParameters>): Easing {
  const inputCurve = _getCubicFromPoints(x1, x2);
  const outputCurve = _getCubicFromPoints(y1, y2);
  return (input) => {
    if (input <= 0) {
      return 0;
    }
    if (input >= 1) {
      return 1;
    }
    return outputCurve.value(_getProgressFromBezierInput(input, inputCurve));
  };
}

/**
 * Product CSS curves. Arrivals ease out, departures in, visible travel in-out.
 */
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
/**
 * Fractional frames between wipe columns, preserving sub-frame interpolation.
 */
export const STAGGER_COLUMN = 0.5;

function _getSpringMetrics(config: Readonly<SpringConfig>) {
  const { damping, stiffness, mass } = config;
  const frequency = Math.sqrt(stiffness / mass);
  const dampingRatio = damping / (2 * Math.sqrt(stiffness * mass));
  const isUnderdamped = dampingRatio < 1;
  const dampedFrequency = isUnderdamped
    ? frequency * Math.sqrt(1 - dampingRatio * dampingRatio)
    : frequency;
  return { frequency, dampingRatio, isUnderdamped, dampedFrequency };
}

function _oscillator(time: number, config: Readonly<SpringConfig>): number {
  const { frequency, dampingRatio, isUnderdamped, dampedFrequency } =
    _getSpringMetrics(config);
  if (isUnderdamped) {
    return (
      1 -
      Math.exp(-dampingRatio * frequency * time) *
        (Math.cos(dampedFrequency * time) +
          ((dampingRatio * frequency) / dampedFrequency) *
            Math.sin(dampedFrequency * time))
    );
  }
  return 1 - Math.exp(-frequency * time) * (1 + frequency * time);
}

function _getSettleTimeFromSpring(config: Readonly<SpringConfig>): number {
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
  ramp: (options: Readonly<RampParameters>): number => {
    const { frame, at, dur = DUR.panel, easing = EASE.out } = options;
    if (at + dur === at) {
      return 1;
    }
    const clamped = Math.min(1, Math.max(0, (frame - at) / (at + dur - at)));
    return 0 + (1 - 0) * easing(clamped);
  },
  /** Numeric interpolation without clamping the supplied progress. */
  mix: ({ t, from, to }: Readonly<BlendParameters<number>>): number => {
    return from + (to - from) * t;
  },
  /** OKLab token interpolation, clamped and rounded to whole percentages. */
  mixToken: ({ t, from, to }: Readonly<BlendParameters<string>>): string => {
    const percentage = Math.round(Math.min(1, Math.max(0, t)) * 100);
    return `color-mix(in oklab, ${to} ${percentage}%, ${from})`;
  },
  /** Composited entrance opacity, translation, and optional starting scale. */
  enter: (options: Readonly<EntranceParameters>): CSSProperties => {
    const { frame, at, opts = {} } = options;
    const { dur = DUR.panel, y = 12, x = 0, scale = 1 } = opts;
    const easing = opts.easing ?? EASE.out;
    const progress = Motion.ramp({ frame, at, dur, easing });
    const dx = Motion.mix({ t: progress, from: x, to: 0 }).toFixed(2);
    const dy = Motion.mix({ t: progress, from: y, to: 0 }).toFixed(2);
    const transforms = [`translate(${dx}px, ${dy}px)`];
    if (scale !== 1) {
      const scaled = Motion.mix({ t: progress, from: scale, to: 1 }).toFixed(4);
      transforms.push(`scale(${scaled})`);
    }
    return { opacity: progress, transform: transforms.join(" ") };
  },
  /** Entrance delayed by the sibling index times STAGGER. */
  enterAt: (
    options: Readonly<EntranceParameters & { index: number }>,
  ): CSSProperties => {
    const { frame, at, index, opts = {} } = options;
    return Motion.enter({ frame, at: at + index * STAGGER, opts });
  },
  /** Fade and translate away from rest. The shared scale option is ignored. */
  leave: (options: Readonly<EntranceParameters>): CSSProperties => {
    const { frame, at, opts = {} } = options;
    const { dur = DUR.chip, y = 12, x = 0, easing = EASE.out } = opts;
    const progress = Motion.ramp({ frame, at, dur, easing });
    const dx = Motion.mix({ t: progress, from: 0, to: x }).toFixed(2);
    const dy = Motion.mix({ t: progress, from: 0, to: y }).toFixed(2);
    return { opacity: 1 - progress, transform: `translate(${dx}px, ${dy}px)` };
  },
  /** Frame-anchored analytical spring, fitted to its requested duration. */
  pop: (options: Readonly<PopParameters>): number => {
    const { frame, at, config = {}, durationInFrames = DUR.sheet } = options;
    const springConfig = { damping: 14, stiffness: 120, mass: 0.8, ...config };
    const elapsed = frame - at;
    if (elapsed <= 0) {
      return 0;
    }
    if (elapsed >= durationInFrames) {
      return 1;
    }
    const time =
      (elapsed / durationInFrames) * _getSettleTimeFromSpring(springConfig);
    return _oscillator(time, springConfig);
  },
  /** Bell-shaped press returning to 1 outside its eight-frame window. */
  press: (options: Readonly<FrameCue & { depth?: number }>): number => {
    const { frame, at, depth = 0.04 } = options;
    const duration = DUR.press * 2;
    if (frame < at || frame >= at + duration) {
      return 1;
    }
    return 1 - depth * Math.sin(Math.PI * ((frame - at) / (duration - 1)));
  },
  /** Rounded counter rising from zero to its final value. */
  countTo: (
    options: Readonly<FrameCue & { to: number; dur?: number }>,
  ): number => {
    const { frame, at, to, dur = DUR.sheet } = options;
    return Math.round(
      0 + (to - 0) * Motion.ramp({ frame, at, dur, easing: EASE.out }),
    );
  },
  /** Caret visibility alternating every half-second. */
  caretOn: (frame: number): boolean => {
    return Math.floor(frame / (FPS / 2)) % 2 === 0;
  },
  /** Text revealed at a character rate, empty at and before its cue. */
  typed: (
    options: Readonly<FrameCue & { text: string; cps?: number }>,
  ): string => {
    const { frame, at, text, cps = 28 } = options;
    return frame <= at
      ? ""
      : text.slice(0, Math.floor(((frame - at) / FPS) * cps));
  },
  /** Periodic progress, deterministic for positive and negative offsets. */
  loopPhase: (options: Readonly<LoopParameters>): number => {
    const { frame, period, offset = 0 } = options;
    if (![frame, period, offset].every(Number.isFinite) || period <= 0) {
      throw new Error(
        "Loop timing requires finite frames and a positive period",
      );
    }
    return ((((frame - offset) % period) + period) % period) / period;
  },
  /** Smooth 0..1..0 ambient pulse without an abrupt reset. */
  wave: ({ frame, period, offset = 0 }: Readonly<LoopParameters>): number => {
    const phase = Motion.loopPhase({ frame, period, offset });
    return (1 - Math.cos(phase * Math.PI * 2)) / 2;
  },
  /** Fade to and from the same ground on both boundary frames of a loop. */
  loopEnvelope: (
    options: Readonly<{ frame: number; duration: number; fadeFrames?: number }>,
  ): number => {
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
    const ease = EASE.inOut;
    const fadeIn = Motion.ramp({ frame, at: 0, dur: fadeFrames, easing: ease });
    const endAt = duration - 1 - fadeFrames;
    const fadeOut = Motion.ramp({
      frame,
      at: endAt,
      dur: fadeFrames,
      easing: ease,
    });
    return fadeIn * (1 - fadeOut);
  },
};

function _legacy<Options extends object, Result>(
  named: (options: Readonly<Options>) => Result,
) {
  return <Arguments extends [number, ...unknown[]]>(
    ...keys: ReadonlyArray<keyof Options>
  ): ((...values: [Readonly<Options>] | Arguments) => Result) => {
    return (...values) => {
      if (typeof values[0] !== "number") {
        return named(values[0]);
      }
      return named(
        Object.fromEntries(
          keys.map((key, index) => {
            return [key, values[index]];
          }),
        ) as Readonly<Options>,
      );
    };
  };
}
/** Legacy positional and named easing helper for existing films. */
export const bezier = _legacy(Motion.bezier)<[number, number, number, number]>(
  "x1", "y1", "x2", "y2",
);
/** Legacy positional and named progress helper for existing films. */
export const ramp = _legacy(Motion.ramp)<[number, number, number?, Easing?]>(
  "frame", "at", "dur", "easing",
);
/** Legacy positional and named numeric blend helper for existing films. */
export const mix = _legacy(Motion.mix)<[number, number, number]>(
  "t", "from", "to",
);
/** Legacy positional and named token blend helper for existing films. */
export const mixToken = _legacy(Motion.mixToken)<[number, string, string]>(
  "t", "from", "to",
);
/** Legacy positional and named entrance helper for existing films. */
export const enter = _legacy(Motion.enter)<[number, number, EntranceOptions?]>(
  "frame", "at", "opts",
);
/** Legacy positional and named staggered entrance helper for existing films. */
export const enterAt = _legacy(Motion.enterAt)<
  [number, number, number, EntranceOptions?]
>("frame", "at", "index", "opts");
/** Legacy positional and named departure helper for existing films. */
export const leave = _legacy(Motion.leave)<[number, number, EntranceOptions?]>(
  "frame", "at", "opts",
);
/** Legacy positional and named spring helper for existing films. */
export const pop = _legacy(Motion.pop)<
  [number, number, Partial<SpringConfig>?, number?]
>("frame", "at", "config", "durationInFrames");
/** Legacy positional and named press helper for existing films. */
export const press = _legacy(Motion.press)<[number, number, number?]>(
  "frame", "at", "depth",
);
/** Legacy positional and named counter helper for existing films. */
export const countTo = _legacy(Motion.countTo)<
  [number, number, number, number?]
>("frame", "at", "to", "dur");
/** Existing frame-only caret API. */
export const caretOn = Motion.caretOn;
/** Legacy positional and named typing helper for existing films. */
export const typed = _legacy(Motion.typed)<[number, number, string, number?]>(
  "frame", "at", "text", "cps",
);
/** Legacy positional and named periodic progress helper for existing films. */
export const loopPhase = _legacy(Motion.loopPhase)<[number, number, number?]>(
  "frame", "period", "offset",
);
/** Legacy positional and named periodic pulse helper for existing films. */
export const wave = _legacy(Motion.wave)<[number, number, number?]>(
  "frame", "period", "offset",
);
/** Legacy positional and named loop envelope helper for existing films. */
export const loopEnvelope = _legacy(Motion.loopEnvelope)<
  [number, number, number?]
>("frame", "duration", "fadeFrames");
