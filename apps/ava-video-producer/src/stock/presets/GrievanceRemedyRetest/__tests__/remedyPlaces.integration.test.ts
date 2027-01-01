import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getPeopleFromMarkup } from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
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
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { METADATA } from "../GrievanceRemedyRetest.metadata";
import { REMEDY_INPUTS, REMEDY_NAMES, remedyStage } from "./remedyStage";

const { drawShot, getMarkedBox, getMarkedInk, getTheme, paintThemes } =
  remedyStage;
/** The head of a person, seen from their shoulder. */
const HEAD = { y: -14, radius: 7 };
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** Everything that words stand beside. */
const PARTS = [
  "data-person",
  "data-operation",
  "data-repair-hand",
  "data-complaint-hand",
  "data-answer-hand",
  "data-complaint-marker",
  "data-response-marker",
  "data-remedy-object",
  "data-tool-bag",
];

REMEDY_NAMES.forEach((name) => {
  test(`no words run into words, people, marks or the object: ${name}`, () => {
    const input = REMEDY_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [20, 30, 62, 104, 150].forEach((frame) => {
        const shot = { frame, input, themeName };
        const where = `${name} ${themeName} f${frame}`;
        const markup = drawShot(shot);
        assert.deepEqual(listWordClashes({ markup }), [], where);
        const parts = PARTS.flatMap((part) => {
          return getMarkedInk({ ...shot, name: part });
        });
        assert.ok(parts.length > 6, where);
        getWordsFromMarkup(markup).forEach((word) => {
          const struck = parts.filter((ink) => {
            return isOverlapping(word, ink);
          });
          assert.deepEqual(struck, [], `${where} ${word.label}`);
        });
      });
    });
  });
});

test("nobody stands in the object, and the two never touch each other", () => {
  REMEDY_NAMES.forEach((name) => {
    const input = REMEDY_INPUTS[name];
    ["classic", "wildest-lines", "thickest-lines"].forEach((themeName) => {
      getQuarterFrames({ from: 12, to: 130 }).forEach((frame) => {
        const shot = { frame, input, themeName };
        const where = `${name} ${themeName} f${frame}`;
        const getPerson = (value: string) => {
          return getMarkedBox({ ...shot, name: "data-person", value })!;
        };
        const object = getMarkedInk({ ...shot, name: "data-remedy-object" });
        const residentArms = [
          "data-operation",
          "data-complaint-hand",
          "data-answer-hand",
        ].flatMap((part) => {
          return getMarkedInk({ ...shot, name: part });
        });
        const workerArms = getMarkedInk({ ...shot, name: "data-repair-hand" });
        [getPerson("resident"), getPerson("worker")].forEach((person) => {
          assert.ok(isInside(person, STAGE), where);
          object.forEach((ink) => {
            assert.ok(
              !isOverlapping(person, ink),
              `${where} ${JSON.stringify([person, ink])}`,
            );
          });
        });
        residentArms.forEach((arm) => {
          assert.ok(!isOverlapping(arm, getPerson("worker")), where);
          workerArms.forEach((other) => {
            assert.ok(!isOverlapping(arm, other), where);
          });
        });
      });
    });
  });
});

test("an arm at work stays off its own head", () => {
  REMEDY_NAMES.forEach((name) => {
    const input = REMEDY_INPUTS[name];
    ["classic", "slow-tempo"].forEach((themeName) => {
      getQuarterFrames({ from: 8, to: 150 }).forEach((frame) => {
        const markup = drawShot({ frame, input, themeName });
        getPeopleFromMarkup(markup).forEach(({ addedArms }, index) => {
          addedArms.forEach((arm) => {
            const nearest = Math.min(
              ...arm.slice(1).flatMap((to, corner) => {
                return Array.from({ length: 41 }, (_, step) => {
                  const from = arm[corner];
                  const x = from.x + (step / 40) * (to.x - from.x);
                  const y = from.y + (step / 40) * (to.y - from.y);
                  return Math.hypot(x, y - HEAD.y);
                });
              }),
            );
            assert.ok(
              nearest >= HEAD.radius + 2,
              `${name} ${themeName} f${frame} #${index} ${nearest}`,
            );
          });
        });
      });
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed"] as const).forEach((name) => {
      [30, 104, 150].forEach((frame) => {
        const markup = drawShot({
          frame,
          input: REMEDY_INPUTS[name],
          themeName,
        });
        assert.deepEqual(
          listFaintWords({ markup, ground }),
          [],
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

test("the solved complaint is never stronger than the answer", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const getStrength = (name: string): number => {
      return Math.max(
        ...getMarkedInk({ frame: 150, themeName, name }).map(
          ({ color, opacity }) => {
            return getPaintedContrast({ fill: color, opacity, ground });
          },
        ),
      );
    };
    assert.ok(getStrength("data-complaint-marker") >= 1.5, themeName);
    assert.ok(
      getStrength("data-complaint-marker") <=
        getStrength("data-response-marker") + 0.01,
      themeName,
    );
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 14, 20, 29, 40, 52, 58, 66, 79, 98, 103, 120, 150, 179];
  const order = [...frames, ...[...frames].reverse(), 64.5, 101.25, 27];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = remedyStage.makeElement({
      frame,
      input: REMEDY_INPUTS.default,
    });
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
    [0, 33, 80, 120],
  );
});
