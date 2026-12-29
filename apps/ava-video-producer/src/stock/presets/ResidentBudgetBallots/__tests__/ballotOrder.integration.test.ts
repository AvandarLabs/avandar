/** Papers go one after another, and side by side, whatever the theme sets. */
import assert from "node:assert/strict";
import test from "node:test";
import { isDefined } from "@avandar/utils";
import { FOLDED_PAPER, MOUTH_TOP } from "../ballotScene/ballotScene.constants";
import {
  getBallotScheduleFromMotion,
  type BallotWave,
} from "../ballotScene/ballotScheduleHelpers";
import {
  getBallotSceneFromFrame,
  type BallotScene,
} from "../ballotScene/getBallotSceneFromFrame";
import {
  getMotionFromThemeName,
  INPUTS,
  THEME_SOURCES,
  type InputName,
} from "./ballotStage";
import type { Input } from "../ResidentBudgetBallots.schema";

type SceneInput = Pick<Input, "projects" | "ballots" | "tallyArrangement">;
type Rect = { x: number; y: number; width: number; height: number };

/** The closest two papers may follow each other and still be told apart. */
const CLOSEST_STEP = 2;
/** The most two outlines take of the canvas between their papers. */
const OUTLINES = 3;

/** Every way to share out a number of ballots over some lanes. */
function _getSplits({
  numBallots,
  numLanes,
}: Readonly<{ numBallots: number; numLanes: number }>): number[][] {
  return numLanes === 1
    ? [[numBallots]]
    : Array.from({ length: numBallots + 1 }, (_, first) => {
        return _getSplits({
          numBallots: numBallots - first,
          numLanes: numLanes - 1,
        }).map((rest) => {
          return [first, ...rest];
        });
      }).flat();
}

/** An input for every split of the ballots, over two and three projects. */
function _makeSplitInputs(numBallots: number): SceneInput[] {
  return [2, 3].flatMap((numProjects) => {
    const projects = INPUTS.mixed.projects.slice(0, numProjects);
    return _getSplits({ numBallots, numLanes: numProjects + 1 }).flatMap(
      (split) => {
        const ballots = split.flatMap((count, lane) => {
          return Array.from({ length: count }, (_, place) => {
            const projectId = projects[lane]?.id ?? null;
            return { id: `${lane}-${place}`, projectId };
          });
        });
        return (["stacks", "rows"] as const).map((tallyArrangement) => {
          return { projects, ballots, tallyArrangement };
        });
      },
    );
  });
}

/** Bare canvas between two papers, along the axis they are further apart on. */
function _getGap({
  first,
  second,
}: Readonly<{ first: Rect; second: Rect }>): number {
  return Math.max(
    second.x - (first.x + first.width),
    first.x - (second.x + second.width),
    second.y - (first.y + first.height),
    first.y - (second.y + second.height),
  );
}

function _assertPapersApart({
  input,
  themeName,
}: Readonly<{ input: SceneInput; themeName: string }>): void {
  const motion = getMotionFromThemeName(themeName);
  const { extract, settledAt } = getBallotScheduleFromMotion({
    motion,
    numPapers: input.ballots.length,
  });
  const numFrames = Math.ceil((settledAt - extract.from) * 2) + 1;
  Array.from({ length: numFrames }, (_, index) => {
    return extract.from + index / 2;
  }).forEach((frame) => {
    const { papers, slotGap } = getBallotSceneFromFrame({
      frame,
      input,
      motion,
    });
    papers.forEach(({ rect, ballot }, index) => {
      papers.slice(index + 1).forEach((other) => {
        const gap = _getGap({ first: rect, second: other.rect });
        assert.ok(
          gap >= Math.min(OUTLINES, slotGap) - 1e-6,
          [
            `f${frame}: ${other.ballot.id} is ${gap} from ${ballot.id}`,
            input.tallyArrangement,
            input.ballots.map(({ id }) => {
              return id;
            }),
          ].join(" "),
        );
      });
    });
  });
}

[2, 3, 4, 5, 6, 7, 8].forEach((numBallots) => {
  test(`no split of ${numBallots} ballots puts a paper on another`, () => {
    _makeSplitInputs(numBallots).forEach((input) => {
      _assertPapersApart({ input, themeName: "classic" });
    });
  });
});

