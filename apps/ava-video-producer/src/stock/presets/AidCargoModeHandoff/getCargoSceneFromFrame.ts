import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { CARRIER_REACH, PARCEL_Y } from "./cargoStage.constants";
import { getCargoLayoutFromInput } from "./getCargoLayoutFromInput";
import {
  getCargoScheduleFromMotion,
  type CargoSchedule,
  type CargoSpan,
  type CargoTransfer,
  type ScheduleMotion,
} from "./getCargoScheduleFromMotion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./AidCargoModeHandoff.schema";
import type { CarrierPlace } from "./getCargoLayoutFromInput";

/** One parcel on one frame. */
export type ParcelPose = {
  x: number;
  y: number;
  /** The ID of the carrier it stands on, or "transfer" between two of them. */
  owner: string;
};

/** The line of one parcel on the hoist. */
export type HoistLine = {
  x: number;
  /** From the rail at 0 down to the parcel at 1. */
  length: number;
  /** The middle of its parcel. */
  y: number;
};

/** What holds the load between two carriers. */
export type CargoEquipmentPose = { opacity: number } & (
  | {
      method: "hoist";
      /** From its end over the first deck to its post behind the second one. */
      rail: { from: number; to: number };
      /** One for each parcel, in the order of the parcels. */
      lines: HoistLine[];
    }
  | {
      method: "handcart";
      x: number;
      /** Where the middle of a parcel on its deck is. */
      loadY: number;
    }
);

/** Everything that moves in a cargo handoff, on one frame. */
export type CargoScene = {
  /** The middle of each carrier's deck. */
  carriers: number[];
  parcels: ParcelPose[];
  equipment: CargoEquipmentPose | undefined;
  /** Where the last carrier is to stop, and whether it stands there. */
  mark: { x: number; isReached: boolean };
};

type SceneMotion = ScheduleMotion &
  Pick<VideoMotion, "travel" | "reveal" | "depart">;

type Moment = { frame: number; motion: SceneMotion };

/** One transfer with the decks it runs between. */
type Boundary = {
  transfer: CargoTransfer;
  source: number;
  receiver: number;
  /** Where the post of a hoist stands, right behind the receiving carrier. */
  post: number;
};

/** What equipment shows on the frame of its cue at least. */
const FAINTEST = 0.3;
/** How far the rail of a hoist reaches past the middle of the first deck. */
const RAIL_OVERHANG = 98;
/** From a parked carrier to the post of the hoist. */
const POST_GAP = 8;

function _getTravel({
  frame,
  motion,
  span,
  delay = 0,
}: Readonly<Moment & Readonly<{ span: CargoSpan; delay?: number }>>): number {
  const { easing } = motion.travel;
  return getSteadyProgress({ frame: frame - delay, ...span, easing });
}

/** Where the load is held between two decks, as the middle of a parcel. */
function _getLoadPose({
  boundary: { transfer, source, receiver },
  delay = 0,
  ...moment
}: Readonly<Moment & Readonly<{ boundary: Boundary; delay?: number }>>): {
  x: number;
  y: number;
} {
  const [left, crossed, landed] = [
    transfer.leave,
    transfer.across,
    transfer.land,
  ].map((span) => {
    return _getTravel({ ...moment, span, delay });
  });
  const away = transfer.method === "hoist" ? PARCEL_Y.lifted : PARCEL_Y.onCart;
  return {
    x: Motion.mix({ t: crossed, from: source, to: receiver }),
    y: Motion.mix({ t: left - landed, from: PARCEL_Y.seated, to: away }),
  };
}

/** The frames a parcel is behind the first one. The front one goes first. */
function _getDelay({
  lag,
  index,
  numParcels,
}: Readonly<{ lag: number; index: number; numParcels: number }>): number {
  return lag * (numParcels - 1 - index);
}

type ParcelPoseOptions = Moment &
  Readonly<{
    boundaries: readonly Boundary[];
    /** The middle of each carrier's deck. */
    carriers: readonly number[];
    input: Input;
    index: number;
    /** From the middle of a deck to its place there. */
    slot: number;
  }>;

function _getParcelPose({
  boundaries,
  carriers,
  input,
  index,
  slot,
  ...moment
}: Readonly<ParcelPoseOptions>): ParcelPose {
  const numParcels = input.parcels.length;
  const nextBoundary = boundaries.findIndex(({ transfer: { land, lag } }) => {
    return moment.frame < land.to + _getDelay({ lag, index, numParcels });
  });
  const holder = nextBoundary === -1 ? boundaries.length : nextBoundary;
  const boundary = boundaries[holder];
  const delay = boundary
    ? _getDelay({ lag: boundary.transfer.lag, index, numParcels })
    : 0;
  if (boundary && moment.frame >= boundary.transfer.reach.to + delay) {
    const { x, y } = _getLoadPose({ ...moment, boundary, delay });
    return { x: x + slot, y, owner: "transfer" };
  }
  return {
    x: carriers[holder] + slot,
    y: PARCEL_Y.seated,
    owner: input.carriers[holder].id,
  };
}

