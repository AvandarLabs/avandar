import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The last frame something rests on, and the frame its move ends on. */
type ClinicSpan = { from: number; to: number };

/** The first frame something is seen on, and how long it takes to come in. */
export type ClinicCue = { at: number; length: number };

/** The frames on which one booked pair is emphasized. */
export type HighlightWindow = {
  /** The first frame. */
  at: number;
  /** The first frame without it. */
  gone: number;
  /** How long it takes to come in, and to go out. */
  blink: number;
};

/** When everything around the moving clinic happens. */
export type ClinicSchedule = {
  setting: ClinicCue;
  /** Each row of the roster fading in, from top to bottom. */
  rows: ClinicCue[];
  /** The globe on its way out. */
  globe: ClinicSpan;
  /** The awning closing at the first site. */
  fold: ClinicSpan;
  /** The way to the second site. Its end is the dock. */
  drive: ClinicSpan;
  /** The awning opening, and people stepping into their rows, from the dock. */
  open: ClinicSpan;
  /** The header line and who has which slot. They answer the dock. */
  bookings: ClinicCue;
  /** One window for each booked pair, in the order of their numbers. */
  highlights: HighlightWindow[];
  totals: ClinicCue;
};

/** The theme's timing a schedule is made from. */
export type ScheduleMotion = Pick<
  VideoMotion,
  | "scale"
  | "scaleStagger"
  | "hero"
  | "reveal"
  | "sheet"
  | "panel"
  | "press"
  | "chip"
>;

/** Whole well before the clinic folds. */
const SETTING = { at: 12, longest: 24 };
/** The last row of the roster follows the first by this much at most. */
const ROWS = { longest: 12, longestSpread: 12 };
const GLOBE = { from: 36, longest: 13 };
const FOLD = { from: 41, longest: 9 };
const DRIVE = { from: 50, longest: 34 };
const OPEN = { longest: 17 };
const TOTALS = { at: 133, longest: 5 };

/** Pairs light up between the last tag and the first total. */
const HIGHLIGHTS = {
  at: 103,
  /** Up to three pairs take turns. More light up in groups of three. */
  mostInTurn: 3,
  turn: 10,
  groupTurn: 15,
  longestBlink: 3,
};

/**
 * What a theme asks for, up to a limit. A tempo of 0 takes forever, and
 * forever times nothing is no number: a theme that asks for that gets nothing.
 */
function _getCapped({
  themed,
  most,
}: Readonly<{ themed: number; most: number }>): number {
  return Number.isNaN(themed) ? 0 : Math.min(themed, most);
}

function _getSpan({
  from,
  themed,
  longest,
}: Readonly<{ from: number; themed: number; longest: number }>): ClinicSpan {
  return { from, to: from + _getCapped({ themed, most: longest }) };
}

function _getRows({
  motion,
  numRows,
}: Readonly<{ motion: ScheduleMotion; numRows: number }>): ClinicCue[] {
  const stagger = _getCapped({
    themed: motion.scaleStagger(1),
    most: ROWS.longestSpread / Math.max(1, numRows - 1),
  });
  const length = _getCapped({
    themed: motion.reveal.duration,
    most: ROWS.longest,
  });
  return Array.from({ length: numRows }, (_, index) => {
    return { at: SETTING.at + index * stagger, length };
  });
}

function _getHighlights({
  motion,
  numPairs,
}: Readonly<{ motion: ScheduleMotion; numPairs: number }>): HighlightWindow[] {
  const { at, mostInTurn, turn, groupTurn, longestBlink } = HIGHLIGHTS;
  const isInTurn = numPairs <= mostInTurn;
  const blink = _getCapped({
    themed: motion.press.duration,
    most: longestBlink,
  });
  return Array.from({ length: numPairs }, (_, index) => {
    const step = isInTurn ? index : Math.floor(index / mostInTurn);
    const length = isInTurn ? turn : groupTurn;
    const start = at + step * length;
    return { at: start, gone: start + length, blink };
  });
}

/**
 * The frames of one theme's moving clinic, for `getClinicSceneFromFrame`.
 *
 * Fold, drive and opening form one chain: nothing drives before the awning is
 * closed, and the awning, the header line and the tags all start from the end
 * of the drive itself. A slower tempo only gets the time its step has, so the
 * clinic docks by frame 84 and the picture is settled by frame 138.
 */
export function getClinicScheduleFromMotion({
  motion,
  numRows,
  numPairs,
}: Readonly<{
  motion: ScheduleMotion;
  numRows: number;
  numPairs: number;
}>): ClinicSchedule {
  const drive = _getSpan({ ...DRIVE, themed: motion.scale(DRIVE.longest) });
  // On a whole frame, so that what answers the dock is not a frame late.
  const dock = Math.ceil(drive.to);
  return {
    setting: {
      at: SETTING.at,
      length: _getCapped({ themed: motion.hero, most: SETTING.longest }),
    },
    rows: _getRows({ motion, numRows }),
    globe: _getSpan({ ...GLOBE, themed: motion.sheet }),
    fold: _getSpan({ ...FOLD, themed: motion.panel }),
    drive: { ...drive, to: dock },
    open: _getSpan({
      ...OPEN,
      from: dock,
      themed: motion.scale(OPEN.longest),
    }),
    bookings: {
      at: dock + 1,
      length: _getCapped({
        themed: motion.reveal.duration,
        most: OPEN.longest,
      }),
    },
    highlights: _getHighlights({ motion, numPairs }),
    totals: {
      at: TOTALS.at,
      length: _getCapped({ themed: motion.chip, most: TOTALS.longest }),
    },
  };
}
