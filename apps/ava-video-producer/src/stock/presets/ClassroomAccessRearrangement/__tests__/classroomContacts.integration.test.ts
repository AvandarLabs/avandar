import assert from "node:assert/strict";
import test from "node:test";
import {
  getDistance,
  getPaintedInkFromMarkup,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  CLASSROOM_INPUT_NAMES,
  CLASSROOM_INPUTS,
  classroomStage,
  EVERY_ROOM,
  drawClassroom,
  getLearnerBox,
  getTableCorners,
  listDesks,
  listFloorLines,
  listLearners,
  type DrawnLearner,
} from "./classroomStage";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { prop } from "@avandar/utils";

type Point = { x: number; y: number };

const { crowded, wheeledFirstHorseshoe } = CLASSROOM_INPUTS;
/** The room between a moving learner and anything they pass. */
const LEAST_GAP = 1;
/** A board as it stands on the wall, for learners who wait beside it. */
const BOARD: Box = { left: 339, top: 99, right: 691, bottom: 206 };

/** How far a box is from a turned rectangle. Below 0 when they overlap. */
function _getGapToCorners({
  box: { left, top, right, bottom },
  corners,
}: Readonly<{ box: Box; corners: readonly Point[] }>): number {
  const own = [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
  const [first, second, third] = corners;
  const width = Math.hypot(second.x - first.x, second.y - first.y);
  const height = Math.hypot(third.x - second.x, third.y - second.y);
  const across = {
    x: (second.x - first.x) / width,
    y: (second.y - first.y) / width,
  };
  const down = {
    x: (third.x - second.x) / height,
    y: (third.y - second.y) / height,
  };
  return Math.max(
    ...[{ x: 1, y: 0 }, { x: 0, y: 1 }, across, down].map((axis) => {
      const [mine, theirs] = [own, corners].map((points) => {
        return points.map(({ x, y }) => {
          return x * axis.x + y * axis.y;
        });
      });
      return Math.max(
        Math.min(...mine) - Math.max(...theirs),
        Math.min(...theirs) - Math.max(...mine),
      );
    }),
  );
}

/** Everything a learner of a frame touches, or comes too close to. */
function _listContacts({
  markup,
  learners = listLearners(markup),
}: Readonly<{ markup: string; learners?: DrawnLearner[] }>): string[] {
  const desks = listDesks(markup);
  const lines = listFloorLines(markup);
  const table = getTableCorners(markup);
  return learners.flatMap((learner, index) => {
    const box = getLearnerBox(learner);
    const isClose = (other: Box): boolean => {
      return learner.pieces.some((piece) => {
        return getDistance(piece, other) < LEAST_GAP;
      });
    };
    const isAtTable = learner.pieces.some((piece) => {
      return _getGapToCorners({ box: piece, corners: table }) < LEAST_GAP;
    });
    const met = learners.slice(index + 1).filter((other) => {
      return getDistance(box, getLearnerBox(other)) < LEAST_GAP;
    });
    return [
      ...(isAtTable ? ["the table"] : []),
      ...(isClose(BOARD) ? ["the board"] : []),
      ...(desks.some(isClose) ? ["a desk"] : []),
      ...(lines.some(isClose) ? ["the edge of the floor"] : []),
      ...met.map(prop("id")),
    ].map((other) => {
      return `${learner.id} at ${learner.at.x.toFixed(0)} ${learner.at.y.toFixed(0)} meets ${other}`;
    });
  });
}

test("nobody touches furniture, the edge of the floor or anybody else", () => {
  CLASSROOM_INPUT_NAMES.forEach((name) => {
    getQuarterFrames({ from: 32, to: 121 }).forEach((frame) => {
      const markup = drawClassroom({ frame, input: CLASSROOM_INPUTS[name] });
      assert.deepEqual(_listContacts({ markup }), [], `${name} f${frame}`);
    });
  });
});

test("every group, focus learner and layout has clear routes", () => {
  EVERY_ROOM.forEach(({ name, input }) => {
    Array.from({ length: 77 }, (_, index) => {
      return 82 + index / 2;
    }).forEach((frame) => {
      const markup = drawClassroom({ frame, input });
      assert.deepEqual(_listContacts({ markup }), [], `${name} f${frame}`);
    });
  });
});

test("the routes are clear in every theme, with the heaviest lines too", () => {
  const { paintThemes, timingThemes } = classroomStage;
  [...new Set([...paintThemes, ...timingThemes])].forEach((themeName) => {
    [crowded, wheeledFirstHorseshoe].forEach((input) => {
      Array.from({ length: 30 }, (_, index) => {
        return 80 + index * 2.25;
      }).forEach((frame) => {
        const markup = drawClassroom({ frame, input, themeName });
        const where = `${themeName} ${input.resolvedLayout} f${frame}`;
        assert.deepEqual(_listContacts({ markup }), [], where);
      });
    });
  });
});

test("the desks part without touching each other, the table or a learner", () => {
  getQuarterFrames({ from: 32, to: 71 }).forEach((frame) => {
    const markup = drawClassroom({ frame });
    const desks = listDesks(markup);
    const corners = getTableCorners(markup);
    desks.forEach((desk, index) => {
      desks.slice(index + 1).forEach((other) => {
        assert.ok(getDistance(desk, other) >= LEAST_GAP, `f${frame} ${index}`);
      });
      const gap = _getGapToCorners({ box: desk, corners });
      assert.ok(gap >= LEAST_GAP, `f${frame}: desk ${index} at the table`);
      listLearners(markup).forEach((learner) => {
        const distance = getDistance(desk, getLearnerBox(learner));
        assert.ok(distance >= LEAST_GAP, `f${frame}: desk ${index}`);
      });
    });
  });
});
