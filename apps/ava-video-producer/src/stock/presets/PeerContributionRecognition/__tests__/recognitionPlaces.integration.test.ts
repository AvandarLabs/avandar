import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getArmCounts } from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { METADATA } from "../PeerContributionRecognition.metadata";
import {
  getMakerAndColleague,
  RECOGNITION_INPUTS,
  RECOGNITION_NAMES,
  recognitionStage,
} from "./recognitionStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../PeerContributionRecognition.schema";

const {
  drawShot,
  getMarkedBox,
  getMarkedInk,
  getMarkedPoint,
  getTheme,
  paintThemes,
  timingThemes,
} = recognitionStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** Marks of ink that no word may touch, whoever paints it. */
const SOLID_MARKS = ["data-person-part", "data-artifact", "data-speech-tail"];
/** Marks of boxes that a word stands in or stays clear of. */
const BOX_MARKS = [
  "data-work",
  "data-authorship-tab",
  "data-acknowledgment-box",
];

type Point = { x: number; y: number };

/** The points along a line. */
function _getPointsAlong([from, to]: readonly [Point, Point]): Point[] {
  return Array.from({ length: 101 }, (_, index) => {
    const share = index / 100;
    return {
      x: from.x + share * (to.x - from.x),
      y: from.y + share * (to.y - from.y),
    };
  });
}

/** The colleague's reaching arm, from the shoulder to the painted hand. */
function _getArmPoints(shot: Readonly<Shot<Input>>): Point[] {
  const { x, y } = getMakerAndColleague(shot)[1].place;
  const hand = getMarkedPoint({
    ...shot,
    name: "data-pointing-hand",
    x: "cx",
    y: "cy",
  })!;
  return _getPointsAlong([{ x, y }, hand]);
}

/** The thread of credit, which always comes down to the left. */
function _getThreadPoints(shot: Readonly<Shot<Input>>): Point[] {
  const box = getMarkedBox({ ...shot, name: "data-credit-thread" });
  return box
    ? _getPointsAlong([
        { x: box.right, y: box.top },
        { x: box.left, y: box.bottom },
      ])
    : [];
}

/**
 * Arm and thread as small boxes along them, since a box around all of a
 * slanted line is mostly empty.
 */
function _getSlantedInk(shot: Readonly<Shot<Input>>): Box[] {
  return [..._getArmPoints(shot), ..._getThreadPoints(shot)].map(({ x, y }) => {
    return { left: x - 3, right: x + 3, top: y - 3, bottom: y + 3 };
  });
}

/** Fails where words meet words, a line, or the edge of any box. */
function _assertFreeWords(
  shot: Readonly<Shot<Input> & Readonly<{ input: Input; where: string }>>,
) {
  const { where, input } = shot;
  const markup = drawShot(shot);
  assert.deepEqual(listWordClashes({ markup }), [], where);
  const solid = [
    ...SOLID_MARKS.flatMap((name) => {
      return getMarkedInk({ ...shot, name });
    }).filter(({ data }) => {
      return data["data-person-part"] !== "arm";
    }),
    ..._getSlantedInk(shot),
  ];
  const boxes = BOX_MARKS.flatMap((name) => {
    return name === "data-acknowledgment-box"
      ? [getMarkedBox({ ...shot, name })]
      : input.contributions.map(({ id }) => {
          return getMarkedBox({ ...shot, name, value: id });
        });
  }).filter((box): box is Box => {
    return box !== undefined;
  });
  assert.ok(solid.length > 8 && boxes.length > 0, where);
  getWordsFromMarkup(markup).forEach((word) => {
    const label = `${where} ${word.label}`;
    assert.ok(isInside(word, STAGE), label);
    assert.deepEqual(
      solid.filter((ink) => {
        return isOverlapping(word, ink);
      }),
      [],
      label,
    );
    boxes.forEach((box) => {
      assert.ok(!isOverlapping(word, box) || isInside(word, box), label);
    });
  });
}

RECOGNITION_NAMES.forEach((name) => {
  test(`no words run into words, people, lines or boxes: ${name}`, () => {
    const input = RECOGNITION_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [27, 60, 104, 150].forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        _assertFreeWords({ frame, input, themeName, where });
      });
    });
  });
});

test("the arm touches no word on its way", () => {
  (["dense", "denseFirst", "denseFirstNoTab"] as const).forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    ["classic", "thickest-lines"].forEach((themeName) => {
      getQuarterFrames({ from: 28, to: 82 }).forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        _assertFreeWords({ frame, input, themeName, where });
      });
    });
  });
});

