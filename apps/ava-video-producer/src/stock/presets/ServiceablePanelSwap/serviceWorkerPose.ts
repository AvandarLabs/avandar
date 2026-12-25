import { Motion } from "../../../motion";
import { SERVICE_CASE, SERVICE_PART } from "./getServiceLayoutFromInput";
import type { ServiceSteps } from "./getServiceSceneFromFrame";

/** A place on the stage. */
export type ServicePoint = { x: number; y: number };

/** Where the worker stands and has both hands. */
export type ServiceWorkerPose = {
  /** The shoulders, from which both arms start. */
  body: ServicePoint;
  left: ServicePoint;
  right: ServicePoint;
  /** How firmly each hand holds something, from 0 to 1. */
  hold: { left: number; right: number };
};

type Options = {
  steps: ServiceSteps;
  slotX: number;
  original: ServicePoint;
  replacement: ServicePoint;
  latchSlide: number;
};

/** The height of the latch's leaves, just below the case. */
export const LATCH_Y: number = SERVICE_CASE.bottom + 9;
/** From the shoulders to a hand at rest. */
const REST = { x: 10, y: 5 };
/** From the worker's shoulders to the side of the part they carry. */
const BESIDE = 24;
/** The shoulders below a hand on the latch. */
const BELOW_LATCH = 48;
/** How much lower the worker stands with a part below the case. */
const CROUCH = 54;
/**
 * How far down the side of a part the hand is. In the case it reaches only the
 * lower corner, through the opening.
 */
const GRIP = { inCase: 122, onFloor: 40 };
/** Where a hand goes first when it lets go of a seated part. */
const LET_GO = { inwards: 8, below: 16 };
/** From the inner end of a leaf to the hand on it, and on to the shoulders. */
const OPENING = { hand: 8, body: 14 };
const SHUTTING = { hand: 30, body: 14 };

function _mixPoints({
  t,
  from,
  to,
}: Readonly<{
  t: number;
  from: ServicePoint;
  to: ServicePoint;
}>): ServicePoint {
  return {
    x: Motion.mix({ t, from: from.x, to: to.x }),
    y: Motion.mix({ t, from: from.y, to: to.y }),
  };
}

/** The hand on the side of a part that has come this far out of the case. */
function _getGrip({
  part,
  outside,
  side,
}: Readonly<{
  part: ServicePoint;
  outside: number;
  side: "left" | "right";
}>): ServicePoint {
  return {
    x: side === "left" ? part.x : part.x + SERVICE_PART.width,
    y: part.y + Motion.mix({ t: outside, from: GRIP.inCase, to: GRIP.onFloor }),
  };
}

/** The points that the worker's hands go to, on this frame. */
function _getContacts({
  steps,
  slotX,
  original,
  replacement,
  latchSlide,
}: Readonly<Options>) {
  const middle = slotX + SERVICE_PART.width / 2;
  return {
    opening: { x: middle + latchSlide + OPENING.hand, y: LATCH_Y },
    shutting: { x: middle - latchSlide - SHUTTING.hand, y: LATCH_Y },
    original: _getGrip({
      part: original,
      outside: steps.takeOut,
      side: "right",
    }),
    replacement: _getGrip({
      part: replacement,
      outside: 1 - steps.seat,
      side: "left",
    }),
  };
}

type Contacts = ReturnType<typeof _getContacts>;

/** The shoulders, which follow whatever the hands do. */
function _getBody({
  steps,
  slotX,
  original,
  replacement,
  contacts,
}: Readonly<
  Pick<Options, "steps" | "slotX" | "original" | "replacement"> & {
    contacts: Contacts;
  }
>): ServicePoint {
  const upright = LATCH_Y + BELOW_LATCH;
  const atLatch = { x: contacts.opening.x + OPENING.body, y: upright };
  const waiting = {
    x: slotX + SERVICE_PART.width / 2 + OPENING.hand + OPENING.body,
    y: upright + CROUCH / 2,
  };
  const besideOriginal = {
    x: original.x + SERVICE_PART.width + BESIDE,
    y: upright + CROUCH * steps.takeOut,
  };
  // The hand on the latch moves in from the open leaf, and the worker with it.
  const shutting = contacts.shutting.x + SHUTTING.body - (slotX - BESIDE);
  const besideReplacement = {
    x: replacement.x - BESIDE + (steps.shut > 0 ? shutting : 0),
    y: upright + CROUCH * (1 - steps.seat),
  };
  return [
    { t: steps.reach, to: atLatch },
    { t: steps.grip, to: besideOriginal },
    { t: steps.walk, to: besideReplacement },
  ].reduce<ServicePoint>((from, { t, to }) => {
    return _mixPoints({ t, from, to });
  }, waiting);
}

/**
 * The worker's stance and both hands, from how far each step of the swap has
 * come. A hand that holds nothing is at the worker's side.
 */
export function getWorkerFromSteps(
  options: Readonly<Options>,
): ServiceWorkerPose {
  const { steps } = options;
  const contacts = _getContacts(options);
  const body = _getBody({ ...options, contacts });
  const left = { x: body.x - REST.x, y: body.y + REST.y };
  const right = { x: body.x + REST.x, y: body.y + REST.y };
  const belowOriginal = { x: contacts.original.x, y: contacts.opening.y };
  const belowReplacement = {
    x: contacts.replacement.x + LET_GO.inwards,
    y: LATCH_Y + LET_GO.below,
  };
  return {
    body,
    left: [
      { t: steps.reach, to: contacts.opening },
      // Along the leaf into the opening first, and only then up through it.
      { t: Math.min(1, 2 * steps.grip), to: belowOriginal },
      { t: Math.max(0, 2 * steps.grip - 1), to: contacts.original },
      { t: steps.release, to: left },
      { t: steps.seat, to: contacts.shutting },
    ].reduce<ServicePoint>((from, { t, to }) => {
      return _mixPoints({ t, from, to });
    }, left),
    right: [
      { t: steps.gripNew, to: contacts.replacement },
      // Straight down through the opening before the leaves come together.
      { t: Math.min(1, 2 * steps.letGo), to: belowReplacement },
      { t: Math.max(0, 2 * steps.letGo - 1), to: right },
    ].reduce<ServicePoint>((from, { t, to }) => {
      return _mixPoints({ t, from, to });
    }, right),
    hold: {
      left: Math.max(steps.reach - steps.release, steps.seat),
      right: steps.gripNew - steps.letGo,
    },
  };
}
