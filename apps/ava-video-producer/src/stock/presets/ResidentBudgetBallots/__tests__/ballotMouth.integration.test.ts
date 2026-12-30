/** Cast papers go in at the slot or behind the side screen, never beside it. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { FOLDED_PAPER, MOUTH_TOP } from "../ballotScene/ballotScene.constants";
import { getBallotSceneFromFrame } from "../ballotScene/getBallotSceneFromFrame";
import {
  getBallotFrame,
  getMotionFromThemeName,
  getQuarterFrames,
  INPUT_NAMES,
  INPUTS,
  THEME_SOURCES,
  type BallotFrame,
  type InputName,
} from "./ballotStage";

/** The line a paper goes in at. A hand-drawn one is not quite level. */
type Mouth = { left: number; right: number; top: number; bottom: number };

/** Every quarter frame papers are cast on, up to the last one out of sight. */
const CAST_FRAMES = getQuarterFrames({ from: 36, to: 76 });

/** Where papers go in: along the slot, or over a screen's upper edge. */
function _getMouth({
  frame: { shapes },
  isAbstaining,
}: Readonly<{ frame: BallotFrame; isAbstaining: boolean }>): Mouth {
  const marker = isAbstaining ? "data-side-screen" : "data-ballot-slot";
  const { shape } =
    shapes.find(({ markers }) => {
      return marker in markers;
    }) ?? assert.fail(`there is no ${marker}`);
  const { left, right, top, bottom } = shape;
  return { left, right, top, bottom: isAbstaining ? top : bottom };
}

/** Asserts that one paper goes in at its mouth and is never seen below it. */
function _assertDropsBehindMouth({
  drawn,
  index,
  isAbstaining,
}: Readonly<{
  drawn: readonly BallotFrame[];
  index: number;
  isAbstaining: boolean;
}>): void {
  const seen = drawn.flatMap((picture, position) => {
    const paper = picture.residentPapers.find(({ key }) => {
      return key === String(index);
    });
    return paper?.ink
      ? [
          {
            ...paper,
            frame: CAST_FRAMES[position],
            ink: paper.ink,
            mouth: _getMouth({ frame: picture, isAbstaining }),
          },
        ]
      : [];
  });
  assert.ok(seen.length > 0, `paper ${index} was never seen`);
  seen.forEach(({ frame, sheet, ink, mouth }) => {
    const label = `f${frame}: paper ${index}`;
    assert.ok(ink.bottom <= mouth.bottom, `${label} shows below the mouth`);
    assert.ok(
      sheet.bottom <= mouth.bottom || ink.bottom >= mouth.top,
      `${label} ends above the mouth`,
    );
    assert.ok(
      ink.bottom < mouth.top ||
        (ink.left >= mouth.left && ink.right <= mouth.right),
      [
        `${label} goes in at x ${ink.left}-${ink.right}`,
        `beside the mouth at x ${mouth.left}-${mouth.right}`,
      ].join(", "),
    );
  });
  const { ink } = seen[seen.length - 1];
  assert.ok(ink.bottom - ink.top < 20, `paper ${index} pops out of sight`);
}

function _assertCastDropsOutOfSight({
  name,
  themeName,
}: Readonly<{ name: InputName; themeName: string }>): void {
  const input = INPUTS[name];
  const drawn = CAST_FRAMES.map((frame) => {
    return getBallotFrame({ frame, input, themeName });
  });
  input.ballots.forEach(({ projectId }, index) => {
    const isAbstaining = projectId === null;
    _assertDropsBehindMouth({ drawn, index, isAbstaining });
  });
  assert.ok(drawn.at(-1)!.residentPapers.every(propEq("ink", undefined)));
}

INPUT_NAMES.forEach((name) => {
  test(`each cast paper drops out of sight behind the mouth: ${name}`, () => {
    _assertCastDropsOutOfSight({ name, themeName: "classic" });
  });
});

/** The themes that change how papers move or how thick their lines are. */
[
  "reversing-travel",
  "overshooting-travel",
  "slow-tempo",
  "fast-tempo",
  "together-stagger",
  "wide-stagger",
  "slowest-everything",
  "slow-together-reversing",
  "heavy-lines",
  "rough-lines",
  "wildest-lines",
].forEach((themeName) => {
  test(`each cast paper drops out of sight behind the mouth: ${themeName}`, () => {
    (["dense", "mixed", "changed"] satisfies InputName[]).forEach((name) => {
      _assertCastDropsOutOfSight({ name, themeName });
    });
  });
});

Object.keys(THEME_SOURCES).forEach((themeName) => {
  test(`a cast paper is over its mouth before it gets there: ${themeName}`, () => {
    const motion = getMotionFromThemeName(themeName);
    INPUT_NAMES.forEach((name) => {
      const input = INPUTS[name];
      const poses = CAST_FRAMES.map((frame) => {
        return getBallotSceneFromFrame({ frame, input, motion }).residents;
      });
      input.ballots.forEach(({ projectId }, index) => {
        const mouth = projectId === null ? MOUTH_TOP.sideScreen : MOUTH_TOP.box;
        const lefts = poses.flatMap((residents) => {
          const { paper } = residents[index];
          const isAtMouth = paper && paper.y + FOLDED_PAPER.height >= mouth;
          return isAtMouth ? [paper.x] : [];
        });
        assert.ok(lefts.length > 0, `${name}: paper ${index} never goes in`);
        assert.equal(
          Math.max(...lefts) - Math.min(...lefts),
          0,
          `${name}: paper ${index} still moves sideways at the mouth`,
        );
      });
    });
  });
});
