import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./AidCargoModeHandoff.schema";

/** The last frame something rests on, and the frame its move ends on. */
export type CargoSpan = { from: number; to: number };

/** What moves the load from one carrier to the next. */
export type CargoMethod = "hoist" | "handcart";

/**
 * The steps that take a load from one carrier to the next. Each one starts
 * where the one before it ends.
 */
export type CargoTransfer = {
  method: CargoMethod;
  /** The first frame that shows any equipment. */
  cue: number;
  /** The equipment comes to the load. Its end is the contact. */
  reach: CargoSpan;
  /** The load leaves its deck, up on lines or down on the cart. */
  leave: CargoSpan;
  across: CargoSpan;
  /** The load comes to the next deck. Its end is the contact. */
  land: CargoSpan;
  /** The equipment lets go and is gone. */
  clear: CargoSpan;
  /** How many frames each parcel is behind the one in front of it. */
  lag: number;
};

/** When every step of a cargo handoff happens. */
export type CargoSchedule = {
  /** From each carrier to the next one. */
  transfers: CargoTransfer[];
  /** The drive of each carrier after the first one. */
  drives: CargoSpan[];
};

/** The theme's timing a schedule is made from. */
export type ScheduleMotion = Pick<
  VideoMotion,
  "scale" | "scaleStagger" | "loopFade"
>;

const LOOP_FRAMES = 180;
/** How long the last picture stands before the loop fades out. */
const LEAST_HOLD = 12;

/**
 * Both transfers: the last frame at rest, and how many frames after that each
 * step ends. The second one ends on a cart, which takes longer to unload.
 */
const TRANSFERS = [
  { rest: 32, ends: { reach: 3, leave: 10, across: 21, land: 27, clear: 30 } },
  { rest: 84, ends: { reach: 3, leave: 10, across: 21, land: 30, clear: 33 } },
];

const DRIVES: CargoSpan[] = [
  { from: 62, to: 84 },
  { from: 117, to: 140 },
];

/** The first parcel leads the last one by this many frames at most. */
const MOST_SPREAD = 2;
/** The shortest share of its frames that a theme can leave a step. */
const LEAST_PACE = 1 / 3;

/**
 * The share of its planned frames that a step takes: less under a faster
 * tempo, and never more, because the next step has its own cue.
 */
function _getPace({ scale }: Readonly<ScheduleMotion>): number {
  return Math.max(LEAST_PACE, Math.min(1, scale(1)));
}

function _getLag({
  motion,
  method,
  numParcels,
}: Readonly<{
  motion: ScheduleMotion;
  method: CargoMethod;
  numParcels: number;
}>): number {
  // A cart has one deck, so its load moves as one.
  if (method === "handcart" || numParcels < 2) {
    return 0;
  }
  const lag = motion.scaleStagger(1);
  const most = (MOST_SPREAD * _getPace(motion)) / (numParcels - 1);
  // An endless frame times no stagger is not a number.
  return Number.isNaN(lag) ? 0 : Math.min(lag, most);
}

function _getTransfer({
  motion,
  numParcels,
  method,
  rest,
  ends,
}: Readonly<
  (typeof TRANSFERS)[number] & {
    motion: ScheduleMotion;
    numParcels: number;
    method: CargoMethod;
  }
>): CargoTransfer {
  const lag = _getLag({ motion, method, numParcels });
  const spread = lag * (numParcels - 1);
  const pace = _getPace(motion);
  const [reached, left, crossed, landed, cleared] = [
    ends.reach,
    ends.leave,
    ends.across,
    ends.land,
    ends.clear,
  ].map((length) => {
    return rest + length * pace;
  });
  // The parcel in front is done early enough for the last one to follow it
  // and still end each step on time.
  return {
    method,
    cue: rest + 1,
    reach: { from: rest, to: reached },
    leave: { from: reached, to: left - spread },
    across: { from: left, to: crossed - spread },
    land: { from: crossed, to: landed - spread },
    clear: { from: landed, to: cleared },
    lag,
  };
}

/**
 * The frames of one theme's cargo handoff, for `getCargoSceneFromFrame`.
 *
 * Transfers and drives take turns on cues of their own, and each step fits
 * between them whatever tempo, stagger or curve a theme names. So a carrier
 * never leaves without its load, and the last one stands well before the loop
 * fades out.
 */
export function getCargoScheduleFromMotion({
  motion,
  input: { carriers, parcels, transferMethod },
}: Readonly<{
  motion: ScheduleMotion;
  input: Pick<Input, "carriers" | "parcels" | "transferMethod">;
}>): CargoSchedule {
  const numTransfers = carriers.length - 1;
  const latest = LOOP_FRAMES - motion.loopFade.graphic - LEAST_HOLD;
  return {
    transfers: TRANSFERS.slice(0, numTransfers).map((frames, index) => {
      const isAtTheDock = index === 0 && transferMethod === "hoist-and-cart";
      const method = isAtTheDock ? "hoist" : "handcart";
      const numParcels = parcels.length;
      return _getTransfer({ motion, method, numParcels, ...frames });
    }),
    drives: DRIVES.slice(0, numTransfers).map(({ from, to }) => {
      const end = from + (to - from) * _getPace(motion);
      return { from, to: Math.min(end, latest) };
    }),
  };
}
