import { propEq } from "@avandar/utils";
import type { Input } from "../ChosenServiceAccess.schema";

/** A place on the stage. */
export type ServicePlace = { x: number; y: number };

/** Where one service has its door, its floor and the way up to it. */
export type ServiceEntranceLayout = {
  id: string;
  /** The middle of the door, where a person inside stands. */
  x: number;
  /**
   * The doorway, from its open side to its wall. `threshold` is the floor
   * inside. `head` is as low as the frame reaches on the open side.
   */
  door: {
    left: number;
    right: number;
    top: number;
    head: number;
    threshold: number;
  };
  /** The way up from the forecourt, to where the landing ends. */
  approach: ServicePlace[];
};

/** The whole scene's geometry. Every part of it is drawn from this. */
export type ServiceAccessLayout = {
  entrances: ServiceEntranceLayout[];
  chosen: ServiceEntranceLayout;
  /** What the participant goes on, from the start to the back of the door. */
  floor: ServicePlace[];
  /** Where the participant waits before the way is clear. */
  startX: number;
};

const DOORS = { left: 160, width: 640 };
/**
 * The doorway around its middle. A wheelchair is 27 behind the middle of the
 * person and 33 in front of it, and the folded door stands on the far side.
 */
const DOORWAY = { left: 42, right: 48, top: 214, head: 236 };
/** Floor heights. A step is as high as the landing is above its threshold. */
const LEVELS = { forecourt: 432, landing: 356, step: 326 };
/** From the hinge of an unfolded ramp to its foot. */
const RAMP_RUN = 58;
/** What the foot of a ramp rests on, past the end of the way up. */
const FOOT_REST = 6;
/** The level floor past a door, for whatever is moved out of its way. */
const PARKING_ROOM = 72;
/** The longest way up. More of it would only make the slope flatter. */
const LONGEST_APPROACH = 100;
const START_X = 60;
/** The first place that is level for a whole wheelchair at the start. */
const FIRST_APPROACH = 94;
/** What a head on the way up needs beside the wall of the door before. */
const HEAD_ROOM = 12;

/** The way up to a door, which begins past the wall of the one before. */
function _getApproach({
  door,
  neighborRight,
  hasRamp,
}: Readonly<{
  door: ServiceEntranceLayout["door"];
  neighborRight: number;
  hasRamp: boolean;
}>): ServicePlace[] {
  const top = door.left - RAMP_RUN;
  const foot = Math.max(
    FIRST_APPROACH,
    neighborRight + HEAD_ROOM,
    top - LONGEST_APPROACH,
  );
  const end = hasRamp ? top + FOOT_REST : door.right + PARKING_ROOM;
  return [
    { x: foot, y: LEVELS.forecourt },
    { x: top, y: LEVELS.landing },
    { x: end, y: LEVELS.landing },
  ];
}

/**
 * The geometry of the access scene: where each service has its door, and what
 * the participant goes on to the chosen one. The barrier, the staff and the
 * participant all read it, so that they meet where they are drawn.
 */
export function getServiceAccessLayout(
  input: Readonly<Input>,
): ServiceAccessLayout {
  const { services, accessChange, chosenServiceId } = input;
  const hasRamp = accessChange === "unfold-ramp";
  const spacing = DOORS.width / services.length;
  const entrances = services.map(({ id }, index) => {
    const x = DOORS.left + (index + 0.5) * spacing;
    const door = {
      left: x - DOORWAY.left,
      right: x + DOORWAY.right,
      top: DOORWAY.top,
      head: DOORWAY.head,
      threshold: hasRamp ? LEVELS.step : LEVELS.landing,
    };
    const neighborRight = index === 0 ? 0 : door.right - spacing;
    return {
      id,
      x,
      door,
      approach: _getApproach({ door, neighborRight, hasRamp }),
    };
  });
  const chosen = entrances.find(propEq("id", chosenServiceId))!;
  const [foot, top] = chosen.approach;
  const { left, right, threshold } = chosen.door;
  return {
    entrances,
    chosen,
    startX: START_X,
    floor: [
      { x: 0, y: LEVELS.forecourt },
      foot,
      top,
      { x: left, y: threshold },
      { x: right, y: threshold },
    ],
  };
}
