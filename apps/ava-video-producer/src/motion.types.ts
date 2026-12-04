/** Curve mapping unit progress in [0, 1] to eased progress. */
export type Easing = (progress: number) => number;

/** Frame cue anchoring an animation at a starting frame. */
export type FrameCue = { frame: number; at: number };

/** Parameters for `Motion.ramp`. */
export type RampParameters = FrameCue & { dur?: number; easing?: Easing };

/** Parameters for numeric or token interpolation helpers. */
export type BlendParameters<Value> = { t: number; from: Value; to: Value };

/** Cubic-bezier control points for `Motion.bezier`. */
export type BezierParameters = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

/** Analytical spring parameters for `Motion.pop`. */
export type SpringConfig = { damping: number; stiffness: number; mass: number };

/** Evaluated 1D cubic polynomial and its derivative. */
export type CubicCurve = { value: Easing; slope: Easing };

/** Named endpoints for building a 1D cubic polynomial. */
export type CubicPoints = { first: number; second: number };

/** Named inputs for solving a cubic-bezier parameter from input x. */
export type BezierProgressInput = { input: number; curve: CubicCurve };

/** Derived frequency and damping constants for an analytical spring. */
export type SpringMetrics = {
  frequency: number;
  dampingRatio: number;
  isUnderdamped: boolean;
  dampedFrequency: number;
};

/** Named inputs for evaluating the analytical spring oscillator at `time`. */
export type OscillatorInput = { time: number; config: Readonly<SpringConfig> };

/** Entrance and departure styling options. */
export type EntranceOptions = {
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

/** Parameters for `Motion.enter` and `Motion.leave`. */
export type EntranceParameters = FrameCue & { opts?: EntranceOptions };

/** Parameters for `Motion.enterAt`. */
export type EnterAtParameters = EntranceParameters & { index: number };

/** Parameters for `Motion.pop`. */
export type PopParameters = FrameCue & {
  config?: Partial<SpringConfig>;
  durationInFrames?: number;
};

/** Parameters for `Motion.press`. */
export type PressParameters = FrameCue & { depth?: number };

/** Parameters for `Motion.countTo`. */
export type CountToParameters = FrameCue & { to: number; dur?: number };

/** Parameters for `Motion.typed`. */
export type TypedParameters = FrameCue & { text: string; cps?: number };

/** Parameters for periodic helpers `Motion.loopPhase` and `Motion.wave`. */
export type LoopParameters = { frame: number; period: number; offset?: number };

/** Parameters for `Motion.loopEnvelope`. */
export type LoopEnvelopeParameters = {
  frame: number;
  duration: number;
  fadeFrames?: number;
};

/** Positional argument tuple for legacy `bezier` calls. */
export type BezierArgs = [x1: number, y1: number, x2: number, y2: number];

/** Positional argument tuple for legacy `ramp` calls. */
export type RampArgs = [
  frame: number,
  at: number,
  dur?: number,
  easing?: Easing,
];

/** Positional argument tuple for legacy `mix` calls. */
export type MixArgs = [t: number, from: number, to: number];

/** Positional argument tuple for legacy `mixToken` calls. */
export type MixTokenArgs = [t: number, from: string, to: string];

/** Positional argument tuple for legacy `enter` and `leave` calls. */
export type EntranceArgs = [frame: number, at: number, opts?: EntranceOptions];

/** Positional argument tuple for legacy `enterAt` calls. */
export type EnterAtArgs = [
  frame: number,
  at: number,
  index: number,
  opts?: EntranceOptions,
];

/** Positional argument tuple for legacy `pop` calls. */
export type PopArgs = [
  frame: number,
  at: number,
  config?: Partial<SpringConfig>,
  durationInFrames?: number,
];

/** Positional argument tuple for legacy `press` calls. */
export type PressArgs = [frame: number, at: number, depth?: number];

/** Positional argument tuple for legacy `countTo` calls. */
export type CountToArgs = [frame: number, at: number, to: number, dur?: number];

/** Positional argument tuple for legacy `typed` calls. */
export type TypedArgs = [frame: number, at: number, text: string, cps?: number];

/** Positional argument tuple for legacy `loopPhase` and `wave` calls. */
export type LoopArgs = [frame: number, period: number, offset?: number];

/** Positional argument tuple for legacy `loopEnvelope` calls. */
export type LoopEnvelopeArgs = [
  frame: number,
  duration: number,
  fadeFrames?: number,
];

/** Named and positional dispatch handlers for `_withLegacyArguments`. */
export type LegacyHandlers<
  Options extends object,
  Arguments extends [number, ...unknown[]],
  Result,
> = {
  named: (options: Readonly<Options>) => Result;
  positional: (...values: Arguments) => Result;
};

/** Callable signature accepting a named options object or legacy arguments. */
export type LegacyMotionCall<
  Options extends object,
  Arguments extends [number, ...unknown[]],
  Result,
> = (...values: [Readonly<Options>] | Arguments) => Result;
