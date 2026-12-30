import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ServiceInkGeometry } from "./servicePaint/ServiceInkGeometry";
import {
  BUILT_IN_THEMES,
  getInk,
  getMarked,
  JOURNEYS,
  NAMED_INPUTS,
} from "./servicePaint/serviceStage";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ServiceInk } from "./servicePaint/getServiceInkFromMarkup";

/**
 * The empty room beside an elbow or a hand that lets a viewer see the arm it is
 * on. Without it the lines of an arm and of what is next to it merge into one.
 */
const OPEN_ROOM = 2;
/** What a rough line may stray into the room between an arm and a head. */
const HEAD_ROOM = 1;
/** The frames on which an arm is on its way: pointing, pushing or walking. */
const MOVING_FRAMES = [
  ...getQuarterFrames({ from: 23, to: 44 }),
  ...getQuarterFrames({ from: 78, to: 116 }),
];
const STILL_FRAMES = [0, 12, 60, 130, 167];

type Drawing = { input: Input; frame: number; themeName?: string };

/** The head of a person: the first circle of the body they are drawn with. */
function _getHead(person: readonly ServiceInk[]): ServiceInk {
  return person.find(({ source }) => {
    return source.startsWith("circle");
  })!;
}

/** One joint of an arm, as wide as the arm is. */
function _getJoint({
  arm,
  index,
}: Readonly<{ arm: ServiceInk; index: number }>): ServiceInk {
  return { ...arm, lines: [[arm.lines[0].at(index)!]] };
}

/** The shapes of the participant in a frame that an arm may run into. */
function _getPerson(drawing: Readonly<Drawing>): {
  torso: ServiceInk;
  head: ServiceInk;
  wheels: ServiceInk[];
  arms: ServiceInk[];
} {
  const ink = getInk(drawing);
  const [body] = getMarked({ ink, mark: "data-participant-body" });
  const [neck, hip] = body.lines[0];
  assert.equal(neck.x, hip.x, "the torso is the body's first line");
  return {
    torso: { ...body, lines: [[neck, hip]] },
    head: _getHead(getMarked({ ink, mark: "data-participant-position" })),
    wheels: getMarked({ ink, mark: "data-participant-wheel" }),
    arms: ["data-participant-arm", "data-participant-far-arm"].map((mark) => {
      const arms = getMarked({ ink, mark });
      assert.equal(arms.length, 1, mark);
      assert.equal(arms[0].lines[0].length, 3, "a shoulder, elbow and hand");
      return arms[0];
    }),
  };
}

/** Each arm of the participant that a viewer cannot make out in a frame. */
function _getLostArms(drawing: Readonly<Drawing>): string[] {
  const { torso, head, wheels, arms } = _getPerson(drawing);
  const hipY = torso.lines[0][1].y;
  return arms.flatMap((arm, index) => {
    const name = ["near", "far"][index];
    const body = [torso, head, arms[1 - index]];
    const [hand, elbow] = [-1, -2].map((joint) => {
      return _getJoint({ arm, index: joint });
    });
    return [
      // A hand that pushes holds the wheel. Past the hip it reads as a leg.
      { part: "hand", joint: hand, others: body },
      { part: "elbow", joint: elbow, others: [...body, ...wheels] },
    ].flatMap(({ part, joint, others }) => {
      const room = Math.min(
        ...others.map((second) => {
          return ServiceInkGeometry.getClearance({ first: joint, second });
        }),
      );
      return room < OPEN_ROOM || joint.lines[0][0].y > hipY
        ? [`f${drawing.frame}: ${room.toFixed(2)} beside the ${name} ${part}`]
        : [];
    });
  });
}

Object.entries(NAMED_INPUTS).forEach(([name, input]) => {
  test(`${name}: the participant visibly has two arms on every frame`, () => {
    assert.deepEqual(
      [...STILL_FRAMES, ...MOVING_FRAMES].flatMap((frame) => {
        return _getLostArms({ input, frame });
      }),
      [],
    );
  });
});

BUILT_IN_THEMES.forEach((themeName) => {
  test(`${themeName}: the working arm keeps off the staff's own head`, () => {
    const frames = [12, ...getQuarterFrames({ from: 44, to: 88 }), 116];
    const touching = Object.entries(JOURNEYS)
      .filter(([, { participantMobility }]) => {
        return participantMobility === "walking";
      })
      .flatMap(([name, input]) => {
        return frames.flatMap((frame) => {
          const staff = getMarked({
            ink: getInk({ input, frame, themeName }),
            mark: "data-staff",
          });
          const [arm] = getMarked({ ink: staff, mark: "data-staff-arm" });
          const room = ServiceInkGeometry.getClearance({
            first: arm,
            second: _getHead(staff),
          });
          return room < HEAD_ROOM
            ? [`${name}, f${frame}: ${room.toFixed(2)}`]
            : [];
        });
      });
    assert.deepEqual(touching, []);
  });
});
