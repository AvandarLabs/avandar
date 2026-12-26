import { prop, propEq } from "@avandar/utils";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { getPointOnRoute, type Point } from "../fundingRoute/fundingRoute";
import { getCreditClearance } from "./getCreditClearance";
import {
  getPourRouteFromSeat,
  type CreditDepths,
  type PourRoute,
} from "./getPourRouteFromSeat";
import type { CreditSeat } from "../fundingPlan/getCreditSeatsFromInput";
import type { DonorColumn } from "../fundingPlan/getDonorColumnsFromInput";

/** When one credit leaves its tray, in frames after the pour starts. */
export type PourFlight = PourRoute & {
  /** Its place from the end of the tray that the credits leave from. */
  slot: number;
  from: number;
  to: number;
};

/** When the steps of the pour are over, in frames after it starts. */
export const POUR_FRAMES = {
  /** The trays are fully tipped, and the first credit may leave. */
  tip: 3,
  /** Every credit lies still in the pool. */
  end: 26,
} as const;

/** How long a credit may be on its way, the best first. */
const FLIGHTS = [9, 8, 7, 6];
/** Looks at places and starts that many times for each frame. */
const LOOKS = { places: 4, starts: 2 };
/** Less than this apart is a touch that nobody sees. */
const TOUCH = 0.1;

type Easing = (progress: number) => number;

/** A credit whose start is still open. Its track is one place per look. */
type Traveler = PourRoute & {
  id: number;
  donorIndex: number;
  slot: number;
  track: Point[];
};
type Started = Traveler & { start: number };
type Timing = { frames: number; lag: number; easing: Easing };
/** The credits with their places, the trays they leave, and their size. */
type Pour = {
  seats: readonly CreditSeat[];
  columns: readonly DonorColumn[];
  depths: CreditDepths;
};

/** Where a credit is on one look, or on its tray without a start. */
function _getPlace({
  track,
  start,
  look,
}: Readonly<{ track: Point[]; start?: number; look: number }>): Point {
  const step = start === undefined ? 0 : look - start;
  return track[Math.max(0, Math.min(track.length - 1, step))];
}

/** The order of a donor's credits on the tray: the leftmost place leads. */
function _getSlot({
  seat,
  seats,
}: Readonly<{ seat: CreditSeat; seats: readonly CreditSeat[] }>): number {
  return seats.filter(({ identity, cell }) => {
    const isBefore =
      cell.x < seat.cell.x || (cell.x === seat.cell.x && cell.y > seat.cell.y);
    return identity.donorIndex === seat.identity.donorIndex && isBefore;
  }).length;
}

function _getTravelers({
  seats,
  columns,
  depths,
  frames,
  easing,
}: Readonly<Pour & Readonly<Omit<Timing, "lag">>>): Traveler[] {
  const shares = Array.from(
    { length: frames * LOOKS.places + 1 },
    (_, look) => {
      const frame = look / LOOKS.places;
      return getSteadyProgress({ frame, from: 0, to: frames, easing });
    },
  );
  return seats.map((seat, id) => {
    const { donorIndex } = seat.identity;
    const slot = _getSlot({ seat, seats });
    const column = columns[donorIndex];
    const way = getPourRouteFromSeat({ column, slot, seat, depths });
    const track = shares.map((progress) => {
      return getPointOnRoute({ route: way.route, progress });
    });
    return { ...way, id, donorIndex, slot, track };
  });
}

type Trial = {
  traveler: Traveler;
  start: number;
  others: ReadonlyArray<Traveler & { start?: number }>;
};

/** All moments of the pour that places are compared at. */
const ALL_LOOKS = Array.from(
  { length: POUR_FRAMES.end * LOOKS.places + 1 },
  (_, look) => {
    return look;
  },
);

/** How far a credit with a given start is from another one at a moment. */
function _getRoom({
  traveler,
  start,
  other,
  look,
}: Readonly<
  Omit<Trial, "others"> & { other: Trial["others"][number]; look: number }
>): number {
  return getCreditClearance(
    _getPlace({ track: traveler.track, start, look }),
    _getPlace({ track: other.track, start: other.start, look }),
  );
}

