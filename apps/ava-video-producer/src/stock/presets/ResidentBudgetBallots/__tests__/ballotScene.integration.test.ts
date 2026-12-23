/** The plan and the clock of the count, without drawing them. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { FOLDED_PAPER } from "../ballotScene/ballotScene.constants";
import { getBallotSceneFromFrame } from "../ballotScene/getBallotSceneFromFrame";
import {
  getBallotScheduleFromMotion,
  getSpanFromWave,
} from "../ballotScene/getBallotScheduleFromMotion";
import { getTallyPlanFromInput } from "../ballotScene/getTallyPlanFromInput";
import { METADATA } from "../ResidentBudgetBallots.metadata";
import {
  getMotionFromThemeName,
  getQuarterFrames,
  INPUT_NAMES,
  INPUTS,
} from "./ballotStage";
import type { Input } from "../ResidentBudgetBallots.schema";

type PlanInput = Pick<Input, "projects" | "ballots" | "tallyArrangement">;

const { projects: PROJECTS } = INPUTS.mixed;

/** Ballots dealt over the first projects and abstention in turn. */
function _makePlanInput({
  numBallots,
  numProjects,
  tallyArrangement,
}: Readonly<{
  numBallots: number;
  numProjects: number;
  tallyArrangement: Input["tallyArrangement"];
}>): PlanInput {
  const projects = PROJECTS.slice(0, numProjects);
  return {
    projects,
    tallyArrangement,
    ballots: Array.from({ length: numBallots }, (_, index) => {
      return {
        id: `r${index}`,
        projectId: projects[index % (numProjects + 1)]?.id ?? null,
      };
    }),
  };
}

const PLAN_INPUTS = [1, 4, 8].flatMap((numBallots) => {
  return [1, 2, 3].flatMap((numProjects) => {
    return (["stacks", "rows"] as const).map((tallyArrangement) => {
      return _makePlanInput({ numBallots, numProjects, tallyArrangement });
    });
  });
});

test("every ballot gets one slot of its own, inside the lane it names", () => {
  PLAN_INPUTS.forEach((input) => {
    const { lanes, papers } = getTallyPlanFromInput(input);
    assert.deepEqual(
      lanes.map(({ project }) => {
        return project?.id ?? null;
      }),
      [
        ...input.projects.map(({ id }) => {
          return id;
        }),
        null,
      ],
    );
    assert.equal(papers.length, input.ballots.length);
    papers.forEach(({ ballot, fieldIndex, laneIndex, slot }, index) => {
      const lane = lanes[laneIndex];
      assert.equal(input.ballots[fieldIndex], ballot);
      assert.equal(lane.project?.id ?? null, ballot.projectId);
      assert.ok(slot.x >= lane.x);
      assert.ok(slot.x + slot.width <= lane.x + lane.width + 1e-9);
      assert.ok(slot.y >= 203 && slot.y + slot.height <= 458);
      assert.ok(slot.height >= 31);
      papers.slice(index + 1).forEach(({ slot: other }) => {
        assert.ok(
          slot.x + slot.width + 1 <= other.x ||
            other.x + other.width + 1 <= slot.x ||
            slot.y + slot.height + 1 <= other.y ||
            other.y + other.height + 1 <= slot.y,
        );
      });
    });
  });
});

INPUT_NAMES.forEach((name) => {
  test(`every lane reads by ID, from the left and from the bottom up: ${name}`, () => {
    const { papers, lanes } = getTallyPlanFromInput(INPUTS[name]);
    lanes.forEach((_, lane) => {
      const ids = papers
        .filter(propEq("laneIndex", lane))
        .sort(({ slot: first }, { slot: second }) => {
          return second.y - first.y || first.x - second.x;
        })
        .map(({ ballot }) => {
          return ballot.id;
        });
      assert.deepEqual(ids, [...ids].sort());
    });
  });
});

test("papers leave lane after lane, and row after row from the bottom", () => {
  const { papers } = getTallyPlanFromInput(INPUTS.mixed);
  assert.deepEqual(
    papers.map(({ ballot }) => {
      return ballot.id;
    }),
    ["r2", "r5", "r7", "r3", "r4", "r0", "r6", "r1"],
  );
  const places = papers.map(({ waitingX }) => {
    return waitingX;
  });
  assert.equal(new Set(places).size, places.length, "no shared place");
});

test("an empty project ID is a choice and only null abstains", () => {
  const { papers } = getTallyPlanFromInput(INPUTS.minimum);
  assert.deepEqual(
    papers.map(({ ballot, laneIndex }) => {
      return [ballot.projectId, laneIndex];
    }),
    [
      ["", 0],
      [null, 2],
    ],
  );
});

