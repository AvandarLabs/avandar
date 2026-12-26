import assert from "node:assert/strict";
import test from "node:test";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import {
  getDistance,
  getUnion,
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  CLASSROOM_INPUTS,
  EVERY_ROOM,
  drawClassroom,
  getFocusId,
  getLearnerBox,
  getMarkedInk,
  getOpening,
  listDesks,
  listFloorLines,
  listLearners,
  listStandings,
} from "./classroomStage";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../ClassroomAccessRearrangement.schema";

type Point = { x: number; y: number };

const {
  default: usual,
  changed,
  noTrace,
  twoWalkers,
  wheeledFirstHorseshoe,
  wheeledLastOfSix,
} = CLASSROOM_INPUTS;
/** The inputs that show the approach. */
const TRACED = [usual, wheeledFirstHorseshoe, twoWalkers, wheeledLastOfSix];
test("everybody ends on the floor, in another arrangement for each layout", () => {
  const read = (input: Input): Point[] => {
    return listLearners(drawClassroom({ frame: 150, input })).map(({ at }) => {
      return at;
    });
  };
  EVERY_ROOM.forEach(({ name, input }) => {
    const markup = drawClassroom({ frame: 150, input });
    const lines = listFloorLines(markup);
    const floor = getUnion(lines);
    assert.ok(floor);
    listLearners(markup).forEach((learner) => {
      const isOnFloor = isInside(getLearnerBox(learner), floor);
      assert.ok(isOnFloor, `${name}: ${learner.id}`);
    });
    const other = input.resolvedLayout === "shared-circle";
    const resolvedLayout = other ? "open-horseshoe" : "shared-circle";
    assert.notDeepEqual(read(input), read({ ...input, resolvedLayout }), name);
  });
});

/** The line of the approach on a settled frame, piece by piece. */
function _listTraceInk(input: Input): Box[] {
  const markup = drawClassroom({ frame: 81, input });
  const ink = getPaintedInkFromMarkup(markup);
  return getMarkedInk({ ink, name: "data-approach-trace" });
}

/** Points along the line of the approach, its curves included. */
function _listTracePoints(input: Input): Point[] {
  const [, trace] =
    drawClassroom({ frame: 81, input }).match(
      /data-approach-trace="true"[^>]*>(?:<g[^>]*>)*<path d="([^"]*)"/,
    ) ?? [];
  assert.ok(trace, "no approach");
  const stretches = [...trace.matchAll(/([MLQ])([^MLQ]*)/g)].map(
    ([, , numbers]) => {
      const values = numbers
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      return values.flatMap((x, index) => {
        return index % 2 === 0 ? [{ x, y: values[index + 1] }] : [];
      });
    },
  );
  return stretches.slice(1).flatMap((points, index) => {
    const before = stretches[index];
    const from = before[before.length - 1];
    const to = points[points.length - 1];
    // A straight stretch bends toward its own end.
    const [bend] = points;
    return Array.from({ length: 9 }, (_, step) => {
      const t = step / 8;
      const [first, middle, last] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
      return {
        x: first * from.x + middle * bend.x + last * to.x,
        y: first * from.y + middle * bend.y + last * to.y,
      };
    });
  });
}

/** Where the shoulder of one learner is on every quarter frame of the way. */
function _listSteps({ input, id }: Readonly<{ input: Input; id: string }>) {
  return getQuarterFrames({ from: 81, to: 121 }).map((frame) => {
    const learner = listLearners(drawClassroom({ frame, input })).find(
      (candidate) => {
        return candidate.id === id;
      },
    );
    assert.ok(learner);
    return learner.at;
  });
}

test("the approach is the very route the focus learner takes", () => {
  TRACED.forEach((input) => {
    const steps = _listSteps({ input, id: getFocusId(input) });
    const trace = _listTraceInk(input);
    assert.ok(trace.length > 0);
    _listTracePoints(input).forEach((point) => {
      const nearest = Math.min(
        ...steps.slice(1).map((to, index) => {
          return _getDistanceToLine({ point, from: steps[index], to });
        }),
      );
      assert.ok(nearest <= 3, `${nearest.toFixed(1)} from the route`);
    });
    // It leads from where the learner waits, through the entrance, to the
    // place at the table.
    const [first, last] = [steps[0], steps[steps.length - 1]];
    const reach = (point: Point): number => {
      return Math.min(
        ...trace.map((piece) => {
          return getDistance(piece, {
            left: point.x,
            right: point.x,
            top: point.y,
            bottom: point.y,
          });
        }),
      );
    };
    assert.ok(reach(first) <= 40, `starts ${reach(first)} away`);
    assert.ok(reach(last) <= 40, `ends ${reach(last)} away`);
    const opening = getOpening(drawClassroom({ frame: 81, input }));
    assert.ok(opening);
    const crossing = trace.filter(({ top, bottom }) => {
      return top <= 240 && bottom >= 240;
    });
    assert.ok(crossing.length > 0, "never crosses the edge of the floor");
    crossing.forEach(({ left, right }) => {
      assert.ok(left > opening.left && right < opening.right);
    });
  });
});