/** Whether a credit with a given start stays clear on its whole way. */
function _isClear({ others, ...trial }: Readonly<Trial>): boolean {
  return others.every((other) => {
    return ALL_LOOKS.every((look) => {
      return _getRoom({ ...trial, other, look }) >= -TOUCH;
    });
  });
}

/** The least room around a credit on its whole way, from a given start. */
function _getClearance({ others, ...trial }: Readonly<Trial>): number {
  return Math.min(
    ...others.flatMap((other) => {
      return ALL_LOOKS.map((look) => {
        return _getRoom({ ...trial, other, look });
      });
    }),
  );
}

type Choice = { start: number; clearance: number };

/** The first start that keeps a credit clear, or else the clearest one. */
function _getStart({
  traveler,
  started,
  waiting,
  lag,
}: Readonly<{
  traveler: Traveler;
  started: readonly Started[];
  waiting: readonly Traveler[];
  lag: number;
}>): Choice {
  const { places, starts } = LOOKS;
  const step = places / starts;
  const earliest = Math.max(
    POUR_FRAMES.tip * places,
    ...started
      .filter(propEq("donorIndex", traveler.donorIndex))
      .map(({ start }) => {
        return start + Math.ceil(lag * starts) * step;
      }),
  );
  const latest = POUR_FRAMES.end * places - (traveler.track.length - 1);
  const numStarts = Math.max(1, Math.floor((latest - earliest) / step) + 1);
  const others = [...started, ...waiting];
  const trials = Array.from({ length: numStarts }, (_, index) => {
    const start = Math.min(latest, earliest + index * step);
    return { traveler, start, others };
  });
  const clear = trials.find(_isClear);
  return clear
    ? { start: clear.start, clearance: 0 }
    : trials
        .map((trial) => {
          return { start: trial.start, clearance: _getClearance(trial) };
        })
        .reduce((best, choice) => {
          return choice.clearance > best.clearance ? choice : best;
        });
}

type Attempt = { started: Started[]; clearance: number };

/** Lets the credits go one by one, each as early as it can stay clear. */
function _getAttempt({
  travelers,
  lag,
}: Readonly<{ travelers: readonly Traveler[]; lag: number }>): Attempt {
  const started = travelers.reduce<Array<Started & Choice>>(
    (gone, traveler, index) => {
      const waiting = travelers.slice(index + 1);
      const choice = _getStart({ traveler, started: gone, waiting, lag });
      gone.push({ ...traveler, ...choice });
      return gone;
    },
    [],
  );
  return { started, clearance: Math.min(...started.map(prop("clearance"))) };
}

/**
 * When each credit goes into the pool, in the order of the seats.
 *
 * The credits whose places are farthest left go first, and every one waits
 * until its way is clear of all the others. So no credit covers another one,
 * and each can be followed from its donor to its place.
 */
export function getPourPlan({
  lag,
  ...pour
}: Readonly<Pour & Readonly<Omit<Timing, "frames">>>): PourFlight[] {
  const { seats } = pour;
  const plan = FLIGHTS.reduce<Attempt & { frames: number }>(
    (best, frames) => {
      if (best.clearance >= -TOUCH) {
        return best;
      }
      const travelers = _getTravelers({ ...pour, frames }).sort(
        (first, second) => {
          const [one, other] = [seats[first.id].cell, seats[second.id].cell];
          return one.x - other.x || other.y - one.y;
        },
      );
      const attempt = _getAttempt({ travelers, lag });
      return attempt.clearance > best.clearance ? { ...attempt, frames } : best;
    },
    { started: [], clearance: Number.NEGATIVE_INFINITY, frames: 0 },
  );
  return [...plan.started]
    .sort((first, second) => {
      return first.id - second.id;
    })
    .map(({ route, contact, slot, start }) => {
      const from = start / LOOKS.places;
      return { route, contact, slot, from, to: from + plan.frames };
    });
}
