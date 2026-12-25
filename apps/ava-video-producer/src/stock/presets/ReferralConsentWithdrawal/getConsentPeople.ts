import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import {
  CARD,
  getRowMiddle,
  PARTICIPANT_X,
  SLIP,
  WORKER_GAP,
} from "./consentLayout.constants";
import type { ConsentSchedule, Span } from "./getConsentSchedule";
import type { ContactPose, SlipPose } from "./useConsentScene";

type Point = { x: number; y: number };

/** Someone at the desk, and the hand they have on something. */
export type ConsentPerson = Point & { hand?: Point };

type Options = Readonly<
  ConsentSchedule & {
    frame: number;
    slips: readonly SlipPose[];
    contacts: readonly ContactPose[];
  }
>;

/** One thing a person sees to, and when. */
type Errand = { span: Span; row: number };

/**
 * The height at which a person stands who goes from one row to the next. They
 * set out halfway through one errand and are there halfway through the next.
 */
function _getStandingHeight({
  frame,
  errands,
}: Readonly<{ frame: number; errands: readonly Errand[] }>): number {
  const [first, ...others] = errands;
  return others.reduce((height, { span, row }, index) => {
    const { span: before } = errands[index];
    const from = (before.from + before.to) / 2;
    const to = (span.from + span.to) / 2;
    const progress = Math.min(1, Math.max(0, (frame - from) / (to - from)));
    return Motion.mix({ t: progress, from: height, to: getRowMiddle(row) });
  }, getRowMiddle(first.row));
}

/** The participant, who holds the edge of the slip that is turning. */
export function getParticipantFromScene({
  frame,
  turns,
  slips,
}: Options): ConsentPerson {
  const errands = slips.flatMap(({ index, permission }) => {
    const span = turns.get(permission.id);
    return span ? [{ span, row: index }] : [];
  });
  const person = {
    x: PARTICIPANT_X,
    y: _getStandingHeight({ frame, errands }),
  };
  const turning = slips.find(({ isTurning }) => {
    return isTurning;
  });
  // The lower edge of the paper goes up and ends as the upper one.
  return turning
    ? {
        ...person,
        hand: {
          x: SLIP.x,
          y: turning.isWithdrawn ? turning.top : turning.top + turning.height,
        },
      }
    : person;
}

/**
 * The worker, who steps back from the first contact while pulling it along and
 * reaches for the others from there. They are out of the hold place before
 * they go on to the next row.
 */
export function getWorkerFromScene({
  frame,
  slides,
  contacts,
  easing,
}: Options &
  Readonly<{ easing: (progress: number) => number }>): ConsentPerson {
  const errands = contacts
    .flatMap(({ index, contact }) => {
      const span = slides.get(contact.id);
      return span ? [{ span, row: index }] : [];
    })
    .sort((one, other) => {
      return one.span.from - other.span.from;
    });
  const { from, to } = errands[0].span;
  const stepBack = getSteadyProgress({
    frame,
    from,
    to: (from + to) / 2,
    easing,
  });
  const moving = contacts.find(({ isMoving }) => {
    return isMoving;
  });
  return {
    x:
      Motion.mix({ t: stepBack, from: CARD.readyX, to: CARD.heldX }) +
      CARD.width +
      WORKER_GAP,
    y: _getStandingHeight({ frame, errands }),
    ...(moving
      ? {
          hand: {
            x: moving.x + CARD.width,
            y: getRowMiddle(moving.index),
          },
        }
      : {}),
  };
}
