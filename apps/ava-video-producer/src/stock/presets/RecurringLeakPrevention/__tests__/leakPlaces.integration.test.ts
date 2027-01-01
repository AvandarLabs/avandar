import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { METADATA } from "../RecurringLeakPrevention.metadata";
import { LEAK_INPUTS, LEAK_NAMES, leakStage } from "./leakStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../RecurringLeakPrevention.schema";

const {
  drawShot,
  getMarkedBox,
  getMarkedInk,
  getMarkedPoint,
  getTheme,
  paintThemes,
  timingThemes,
} = leakStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** Marks of everything that is not a word. */
const MARKS = [
  "data-pipe",
  "data-outlet-flow",
  "data-side-leak",
  "data-catch-tray",
  "data-replacement-seal",
  "data-tightening-tool",
  "data-joint-repair",
];

/** The reaching arm as small boxes from the shoulder to the hand. */
function _getArmBoxes(shot: Readonly<Shot<Input>>): Box[] {
  const [{ place }] = getPeopleFromMarkup(drawShot(shot));
  const hand = getMarkedPoint({
    ...shot,
    name: "data-repair-hand",
    x: "cx",
    y: "cy",
  })!;
  return Array.from({ length: 81 }, (_, index) => {
    const share = index / 80;
    const x = place.x + share * (hand.x - place.x);
    const y = place.y + share * (hand.y - place.y);
    return { left: x - 4, right: x + 4, top: y - 4, bottom: y + 4 };
  });
}

/** Fails where words meet words, the pipe, the worker or a tool. */
function _assertFreeWords(
  shot: Readonly<Shot<Input> & Readonly<{ where: string }>>,
) {
  const { where } = shot;
  const markup = drawShot(shot);
  assert.deepEqual(listWordClashes({ markup }), [], where);
  const ink = [
    ...MARKS.flatMap((name) => {
      return getMarkedInk({ ...shot, name });
    }),
    ...getMarkedInk({ ...shot, name: "data-worker-part", value: "body" }),
    ..._getArmBoxes(shot),
  ];
  assert.ok(ink.length > 90, where);
  getWordsFromMarkup(markup).forEach((word) => {
    const label = `${where} ${word.label}`;
    assert.ok(isInside(word, STAGE), label);
    assert.deepEqual(
      ink.filter((part) => {
        return isOverlapping(word, part);
      }),
      [],
      label,
    );
  });
}

LEAK_NAMES.forEach((name) => {
  test(`no words run into words, pipe, water, worker or tools: ${name}`, () => {
    const input = LEAK_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [28, 55, 82, 101, 130, 150].forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        _assertFreeWords({ frame, input, themeName, where });
      });
    });
  });
});

test("nothing touches a word on its way", () => {
  const { dense } = LEAK_INPUTS;
  [
    dense,
    {
      ...dense,
      repair: { ...dense.repair, gesture: "tighten" },
      retest: "still-leaking",
    } as const,
  ].forEach((input) => {
    ["classic", "thickest-lines"].forEach((themeName) => {
      getQuarterFrames({ from: 28, to: 122 }).forEach((frame) => {
        const where = `${input.repair.gesture} ${themeName} f${frame}`;
        _assertFreeWords({ frame, input, themeName, where });
      });
    });
  });
});

test("the arm keeps off tray and pipe but for what it holds", () => {
  LEAK_NAMES.forEach((name) => {
    const input = LEAK_INPUTS[name];
    getQuarterFrames({ from: 14, to: 167 }).forEach((frame) => {
      const shot = { frame, input };
      const where = `${name} f${frame}`;
      const arm = _getArmBoxes(shot);
      const tray = getMarkedBox({ ...shot, name: "data-catch-tray" });
      const hand = arm.at(-1)!;
      const reach = arm.filter(({ left, top }) => {
        return Math.hypot(left - hand.left, top - hand.top) > 30;
      });
      assert.ok(
        !tray ||
          reach.every((part) => {
            return !isOverlapping(part, tray);
          }),
        where,
      );
      const pipe = getMarkedInk({ ...shot, name: "data-pipe" });
      assert.ok(
        reach.every((part) => {
          return pipe.every((wall) => {
            return !isOverlapping(part, wall);
          });
        }),
        where,
      );
    });
  });
});

test("the tray passes neither the worker nor the outlet", () => {
  timingThemes.concat("thickest-lines").forEach((themeName) => {
    getQuarterFrames({ from: 28, to: 62 }).forEach((frame) => {
      const shot = { frame, themeName };
      const tray = getMarkedBox({ ...shot, name: "data-catch-tray" })!;
      const where = `${themeName} f${frame}`;
      getMarkedInk({
        ...shot,
        name: "data-worker-part",
        value: "body",
      }).forEach((part) => {
        assert.ok(!isOverlapping(tray, part), where);
      });
      const flow = getMarkedInk({ ...shot, name: "data-outlet-flow" });
      assert.ok(
        flow.every((part) => {
          return !isOverlapping(tray, part);
        }),
        where,
      );
    });
  });
});

test("the water stays between the walls of the pipe", () => {
  ["classic", "thickest-lines", "avandar", "inter-studio"].forEach(
    (themeName) => {
      [40, 65, 112, 130].forEach((frame) => {
        const walls = getMarkedInk({
          frame,
          themeName,
          name: "data-pipe",
          value: "walls",
        });
        const flow = getMarkedInk({
          frame,
          themeName,
          name: "data-outlet-flow",
        });
        assert.ok(walls.length > 0 && flow.length > 0);
        flow.forEach((water) => {
          walls.forEach((wall) => {
            assert.ok(!isOverlapping(water, wall), `${themeName} f${frame}`);
          });
        });
      });
    },
  );
});

test("the worker has two arms on every frame", () => {
  LEAK_NAMES.forEach((name) => {
    const input = LEAK_INPUTS[name];
    getQuarterFrames({ from: 14, to: 150 }).forEach((frame) => {
      const people = getPeopleFromMarkup(drawShot({ frame, input }));
      assert.equal(people.length, 1);
      assert.deepEqual(
        getArmCounts(people[0]),
        { clear: 2, apart: 2 },
        `${name} f${frame}`,
      );
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [28, 54, 61, 90, 107, 130, 150].forEach((frame) => {
      assert.deepEqual(
        listFaintWords({ markup: drawShot({ frame, themeName }), ground }),
        [],
        `${themeName} f${frame}`,
      );
    });
  });
});

test("pipe, water and tray can be made out in any theme", () => {
  INK_THEMES.filter((themeName) => {
    return themeName !== "clear-colors";
  }).forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    ["data-pipe", "data-outlet-flow", "data-catch-tray"].forEach((name) => {
      const strengths = getMarkedInk({ frame: 55, themeName, name }).map(
        ({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground });
        },
      );
      assert.ok(Math.max(...strengths) >= 1.45, `${themeName} ${name}`);
    });
  });
});

test("without a test nothing changes from f150 until the loop fade", () => {
  timingThemes.forEach((themeName) => {
    const shot = { input: LEAK_INPUTS.untested, themeName };
    const settled = drawShot({ ...shot, frame: 150 });
    [152, 160, 167].forEach((frame) => {
      assert.equal(drawShot({ ...shot, frame }), settled, themeName);
    });
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 12, 28, 40, 48, 61, 66, 76, 86, 95, 107, 115, 130, 150];
  const order = [...frames, ...[...frames].reverse(), 179, 62.5, 108.75, 28];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = LEAK_INPUTS.changed;
    const element = leakStage.makeElement({ frame, input });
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
    [12, 28, 62, 108, 146],
  );
});
