import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import {
  getClinicScheduleFromMotion,
  type ClinicCue,
  type ClinicSchedule,
  type HighlightWindow,
  type ScheduleMotion,
} from "./getClinicScheduleFromMotion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ClinicLayout } from "./getClinicLayoutFromInput";

/** The clinic on one frame. */
export type ClinicPose = {
  x: number;
  y: number;
  /** How far the awning is out: 0 is folded and 1 is open. */
  awning: number;
};

/** Everything that changes around the moving clinic, on one frame. */
export type ClinicScene = {
  /** How far the captions and the map have come in. */
  setting: number;
  /** How far each row of the roster has come in, from top to bottom. */
  rows: number[];
  /** How much of the globe is left. */
  globe: number;
  clinic: ClinicPose;
  /** How far the bookings have come in. Undefined until the clinic docks. */
  bookings: number | undefined;
  /** How strong each pair is emphasized. Undefined while it is not. */
  highlights: Array<number | undefined>;
  totals: number | undefined;
};

type SceneMotion = ScheduleMotion &
  Pick<VideoMotion, "travel" | "entrance" | "exit" | "depart">;

type Moment = Readonly<{ frame: number; motion: SceneMotion }>;

/** What something shows on the frame of its cue at least. */
const FAINTEST = 0.25;

/** Opacity from the frame of a cue on. Undefined before it. */
function _getShown({
  frame,
  motion,
  cue: { at, length },
}: Moment & Readonly<{ cue: ClinicCue }>): number | undefined {
  if (frame < at) {
    return undefined;
  }
  // The cue is the first frame that shows something, not the last without.
  const from = at - 1;
  const { easing } = motion.reveal;
  const shown = getSteadyProgress({ frame, from, to: from + length, easing });
  return Math.max(FAINTEST, shown);
}

function _getHighlight({
  frame,
  motion,
  window: { at, gone, blink },
}: Moment & Readonly<{ window: HighlightWindow }>): number | undefined {
  const cue = { at, length: blink };
  const shown = _getShown({ frame, motion, cue });
  if (shown === undefined || frame >= gone) {
    return undefined;
  }
  const { easing } = motion.depart;
  const from = gone - blink;
  const left = 1 - getSteadyProgress({ frame, from, to: gone, easing });
  return Math.max(FAINTEST, Math.min(shown, left));
}

function _getClinicPose({
  frame,
  motion,
  schedule: { fold, drive, open },
  sites: [start, end],
}: Moment &
  Readonly<{
    schedule: ClinicSchedule;
    sites: ClinicLayout["sites"];
  }>): ClinicPose {
  const { travel, entrance, exit } = motion;
  const t = getSteadyProgress({ frame, ...drive, easing: travel.easing });
  const closed = getSteadyProgress({ frame, ...fold, easing: exit.easing });
  const opened = getSteadyProgress({ frame, ...open, easing: entrance.easing });
  return {
    // The place itself on arrival, without what is lost to rounding.
    x: t === 1 ? end.x : Motion.mix({ t, from: start.x, to: end.x }),
    y: t === 1 ? end.y : Motion.mix({ t, from: start.y, to: end.y }),
    awning: opened > 0 ? opened : 1 - closed,
  };
}

/**
 * The moving clinic on one frame, for `MobileClinicRelocation`. The awning,
 * the header line and the tags take their cue from the end of the drive, so
 * nothing opens and nobody is booked before the clinic has docked, under any
 * theme.
 */
export function getClinicSceneFromFrame({
  frame,
  motion,
  layout,
}: Moment & Readonly<{ layout: ClinicLayout }>): ClinicScene {
  const { sites, roster } = layout;
  const schedule = getClinicScheduleFromMotion({
    motion,
    numRows: roster.numRows,
    numPairs: roster.bookings.length,
  });
  const { easing } = motion.exit;
  return {
    setting: _getShown({ frame, motion, cue: schedule.setting }) ?? 0,
    rows: schedule.rows.map((cue) => {
      return _getShown({ frame, motion, cue }) ?? 0;
    }),
    globe: 1 - getSteadyProgress({ frame, ...schedule.globe, easing }),
    clinic: _getClinicPose({ frame, motion, schedule, sites }),
    bookings: _getShown({ frame, motion, cue: schedule.bookings }),
    highlights: schedule.highlights.map((window) => {
      return _getHighlight({ frame, motion, window });
    }),
    totals: _getShown({ frame, motion, cue: schedule.totals }),
  };
}