[
  "together-stagger",
  "slow-together-reversing",
  "wide-stagger",
  "slow-tempo",
  "fast-tempo",
  "reversing-travel",
  "overshooting-travel",
  "slowest-everything",
].forEach((themeName) => {
  test(`no split of eight ballots puts a paper on another: ${themeName}`, () => {
    _makeSplitInputs(8).forEach((input) => {
      _assertPapersApart({ input, themeName });
    });
  });
});

/** The part of a cast paper that is not in the box or behind the screen. */
function _getPapersInSight(scene: Readonly<BallotScene>): Rect[] {
  return scene.residents
    .map(({ paper, isAbstaining }) => {
      const mouth = isAbstaining ? MOUTH_TOP.sideScreen : MOUTH_TOP.box;
      return paper
        ? {
            ...paper,
            width: FOLDED_PAPER.width,
            height: Math.min(FOLDED_PAPER.height, mouth - paper.y),
          }
        : undefined;
    })
    .filter(isDefined)
    .filter(({ height }) => {
      return height > 0;
    });
}

[
  "classic",
  "together-stagger",
  "slow-together-reversing",
  "reversing-travel",
  "slowest-everything",
].forEach((themeName) => {
  test(`casting and abstaining papers never meet on their way: ${themeName}`, () => {
    const motion = getMotionFromThemeName(themeName);
    const { projects } = INPUTS.mixed;
    // Bit by bit, every way eight residents can cast or abstain.
    Array.from({ length: 2 ** 8 }, (_, mix) => {
      return Array.from({ length: 8 }, (_unused, index) => {
        const isCast = Math.floor(mix / 2 ** index) % 2 === 1;
        return { id: `r${index}`, projectId: isCast ? projects[0].id : null };
      });
    }).forEach((ballots) => {
      Array.from({ length: 71 }, (_, index) => {
        return 36 + index / 2;
      }).forEach((frame) => {
        const papers = _getPapersInSight(
          getBallotSceneFromFrame({
            frame,
            input: { projects, ballots, tallyArrangement: "stacks" },
            motion,
          }),
        );
        papers.forEach((first, index) => {
          papers.slice(index + 1).forEach((second) => {
            if (!(_getGap({ first, second }) >= 1)) {
              assert.fail(
                `f${frame}: ${JSON.stringify({ first, second, ballots })}`,
              );
            }
          });
        });
      });
    });
  });
});

const THEME_NAMES = Object.keys(THEME_SOURCES);

THEME_NAMES.forEach((themeName) => {
  test(`papers are cast, brought out and counted one by one: ${themeName}`, () => {
    const motion = getMotionFromThemeName(themeName);
    [2, 4, 8].forEach((numPapers) => {
      const { cast, extract, settle } = getBallotScheduleFromMotion({
        motion,
        numPapers,
      });
      Object.entries({ cast, extract, settle }).forEach(
        ([name, { step }]: [string, BallotWave]) => {
          assert.ok(
            step >= CLOSEST_STEP - 1e-9,
            `${name}: ${numPapers} papers are ${step} frames apart`,
          );
        },
      );
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`totals grow by one, lane after lane: ${themeName}`, () => {
    const motion = getMotionFromThemeName(themeName);
    (["default", "dense", "mixed", "changed"] satisfies InputName[]).forEach(
      (name) => {
        const input = INPUTS[name];
        const totals = Array.from({ length: 60 }, (_, index) => {
          return getBallotSceneFromFrame({
            frame: 100 + index,
            input,
            motion,
          }).lanes.map(({ count }) => {
            return count;
          });
        });
        const final = totals[totals.length - 1];
        const steps = totals.filter((counts, index) => {
          return index === 0 || String(counts) !== String(totals[index - 1]);
        });
        const inOrder = final.flatMap((count, lane) => {
          return Array.from({ length: count }, (_, place) => {
            return final.map((full, other) => {
              return other < lane ? full : other === lane ? place + 1 : 0;
            });
          });
        });
        assert.deepEqual(
          steps,
          [
            final.map(() => {
              return 0;
            }),
            ...inOrder,
          ],
          `${name} skips a count`,
        );
      },
    );
  });
});

test("the theme's medium stagger sets how far apart papers follow", () => {
  const getSteps = (themeName: string) => {
    const { cast, extract, settle } = getBallotScheduleFromMotion({
      motion: getMotionFromThemeName(themeName),
      numPapers: 4,
    });
    return [cast.step, extract.step, settle.step];
  };
  assert.deepEqual(getSteps("classic"), [3, 3, 3]);
  assert.deepEqual(getSteps("medium-stagger-at-5"), [5, 5, 5]);
});
