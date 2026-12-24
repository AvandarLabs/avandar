import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getServiceFloor } from "./servicePaint/getServiceFloor";
import { ServiceInkGeometry } from "./servicePaint/ServiceInkGeometry";
import {
  BUILT_IN_THEMES,
  getInk,
  getMarked,
  JOURNEYS,
  NAMED_INPUTS,
  SHAPE_THEMES,
} from "./servicePaint/serviceStage";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ServiceInk } from "./servicePaint/getServiceInkFromMarkup";

/** What a person goes on or stands in front of, and never runs into. */
const GROUND_MARKS = [
  "data-forecourt",
  "data-access-route",
  "data-threshold",
  "data-entrance-room",
];
/** The room that is left around a moving person in a theme that ships. */
const USUAL_ROOM = 1.5;
/** Around the same person in the heaviest lines a theme may name. */
const LEAST_ROOM = 0.25;

type Drawing = Readonly<{ input: Input; frame: number; themeName?: string }>;

function _isGround({
  shape,
  input,
}: Readonly<{ shape: ServiceInk; input: Input }>): boolean {
  const { marks } = shape;
  const isUnfoldedRamp =
    input.accessChange === "unfold-ramp" &&
    ["data-barrier", "data-barrier-handle"].some((mark) => {
      return marks[mark] === input.chosenServiceId;
    });
  return (
    isUnfoldedRamp ||
    GROUND_MARKS.some((mark) => {
      return mark in marks;
    })
  );
}

function _getPeopleAndObstacles(drawing: Drawing): {
  participant: ServiceInk[];
  obstacles: ServiceInk[];
} {
  const ink = getInk(drawing);
  const participant = getMarked({ ink, mark: "data-participant-position" });
  return {
    participant,
    obstacles: ink.filter((shape) => {
      return (
        !participant.includes(shape) &&
        !_isGround({ shape, input: drawing.input })
      );
    }),
  };
}

/** Everything the participant touches or comes too close to in a frame. */
function _getStrikes({
  leastRoom,
  ...drawing
}: Drawing & { leastRoom: number }): string[] {
  const { participant, obstacles } = _getPeopleAndObstacles(drawing);
  assert.ok(participant.length > 0);
  const room = ServiceInkGeometry.getBounds(participant);
  return obstacles
    .filter((obstacle) => {
      const { left, right, top, bottom } = ServiceInkGeometry.getBounds([
        obstacle,
      ]);
      return (
        left - leastRoom < room.right &&
        right + leastRoom > room.left &&
        top - leastRoom < room.bottom &&
        bottom + leastRoom > room.top
      );
    })
    .flatMap((obstacle) => {
      const clearance = Math.min(
        ...participant.map((part) => {
          return ServiceInkGeometry.getClearance({
            first: part,
            second: obstacle,
          });
        }),
      );
      return clearance < leastRoom
        ? [`f${drawing.frame}: ${clearance.toFixed(2)} from ${obstacle.source}`]
        : [];
    });
}

Object.entries(JOURNEYS).forEach(([name, input]) => {
  test(`${name}: the participant strikes nothing from f24 to f116`, () => {
    const frames = [
      ...getQuarterFrames({ from: 24, to: 44 }).filter((frame) => {
        return Number.isInteger(frame);
      }),
      ...getQuarterFrames({ from: 78, to: 116 }),
    ];
    assert.deepEqual(
      frames.flatMap((frame) => {
        return _getStrikes({ input, frame, leastRoom: USUAL_ROOM });
      }),
      [],
    );
  });
});

Object.entries(JOURNEYS).forEach(([name, input]) => {
  test(`${name}: wheels and feet stand on the painted floor`, () => {
    getQuarterFrames({ from: 78, to: 116 }).forEach((frame) => {
      const ink = getInk({ input, frame });
      const floor = getServiceFloor({
        ink,
        chosenId: input.chosenServiceId,
        hasRamp: input.accessChange === "unfold-ramp",
      });
      const getDepth = (point: { x: number; y: number }): number => {
        return Math.min(
          ...floor.map((segment) => {
            return ServiceInkGeometry.getPointDistance({ point, segment });
          }),
        );
      };
      const wheels = getMarked({ ink, mark: "data-participant-wheel" });
      const isWheelchair = input.participantMobility === "wheelchair";
      assert.equal(wheels.length, isWheelchair ? 2 : 0);
      wheels.forEach((wheel) => {
        const { left, right, top, bottom } = ServiceInkGeometry.getBounds([
          wheel,
        ]);
        const gap =
          getDepth({ x: (left + right) / 2, y: (top + bottom) / 2 }) -
          (right - left) / 2;
        assert.ok(Math.abs(gap) < 0.02, `a wheel is ${gap} off at f${frame}`);
      });
      if (!isWheelchair) {
        const [body] = getMarked({ ink, mark: "data-participant-body" });
        const feet = body.lines.map((line) => {
          return line[line.length - 1];
        });
        assert.equal(feet.length, 2);
        feet.forEach((foot) => {
          assert.ok(getDepth(foot) < 0.02, `a foot is off at f${frame}`);
        });
      }
    });
  });
});