/** Comes in on its cue and is gone before anything drives off. */
function _getEquipmentOpacity({
  frame,
  motion,
  transfer: { reach, clear },
}: Readonly<Moment & Readonly<{ transfer: CargoTransfer }>>): number {
  const shown = getSteadyProgress({
    frame,
    ...reach,
    easing: motion.reveal.easing,
  });
  const gone = getSteadyProgress({
    frame,
    ...clear,
    easing: motion.depart.easing,
  });
  return Math.max(FAINTEST, shown) * (1 - gone);
}

function _getHoistLines({
  boundary,
  parcels,
  ...moment
}: Readonly<
  Moment &
    Readonly<{
      boundary: Boundary;
      parcels: readonly ParcelPose[];
    }>
>): HoistLine[] {
  const { reach, land, clear, lag } = boundary.transfer;
  const numParcels = parcels.length;
  return parcels.map(({ x, y }, index) => {
    const delay = _getDelay({ lag, index, numParcels });
    const isDone = moment.frame >= land.to + delay;
    const lowered = _getTravel({ ...moment, span: reach, delay });
    const raised = isDone
      ? _getTravel({ ...moment, span: { ...clear, from: land.to + delay } })
      : 0;
    return { x, y, length: lowered - raised };
  });
}

/** The cart brings its empty deck up to the load, and takes it away again. */
function _getCartLoadY({
  boundary,
  ...moment
}: Readonly<Moment & Readonly<{ boundary: Boundary }>>): number {
  const { reach, clear } = boundary.transfer;
  const [raised, lowered] = [reach, clear].map((span) => {
    return _getTravel({ ...moment, span });
  });
  if (raised === 1 && lowered === 0) {
    return _getLoadPose({ ...moment, boundary }).y;
  }
  return Motion.mix({
    t: raised - lowered,
    from: PARCEL_Y.onCart,
    to: PARCEL_Y.seated,
  });
}

function _getEquipment({
  boundaries,
  parcels,
  ...moment
}: Readonly<
  Moment &
    Readonly<{
      boundaries: readonly Boundary[];
      parcels: readonly ParcelPose[];
    }>
>): CargoEquipmentPose | undefined {
  const { frame } = moment;
  const boundary = boundaries.find(({ transfer: { cue, clear } }) => {
    return frame >= cue && frame < clear.to;
  });
  if (!boundary) {
    return undefined;
  }
  const { transfer, source, post } = boundary;
  const opacity = _getEquipmentOpacity({ ...moment, transfer });
  return transfer.method === "hoist"
    ? {
        method: "hoist",
        opacity,
        rail: { from: source - RAIL_OVERHANG, to: post },
        lines: _getHoistLines({ ...moment, boundary, parcels }),
      }
    : {
        method: "handcart",
        opacity,
        x: _getLoadPose({ ...moment, boundary }).x,
        loadY: _getCartLoadY({ ...moment, boundary }),
      };
}

function _getCarrierXs({
  places,
  drives,
  ...moment
}: Readonly<
  Moment &
    Readonly<{
      places: readonly CarrierPlace[];
      drives: CargoSchedule["drives"];
    }>
>): number[] {
  return places.map(({ park, stop }, index) => {
    if (index === 0) {
      return park;
    }
    const t = _getTravel({ ...moment, span: drives[index - 1] });
    return Motion.mix({ t, from: park, to: stop });
  });
}

/**
 * A cargo handoff on one frame, for `AidCargoModeHandoff`. Carriers, parcels,
 * equipment and the stop mark are all read from one schedule, so a parcel is
 * always held by exactly one of them and never moves by changing hands.
 */
export function getCargoSceneFromFrame({
  input,
  ...moment
}: Readonly<Moment & Readonly<{ input: Input }>>): CargoScene {
  const { frame, motion } = moment;
  const { carriers: places, slots } = getCargoLayoutFromInput(input);
  const { transfers, drives } = getCargoScheduleFromMotion({ motion, input });
  const boundaries = transfers.map((transfer, index) => {
    const [source, receiver] = [places[index].stop, places[index + 1].park];
    const { right } = CARRIER_REACH[input.carriers[index + 1].mode];
    return { transfer, source, receiver, post: receiver + right + POST_GAP };
  });
  const carriers = _getCarrierXs({ ...moment, places, drives });
  const parcels = slots.map((slot, index) => {
    return _getParcelPose({
      ...moment,
      boundaries,
      carriers,
      input,
      index,
      slot,
    });
  });
  return {
    carriers,
    parcels,
    equipment: _getEquipment({ ...moment, boundaries, parcels }),
    mark: {
      x: places[places.length - 1].stop,
      isReached: frame >= drives[drives.length - 1].to,
    },
  };
}
