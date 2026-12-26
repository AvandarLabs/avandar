import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** A step's first resting frame and the frame it is finished on. */
export type Span = { from: number; to: number };

/** Every step of the binding, each starting after the one it depends on. */
export type ReportSchedule = {
  header: Span;
  excerpts: Span[];
  binds: Span[];
  numbers: Span[];
  tray: Span;
  drop: Span;
  contact: Span;
  /** The curve of every move, which first arrives on the move's last frame. */
  landing: VideoMotion["travel"]["easing"];
};

/** Last frame before each step shows, at the authored tempo. */
const CUES = { header: 11, excerpts: 21, bind: 42, tray: 80, drop: 90 };
/** Authored lengths of the steps that follow the loose excerpts. */
const LENGTHS = { bind: 31, number: 7, tray: 10, drop: 42 };
const LOOP_FRAMES = 180;
/** Reading time kept between the landed report and the loop fade. */
const HOLD_FRAMES = 12;
/** The shortest time the contact edge stays lit. */
const MIN_CONTACT_FRAMES = 4;
/** Share of a page's move that passes before the next, at stagger scale 1. */
const BIND_LAG = 0.5;

type Lengths = typeof LENGTHS;
type MainSpans = { bind: Span; tray: Span; drop: Span };

function _getScaledLengths(factor: number): Lengths {
  return {
    bind: LENGTHS.bind * factor,
    number: LENGTHS.number * factor,
    tray: LENGTHS.tray * factor,
    drop: LENGTHS.drop * factor,
  };
}

function _getMainSpans({
  lengths,
  cues,
}: Readonly<{
  lengths: Lengths;
  cues: { tray: number; drop: number };
}>): MainSpans {
  const bindTo = CUES.bind + lengths.bind;
  const trayFrom = Math.max(cues.tray, bindTo + lengths.number);
  const trayTo = trayFrom + lengths.tray;
  const dropFrom = Math.max(cues.drop, trayTo);
  return {
    bind: { from: CUES.bind, to: bindTo },
    tray: { from: trayFrom, to: trayTo },
    drop: { from: dropFrom, to: dropFrom + lengths.drop },
  };
}

/** The authored cues, or evenly shortened steps when a tempo runs late. */
function _getFittedSpans({
  factor,
  latestContact,
}: Readonly<{
  factor: number;
  latestContact: number;
}>): MainSpans & { numberLength: number } {
  const authored = _getScaledLengths(factor);
  const spans = _getMainSpans({ lengths: authored, cues: CUES });
  if (spans.drop.to <= latestContact) {
    return { ...spans, numberLength: authored.number };
  }
  const total = LENGTHS.bind + LENGTHS.number + LENGTHS.tray + LENGTHS.drop;
  const lengths = _getScaledLengths((latestContact - CUES.bind) / total);
  return {
    ..._getMainSpans({ lengths, cues: { tray: 0, drop: 0 } }),
    numberLength: lengths.number,
  };
}

/** Excerpts in source order, all of them down before the first one binds. */
function _getExcerptSpans({
  motion,
  numPages,
}: Readonly<{ motion: VideoMotion; numPages: number }>): Span[] {
  const room = CUES.bind - CUES.excerpts;
  const length = Math.min(motion.reveal.duration, room);
  const stagger = Math.min(
    motion.stagger.list,
    (room - length) / Math.max(1, numPages - 1),
  );
  return Array.from({ length: numPages }, (_, index) => {
    const from = CUES.excerpts + index * stagger;
    return { from, to: from + length };
  });
}

/**
 * Moves in page order that fill the whole bind: all at once without a
 * stagger, overlapped at the authored one, and one by one at a wide one.
 */
function _getBindSpans({
  bind,
  numPages,
  motion,
}: Readonly<{ bind: Span; numPages: number; motion: VideoMotion }>): Span[] {
  const lag = (BIND_LAG * motion.scaleStagger(1)) / motion.scale(1);
  const length = (bind.to - bind.from) / (1 + (numPages - 1) * lag);
  return Array.from({ length: numPages }, (_, index) => {
    // Counted back from the end, so the last page lands on the exact frame.
    const to = bind.to - (numPages - 1 - index) * length * lag;
    // The first page starts on its cue, whatever the division rounds to.
    return { from: index === 0 ? bind.from : to - length, to };
  });
}

/**
 * Frames of every step for one theme's motion and page count. Tempo and
 * stagger change how long a step takes, never the order of two steps, and
 * the landed report always holds before the loop fade. Read by
 * `useReportScene`, which hands it to `getReportSceneFromLayout`.
 */
export function getReportScheduleFromMotion({
  motion,
  numPages,
}: Readonly<{ motion: VideoMotion; numPages: number }>): ReportSchedule {
  const latestRest = LOOP_FRAMES - 1 - motion.loopFade.graphic - HOLD_FRAMES;
  const { bind, tray, drop, numberLength } = _getFittedSpans({
    factor: motion.scale(1),
    latestContact: latestRest - MIN_CONTACT_FRAMES,
  });
  const binds = _getBindSpans({ bind, numPages, motion });
  return {
    header: {
      from: CUES.header,
      to:
        CUES.header +
        Math.min(motion.reveal.duration, CUES.excerpts - CUES.header),
    },
    excerpts: _getExcerptSpans({ motion, numPages }),
    binds,
    numbers: binds.map(({ to }) => {
      return { from: to, to: to + numberLength };
    }),
    tray,
    drop,
    contact: {
      from: drop.to,
      to: Math.min(drop.to + motion.panel, latestRest),
    },
    landing: getLandingEasingFromCurve(motion.travel.easing),
  };
}