/** Whether a point with a radius around it reaches into a box. */
function _isTouching({
  point: { x, y },
  radius,
  box,
}: Readonly<{ point: Point; radius: number; box: Box }>): boolean {
  return (
    x + radius > box.left &&
    x - radius < box.right &&
    y + radius > box.top &&
    y - radius < box.bottom
  );
}

test("the arm goes past the work that was not chosen, and touches none after f82", () => {
  RECOGNITION_NAMES.forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    ["classic", "thickest-lines", "avandar"].forEach((themeName) => {
      getQuarterFrames({ from: 28, to: 90 }).forEach((frame) => {
        const shot = { frame, input, themeName };
        const [line] = getMarkedInk({
          ...shot,
          name: "data-person-part",
          value: "arm",
        });
        assert.ok(line, `${name} f${frame}`);
        const points = _getArmPoints(shot);
        const others = input.contributions.filter(({ id }) => {
          return frame >= 82 || id !== input.focusedContributionId;
        });
        others.forEach(({ id }) => {
          const box = getMarkedBox({ ...shot, name: "data-work", value: id })!;
          points.forEach((point) => {
            assert.ok(
              !_isTouching({ point, radius: 3, box }),
              `${name} ${themeName} f${frame} ${id}`,
            );
          });
          assert.ok(
            !_isTouching({ point: points[100], radius: 5, box }),
            `${name} ${themeName} f${frame} hand ${id}`,
          );
        });
      });
    });
  });
});

test("the chosen work is touched from outside and never crossed", () => {
  RECOGNITION_NAMES.forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    getQuarterFrames({ from: 28, to: 82 }).forEach((frame) => {
      const shot = { frame, input };
      const box = getMarkedBox({
        ...shot,
        name: "data-work",
        value: input.focusedContributionId,
      })!;
      const inner = {
        left: box.left + 3,
        right: box.right - 3,
        top: box.top + 3,
        bottom: box.bottom - 3,
      };
      _getArmPoints(shot).forEach((point) => {
        assert.ok(
          !_isTouching({ point, radius: 0, box: inner }),
          `${name} f${frame}`,
        );
      });
    });
  });
});

test("everybody has two arms on every frame", () => {
  RECOGNITION_NAMES.forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    getQuarterFrames({ from: 12, to: 120 }).forEach((frame) => {
      const people = getMakerAndColleague({ frame, input });
      assert.equal(people.length, 2);
      people.forEach((person) => {
        assert.deepEqual(
          getArmCounts(person),
          { clear: 2, apart: 2 },
          `${name} f${frame}`,
        );
      });
    });
  });
});

test("the works never move", () => {
  RECOGNITION_NAMES.forEach((name) => {
    const input = RECOGNITION_INPUTS[name];
    input.contributions.forEach(({ id }) => {
      const [first, ...later] = [27, 50, 68, 82, 104, 165].map((frame) => {
        return getMarkedBox({ frame, input, name: "data-work", value: id });
      });
      assert.ok(first, name);
      later.forEach((box) => {
        assert.deepEqual(box, first, `${name} ${id}`);
      });
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed"] as const).forEach((name) => {
      const input = RECOGNITION_INPUTS[name];
      [28, 60, 104, 109, 150, 165].forEach((frame) => {
        assert.deepEqual(
          listFaintWords({
            markup: drawShot({ frame, input, themeName }),
            ground,
          }),
          [],
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

test("nothing changes from f150 until the loop fade", () => {
  timingThemes.forEach((themeName) => {
    const settled = drawShot({ frame: 150, themeName });
    [152, 160, 167].forEach((frame) => {
      assert.equal(drawShot({ frame, themeName }), settled, themeName);
    });
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 12, 27, 40, 51, 68, 75, 82, 89, 96, 104, 109, 150, 179];
  const order = [...frames, ...[...frames].reverse(), 50.5, 103.75, 28];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = RECOGNITION_INPUTS.dense;
    const element = recognitionStage.makeElement({ frame, input });
    assert.equal(
      await tree.draw(element),
      await tree.drawFresh(element),
      `f${frame}`,
    );
  }, Promise.resolve());
});

test("the described beats follow each other and name the real cues", () => {
  const beats = METADATA.motionBeats;
  beats.slice(1).forEach(({ startFrame }, index) => {
    assert.equal(startFrame, beats[index].endFrame + 1);
  });
  assert.deepEqual(
    beats.map(({ startFrame }) => {
      return startFrame;
    }),
    [12, 28, 69, 104],
  );
});