Object.entries(JOURNEYS).forEach(([name, input]) => {
  test(`${name}: the participant ends inside, on the entrance's own floor`, () => {
    const ink = getInk({ input, frame: 116 });
    const room = ServiceInkGeometry.getBounds(
      getMarked({
        ink,
        mark: "data-entrance-room",
        value: input.chosenServiceId,
      }),
    );
    const person = ServiceInkGeometry.getBounds(
      getMarked({ ink, mark: "data-participant-position" }),
    );
    assert.ok(person.left > room.left && person.right < room.right);
    assert.ok(person.top > room.top);
    assert.equal(room.bottom, input.accessChange === "unfold-ramp" ? 326 : 356);
  });
});

Object.entries(JOURNEYS).forEach(([name, input]) => {
  test(`${name}: the staff stays out of every doorway and off the participant`, () => {
    getQuarterFrames({ from: 12, to: 116 })
      .filter((frame) => {
        return frame % 1 === 0;
      })
      .forEach((frame) => {
        const ink = getInk({ input, frame });
        const body = getMarked({ ink, mark: "data-staff" }).filter(
          ({ marks }) => {
            return (
              !("data-staff-arm" in marks) && !("data-staff-hand" in marks)
            );
          },
        );
        assert.ok(body.length > 0);
        const { left, right, top, bottom } = ServiceInkGeometry.getBounds(body);
        assert.ok(left > 0 && right < 960 && bottom < 500);
        getMarked({ ink, mark: "data-entrance-room" }).forEach((room) => {
          const door = ServiceInkGeometry.getBounds([room]);
          assert.ok(
            left >= door.right || right <= door.left || top >= door.bottom,
            `the staff stands in a doorway at f${frame}`,
          );
        });
        const person = ServiceInkGeometry.getBounds(
          getMarked({ ink, mark: "data-participant-position" }),
        );
        assert.ok(
          left > person.right || right < person.left || top > person.bottom,
          `the staff and the participant meet at f${frame}`,
        );
      });
  });
});

test("the cleared block is parked off the staff, the doorway and the next door", () => {
  Object.values(JOURNEYS)
    .filter(({ accessChange }) => {
      return accessChange === "clear-entrance";
    })
    .forEach((input) => {
      [78, 116].forEach((frame) => {
        const ink = getInk({ input, frame });
        const [block] = getMarked({
          ink,
          mark: "data-barrier",
          value: input.chosenServiceId,
        });
        const others = ink.filter(({ marks }) => {
          const isOwnHandle =
            marks["data-barrier-handle"] === input.chosenServiceId;
          const isStaffArm =
            "data-staff-arm" in marks || "data-staff-hand" in marks;
          return (
            marks["data-barrier"] !== input.chosenServiceId &&
            !isOwnHandle &&
            !(isStaffArm && frame === 78) &&
            !["data-forecourt", "data-access-route", "data-threshold"].some(
              (mark) => {
                return mark in marks;
              },
            )
          );
        });
        others.forEach((other) => {
          const room = ServiceInkGeometry.getClearance({
            first: block,
            second: other,
          });
          assert.ok(room >= 4, `${room} from ${other.source} at f${frame}`);
        });
      });
    });
});

/** The doors with the least room, in both access changes and mobilities. */
const TIGHTEST_JOURNEYS = [
  "3 services, information, unfold-ramp, wheelchair",
  "3 services, water, clear-entrance, wheelchair",
  "3 services, shelter, unfold-ramp, walking",
  "2 services, information, clear-entrance, walking",
];

SHAPE_THEMES.forEach((themeName) => {
  test(`${themeName}: no line is heavy or rough enough to touch the participant`, () => {
    const leastRoom = BUILT_IN_THEMES.includes(themeName)
      ? USUAL_ROOM
      : LEAST_ROOM;
    TIGHTEST_JOURNEYS.forEach((name) => {
      const input = JOURNEYS[name];
      assert.ok(input, name);
      const frames = getQuarterFrames({ from: 78, to: 116 }).filter((frame) => {
        return frame % 0.75 === 0;
      });
      assert.deepEqual(
        frames.flatMap((frame) => {
          return _getStrikes({ input, frame, themeName, leastRoom });
        }),
        [],
        name,
      );
    });
  });

  test(`${themeName}: every shape stays on the stage`, () => {
    Object.values(NAMED_INPUTS).forEach((input) => {
      [12, 30, 49, 64, 78, 90, 116].forEach((frame) => {
        const { left, right, top, bottom } = ServiceInkGeometry.getBounds(
          getInk({ input, frame, themeName }),
        );
        assert.ok(left >= 0 && right <= 960 && top >= 0 && bottom <= 600);
      });
    });
  });
});
