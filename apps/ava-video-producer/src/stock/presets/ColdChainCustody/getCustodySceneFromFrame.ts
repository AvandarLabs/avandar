import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import {
  getCustodyScheduleFromMotion,
  type CustodyCue,
  type CustodySchedule,
  type ScheduleMotion,
} from "./getCustodyScheduleFromMotion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { CustodyLayout } from "./getCustodyLayoutFromInput";
import { prop } from "@avandar/utils";

/** One container on one frame. */
export type CustodyRowState = {
  opacity: number;
  /** The middle of the container. */
  containerX: number;
  /**
   * How far each stop's facts have come in. Undefined until the container is
   * at that stop.
   */
  facts: Array<number | undefined>;
};

/** Everything that changes on the custody route, on one frame. */
export type CustodyScene = {
  /** How far each stop heading has come in. */
  headings: number[];
  rows: CustodyRowState[];
  /** The arrival line and all counts. Undefined before the last arrival. */
  receipt: number | undefined;
  /** The outlines around unresolved facts. Undefined while there are none. */
  emphasis: number | undefined;
};

type SceneMotion = ScheduleMotion & Pick<VideoMotion, "travel" | "depart">;

type Options = {
  frame: number;
  motion: SceneMotion;
  layout: Pick<CustodyLayout, "stops" | "rows">;
};

/** What something shows on the frame of its cue at least. */
const FAINTEST = 0.25;

/** Opacity from the frame of a cue on. Undefined before it. */
function _getShown({
  frame,
  motion,
  cue: { at, length },
}: Readonly<{
  frame: number;
  motion: SceneMotion;
  cue: CustodyCue;
}>): number | undefined {
  if (frame < at) {
    return undefined;
  }
  // The cue is the first frame that shows something, not the last without.
  const from = at - 1;
  const { easing } = motion.reveal;
  const shown = getSteadyProgress({ frame, from, to: from + length, easing });
  return Math.max(FAINTEST, shown);
}

function _getRowState({
  frame,
  motion,
  layout,
  schedule,
  crate,
}: Readonly<
  Options & { schedule: CustodySchedule; crate: number }
>): CustodyRowState {
  const { facts, legs, rows } = schedule;
  const ports = layout.stops.map(prop("x"));
  return {
    opacity: _getShown({ frame, motion, cue: rows[crate] }) ?? 0,
    containerX: legs[crate].reduce((x, leg, index) => {
      const { easing } = motion.travel;
      const t = getSteadyProgress({ frame, ...leg, easing });
      return t === 0 ? x : Motion.mix({ t, from: x, to: ports[index + 1] });
    }, ports[0]),
    facts: facts[crate].map((cue) => {
      return _getShown({ frame, motion, cue });
    }),
  };
}

function _getEmphasis({
  frame,
  motion,
  schedule,
}: Readonly<
  Pick<Options, "frame" | "motion"> & { schedule: CustodySchedule }
>): number | undefined {
  const { rise, fall } = schedule.emphasis;
  const shown = _getShown({ frame, motion, cue: rise });
  if (shown === undefined || frame >= fall.to) {
    return undefined;
  }
  const { easing } = motion.depart;
  const gone = getSteadyProgress({ frame, ...fall, easing });
  return Math.max(FAINTEST, Math.min(shown, 1 - gone));
}

/**
 * The custody route on one frame, for `ColdChainCustody`. A container's place
 * and the facts that wait for it come from the same contact frame, so no fact
 * can be on screen before its container has arrived, under any theme.
 */
export function getCustodySceneFromFrame({
  frame,
  motion,
  layout,
}: Readonly<Options>): CustodyScene {
  const schedule = getCustodyScheduleFromMotion({
    motion,
    numCrates: layout.rows.length,
  });
  return {
    headings: schedule.headings.map((cue) => {
      return _getShown({ frame, motion, cue }) ?? 0;
    }),
    rows: layout.rows.map((_, crate) => {
      return _getRowState({ frame, motion, layout, schedule, crate });
    }),
    receipt: _getShown({ frame, motion, cue: schedule.receipt }),
    emphasis: _getEmphasis({ frame, motion, schedule }),
  };
}