test("the classic clock is the one the scene was designed for", () => {
  const motion = getMotionFromThemeName("classic");
  const getSpans = (numPapers: number) => {
    const schedule = getBallotScheduleFromMotion({ motion, numPapers });
    const last = { index: numPapers - 1 };
    return {
      firstCast: getSpanFromWave({ wave: schedule.cast, index: 0 }),
      lastCast: getSpanFromWave({ wave: schedule.cast, ...last }),
      open: schedule.open,
      lastExtract: getSpanFromWave({ wave: schedule.extract, ...last }),
      clear: schedule.clear,
      firstSettle: getSpanFromWave({ wave: schedule.settle, index: 0 }),
      settledAt: schedule.settledAt,
    };
  };
  assert.deepEqual(getSpans(4), {
    firstCast: { from: 36, to: 50 },
    lastCast: { from: 45, to: 59 },
    open: { from: 77, to: 83 },
    lastExtract: { from: 93, to: 101 },
    clear: { from: 101, to: 105 },
    firstSettle: { from: 108, to: 122 },
    settledAt: 131,
  });
  assert.deepEqual(getSpans(8), {
    firstCast: { from: 36, to: 50 },
    lastCast: { from: 57, to: 71 },
    open: { from: 77, to: 83 },
    lastExtract: { from: 105, to: 113 },
    clear: { from: 113, to: 117 },
    firstSettle: { from: 117, to: 131 },
    settledAt: 145,
  });
});

test("the described beats are the steps of the classic clock", () => {
  const { cast, open, settle, settledAt } = getBallotScheduleFromMotion({
    motion: getMotionFromThemeName("classic"),
    numPapers: 4,
  });
  assert.deepEqual([cast.from, open.from, settle.from], [36, 77, 108]);
  assert.ok(settledAt < 145);
  assert.deepEqual(
    METADATA.motionBeats.map(({ startFrame, endFrame }) => {
      return [startFrame, endFrame];
    }),
    [
      [0, 35],
      [36, 76],
      [77, 107],
      [108, 145],
      [146, 179],
    ],
  );
});

test("counts step up on the frame a paper settles, and on no other", () => {
  const motion = getMotionFromThemeName("classic");
  INPUT_NAMES.forEach((name) => {
    const input = INPUTS[name];
    const { settle } = getBallotScheduleFromMotion({
      motion,
      numPapers: input.ballots.length,
    });
    const getTotal = (frame: number) => {
      return getBallotSceneFromFrame({ frame, input, motion }).lanes.reduce(
        (sum, { count }) => {
          return sum + count;
        },
        0,
      );
    };
    input.ballots.forEach((_, index) => {
      const { to } = getSpanFromWave({ wave: settle, index });
      assert.equal(getTotal(to - 0.01), index, `${name} before ${to}`);
      assert.equal(getTotal(to), index + 1, `${name} at ${to}`);
    });
  });
});

test("nothing is counted and no paper exists before the last one is cast", () => {
  const motion = getMotionFromThemeName("classic");
  const input = INPUTS.dense;
  getQuarterFrames({ from: 0, to: 70.75 }).forEach((frame) => {
    assert.deepEqual(
      getBallotSceneFromFrame({ frame, input, motion }).papers,
      [],
    );
  });
  const { papers, residents } = getBallotSceneFromFrame({
    frame: 71,
    input,
    motion,
  });
  assert.equal(papers.length, 8);
  assert.ok(
    residents.every(({ paper, isHolding, screenOpacity }) => {
      return !paper && !isHolding && screenOpacity === 0;
    }),
  );
});

/** The furthest a paper goes in a quarter frame at the classic tempo. */
const LONGEST_STEP = 45;

test("a paper stays folded until it is inside its lane", () => {
  const motion = getMotionFromThemeName("classic");
  INPUT_NAMES.forEach((name) => {
    getQuarterFrames({ from: 105, to: 150 }).forEach((frame) => {
      const { papers, lanes } = getBallotSceneFromFrame({
        frame,
        input: INPUTS[name],
        motion,
      });
      papers.forEach(({ rect, laneIndex, ballot }) => {
        const { x, width } = lanes[laneIndex];
        assert.ok(
          rect.width === FOLDED_PAPER.width ||
            (rect.x >= x - 1e-9 && rect.x + rect.width <= x + width + 1e-9),
          `${name} f${frame}: ${ballot.id} opens on its way`,
        );
      });
    });
  });
});

test("no paper ever jumps from one place to another", () => {
  const motion = getMotionFromThemeName("classic");
  INPUT_NAMES.forEach((name) => {
    const input = INPUTS[name];
    const scenes = getQuarterFrames({ from: 30, to: 150 }).map((frame) => {
      return getBallotSceneFromFrame({ frame, input, motion });
    });
    scenes.slice(1).forEach(({ residents, papers }, position) => {
      const before = scenes[position];
      const moves = [
        ...residents.map(({ paper }, index) => {
          return [before.residents[index].paper, paper];
        }),
        ...papers.map(({ rect }, index) => {
          return [before.papers[index]?.rect, rect];
        }),
      ];
      moves.forEach(([from, to]) => {
        assert.ok(
          !from ||
            !to ||
            Math.hypot(to.x - from.x, to.y - from.y) <= LONGEST_STEP,
          `${name} f${30.25 + position / 4}`,
        );
      });
    });
  });
});