function _getDistanceToLine({
  point,
  from,
  to,
}: Readonly<{ point: Point; from: Point; to: Point }>): number {
  const along = { x: to.x - from.x, y: to.y - from.y };
  const length = along.x ** 2 + along.y ** 2;
  const share =
    length === 0
      ? 0
      : ((point.x - from.x) * along.x + (point.y - from.y) * along.y) / length;
  const nearest = Math.min(1, Math.max(0, share));
  return Math.hypot(
    point.x - from.x - nearest * along.x,
    point.y - from.y - nearest * along.y,
  );
}

test("desks stood on the approach before and nothing stands on it later", () => {
  TRACED.forEach((input) => {
    const trace = _listTraceInk(input);
    const [crowded, settled] = [32, 150].map((frame) => {
      return drawClassroom({ frame, input });
    });
    const isOnTrace = (box: Box): boolean => {
      return trace.some((piece) => {
        return isOverlapping(piece, box);
      });
    };
    assert.ok(listDesks(crowded).some(isOnTrace), "nothing was in the way");
    assert.ok(!listDesks(settled).some(isOnTrace), "a desk is in the way");
    const focusId = getFocusId(input);
    listLearners(settled).forEach((learner) => {
      if (learner.id !== focusId) {
        const box = getLearnerBox(learner);
        assert.ok(!isOnTrace(box), `${learner.id} sits on the approach`);
      }
    });
  });
});

test("without its trace the room moves in exactly the same way", () => {
  getQuarterFrames({ from: 68, to: 121 }).forEach((frame) => {
    const [traced, plain] = [usual, noTrace].map((input) => {
      return drawClassroom({ frame, input });
    });
    assert.ok(!plain.includes("data-approach-trace"));
    assert.deepEqual(listStandings(traced), listStandings(plain), `f${frame}`);
    assert.deepEqual(getOpening(traced), getOpening(plain), `f${frame}`);
  });
});

test("nobody jumps, runs or steps back on the way", () => {
  [usual, CLASSROOM_INPUTS.dense, wheeledFirstHorseshoe].forEach((input) => {
    input.learners.forEach(({ id }) => {
      const quarters = _listSteps({ input, id });
      const frames = quarters.filter((_, index) => {
        return index % 4 === 0;
      });
      const steps = frames.slice(1).map(({ x, y }, index) => {
        return { x: x - frames[index].x, y: y - frames[index].y };
      });
      const lengths = steps.map(({ x, y }) => {
        return Math.hypot(x, y);
      });
      const longest = Math.max(...lengths);
      assert.ok(longest <= 30, `${id} makes a step of ${longest.toFixed(1)}`);
      const moving = lengths.filter((length) => {
        return length > 0.01;
      });
      const [before, last] = moving.slice(-2);
      assert.ok(last <= 1.5 * before, `${id} lands with ${last.toFixed(1)}`);
      assert.ok(last <= 0.75 * longest, `${id} stops dead`);
      quarters.slice(2).forEach(({ x, y }, index) => {
        const [from, middle] = [quarters[index], quarters[index + 1]];
        const ahead =
          (middle.x - from.x) * (x - middle.x) +
          (middle.y - from.y) * (y - middle.y);
        assert.ok(ahead >= -1e-6, `${id} turns back`);
      });
    });
  });
});

test("everybody has two arms, on foot and on wheels", () => {
  [14, 88, 96, 150].forEach((frame) => {
    [usual, wheeledLastOfSix].forEach((input) => {
      const { learners } = input;
      const markup = drawClassroom({ frame, input });
      const numWalking = learners.filter(({ movementIcon }) => {
        return movementIcon === "walking";
      }).length;
      const people = getPeopleFromMarkup(markup);
      assert.equal(people.length, numWalking);
      people.forEach(({ hip, ownArms }) => {
        const counts = getArmCounts({
          ...people[0],
          hip,
          ownArms,
          addedArms: [],
        });
        assert.deepEqual(counts, { clear: 2, apart: 2 }, `f${frame}`);
      });
      const wheeled = markup.match(/data-mobility="wheeled"[\s\S]*?<text/)?.[0];
      assert.ok(wheeled);
      const [, left, shoulder, right] =
        wheeled.match(/d="M(-\d+ -?\d+) L(0 -?\d+) L(\d+ -?\d+)"/) ?? [];
      assert.ok(left && shoulder && right, "no two arms from one shoulder");
    });
  });
});
