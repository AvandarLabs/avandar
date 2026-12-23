import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

type Motion = ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;

type Span = { from: number; to: number };

type FoundationSpans = {
  arrivals: [Span, Span];
  lift: Span;
  traitExit: Span;
  slab: Span;
  join: Span;
  copy: Span;
  supports: Span;
};

/** How far every step has come on one frame, each from 0 to 1. */
export type FoundationPhases = {
  /** The line above the cards. */
  opening: number;
  /** Each card's entrance, by its place. */
  arrivals: [number, number];
  /** Both cards on their way up, to make room for the base. */
  lift: number;
  /** Traits that are switched off, on their way out. */
  traitExit: number;
  /** The base's own fade. */
  slab: number;
  /** The halves on their way to each other, or the whole base coming up. */
  join: number;
  /** The base's words. They start only once `join` is 1. */
  copy: number;
  /** Both supports on their way from the base to the cards. */
  supports: number;
};

/** The last frames without a step's paint, and the frames it is done by. */
const CARDS_FROM = 11;
const CARDS_BY = 44;
const LIFT_FRAMES = 14;
const TRAIT_EXIT_FRAMES = 10;
const SLAB_FROM = 44;
const JOIN_FRAMES = 36;
const JOINED_AT = 83;
const SUPPORTS_FROM = 86;
const SUPPORTS_FRAMES = 18;
const SETTLED_AT = 104;

/** How much of a step shows on its cue, however slowly a curve sets out. */
const FIRST_SHARE = 0.2;

function _getShareFromProgress(progress: number): number {
  return FIRST_SHARE + (1 - FIRST_SHARE) * progress;
}

/** A step that starts on its cue and takes its time, up to a last frame. */
function _getSpanFromCue({
  from,
  duration,
  latest,
}: Readonly<{ from: number; duration: number; latest: number }>): Span {
  return { from, to: Math.min(from + duration, latest) };
}

/** A step that ends on its cue and starts as early as it has to. */
function _getSpanToCue({
  to,
  duration,
  earliest,
}: Readonly<{ to: number; duration: number; earliest: number }>): Span {
  return { from: Math.max(to - duration, earliest), to };
}

/** The second card follows the first, but still has time to come in. */
function _getArrivalSpans(motion: Motion): [Span, Span] {
  const stagger = Math.min(motion.scaleStagger(6), 12);
  const getSpan = (from: number): Span => {
    return _getSpanFromCue({ from, duration: motion.hero, latest: CARDS_BY });
  };
  return [getSpan(CARDS_FROM), getSpan(CARDS_FROM + stagger)];
}

function _getSpans(motion: Motion): FoundationSpans {
  return {
    arrivals: _getArrivalSpans(motion),
    lift: _getSpanToCue({
      to: CARDS_BY,
      duration: motion.scale(LIFT_FRAMES),
      earliest: CARDS_FROM,
    }),
    traitExit: _getSpanToCue({
      to: CARDS_BY,
      duration: motion.scale(TRAIT_EXIT_FRAMES),
      earliest: CARDS_FROM,
    }),
    slab: _getSpanFromCue({
      from: SLAB_FROM,
      duration: motion.panel,
      latest: JOINED_AT,
    }),
    join: _getSpanToCue({
      to: JOINED_AT,
      duration: motion.scale(JOIN_FRAMES),
      earliest: SLAB_FROM,
    }),
    copy: _getSpanFromCue({
      from: JOINED_AT,
      duration: motion.reveal.duration,
      latest: SETTLED_AT,
    }),
    supports: _getSpanFromCue({
      from: SUPPORTS_FROM,
      duration: motion.scale(SUPPORTS_FRAMES),
      latest: SETTLED_AT,
    }),
  };
}

/**
 * Samples the whole sequence for `SharedFoundation` and its parts on one
 * clock: the cards, the base that closes under them, its words, and the
 * supports. The theme's tempo and curves shape every step, while the frames
 * that one step waits for another on stay where they are.
 */
export function useFoundationPhases(frame: number): FoundationPhases {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const spans = _getSpans(motion);
  const getExit = (span: Readonly<Span>): number => {
    return getSteadyProgress({ frame, ...span, easing: motion.reveal.easing });
  };
  const getTravel = (span: Readonly<Span>): number => {
    return getSteadyProgress({ frame, ...span, easing: motion.travel.easing });
  };
  // A cue is answered on its own frame, before the curve has got anywhere.
  const isDue = (span: Readonly<Span>): boolean => {
    return frame > span.from;
  };
  const getReveal = (span: Readonly<Span>): number => {
    return isDue(span) ? _getShareFromProgress(getExit(span)) : 0;
  };
  const [first, second] = spans.arrivals;
  return {
    opening: getReveal(first),
    arrivals: [getReveal(first), getReveal(second)],
    lift: getTravel(spans.lift),
    traitExit: getExit(spans.traitExit),
    slab: getReveal(spans.slab),
    join: getTravel(spans.join),
    copy: getReveal(spans.copy),
    supports: isDue(spans.supports)
      ? _getShareFromProgress(getTravel(spans.supports))
      : 0,
  };
}
