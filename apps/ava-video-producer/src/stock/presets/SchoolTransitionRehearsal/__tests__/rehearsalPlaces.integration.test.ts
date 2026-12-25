import assert from "node:assert/strict";
import test from "node:test";
import { toRgba } from "@mantine/core";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { mountInDom } from "../../OfflineLedger/__tests__/mountInDom";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { METADATA } from "../SchoolTransitionRehearsal.metadata";
import {
  REHEARSAL_INPUTS,
  REHEARSAL_NAMES,
  rehearsalStage,
} from "./rehearsalStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../SchoolTransitionRehearsal.schema";

const { drawShot, getMarkedBox, getMarkedInk, getTheme, paintThemes } =
  rehearsalStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
const PEOPLE = ["learner", "companion"] as const;
/** Everything that no words may touch. */
const PARTS = [
  "data-person",
  "data-locker-hand",
  "data-support-gesture",
  "data-locker",
  "data-classroom",
  "data-footprint",
  "data-choice-mark",
  "data-step-mark",
];

/** Whether a theme's font has the letters of an input. */
function _hasLetters({
  input,
  themeName,
}: Readonly<{ input: Input; themeName: string }>): boolean {
  try {
    return drawShot({ frame: 30, input, themeName }).length > 0;
  } catch (error) {
    if (String(error).includes("unsupported-sequence")) {
      return false;
    }
    throw error;
  }
}

/** Fails where words meet words, a part, or the edge of a step's card. */
function _assertFreeWords(shot: Shot<Input> & Readonly<{ where: string }>) {
  const { where } = shot;
  const markup = drawShot(shot);
  assert.deepEqual(listWordClashes({ markup }), [], where);
  const parts = PARTS.flatMap((name) => {
    return getMarkedInk({ ...shot, name });
  });
  assert.ok(parts.length > 12, where);
  const cards = ["0", "1"].flatMap((value) => {
    return getMarkedBox({ ...shot, name: "data-step", value }) ?? [];
  });
  getWordsFromMarkup(markup).forEach((word) => {
    const label = `${where} ${word.label}`;
    assert.ok(isInside(word, STAGE), label);
    assert.deepEqual(
      parts.filter((ink) => {
        return isOverlapping(word, ink);
      }),
      [],
      label,
    );
    cards.forEach((card) => {
      assert.ok(!isOverlapping(word, card) || isInside(word, card), label);
    });
  });
}

REHEARSAL_NAMES.forEach((name) => {
  test(`no words run into words, people, places or marks: ${name}`, () => {
    const input = REHEARSAL_INPUTS[name];
    const themes = paintThemes.filter((themeName) => {
      return _hasLetters({ input, themeName });
    });
    assert.ok(themes.length > paintThemes.length / 2);
    themes.forEach((themeName) => {
      [20, 50, 75, 96, 150].forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        _assertFreeWords({ frame, input, themeName, where });
      });
    });
  });
});

test("the names walk along without touching anything on the way", () => {
  REHEARSAL_NAMES.forEach((name) => {
    const input = REHEARSAL_INPUTS[name];
    getQuarterFrames({ from: 30, to: 113 }).forEach((frame) => {
      _assertFreeWords({ frame, input, where: `${name} f${frame}` });
    });
  });
});

test("each name stays under its own person", () => {
  [20, 50, 75, 96, 150].forEach((frame) => {
    [REHEARSAL_INPUTS.default, REHEARSAL_INPUTS.changed].forEach((input) => {
      const words = getWordsFromMarkup(drawShot({ frame, input }));
      PEOPLE.forEach((value) => {
        const person = getMarkedBox({
          frame,
          input,
          name: "data-person",
          value,
        })!;
        const [first, last] = input.people[value].split(" ");
        const lines = words.filter(({ label }) => {
          return label.startsWith(first) || label.endsWith(last);
        });
        const own = lines.filter(({ top, left, right }) => {
          const middle = (person.left + person.right) / 2;
          return (
            top >= person.bottom &&
            top - person.bottom < 50 &&
            left <= middle + 20 &&
            right >= middle - 20
          );
        });
        assert.ok(own.length > 0, `f${frame} ${value}`);
      });
    });
  });
});

test("the two people never run into each other, or out of the picture", () => {
  const themes = [
    "wildest-lines",
    "thickest-lines",
    ...rehearsalStage.timingThemes,
  ];
  (["default", "changed"] as const).forEach((name) => {
    const input = REHEARSAL_INPUTS[name];
    themes.forEach((themeName) => {
      getQuarterFrames({ from: 12, to: 113 }).forEach((frame) => {
        const shot = { frame, input, themeName };
        const where = `${name} ${themeName} f${frame}`;
        const [learner, companion] = PEOPLE.map((value) => {
          return getMarkedBox({ ...shot, name: "data-person", value })!;
        });
        assert.ok(isInside(learner, STAGE), where);
        assert.ok(isInside(companion, STAGE), where);
        assert.ok(companion.right < learner.left, `${where} apart`);
        const hands = [
          ...getMarkedInk({ ...shot, name: "data-locker-hand" }),
          ...getMarkedInk({ ...shot, name: "data-locker-arm" }),
        ];
        hands.forEach((ink) => {
          assert.ok(ink.left > companion.right, `${where} hand`);
        });
        getMarkedInk({ ...shot, name: "data-support-gesture" }).forEach(
          (ink) => {
            assert.ok(ink.right < learner.left, `${where} gesture`);
          },
        );
      });
    });
  });
});

test("the companion keeps clear of the door while it swings", () => {
  getQuarterFrames({ from: 45, to: 76 }).forEach((frame) => {
    const companion = getMarkedBox({
      frame,
      name: "data-person",
      value: "companion",
    })!;
    const locker = getMarkedBox({ frame, name: "data-locker" })!;
    assert.ok(companion.right < locker.left, `f${frame}`);
  });
});

test("whoever walks past never hides the open door or what is inside", () => {
  getQuarterFrames({ from: 64, to: 113 }).forEach((frame) => {
    const people = PEOPLE.map((value) => {
      return getMarkedBox({ frame, name: "data-person", value })!;
    });
    const door = getMarkedBox({ frame, name: "data-locker-door" })!;
    const inside = getMarkedBox({ frame, name: "data-locker-inside" })!;
    people.forEach((person) => {
      assert.ok(person.top - door.top > 60, `f${frame}`);
      assert.ok(person.top - inside.top > 60, `f${frame}`);
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed"] as const).forEach((name) => {
      [30, 75, 150].forEach((frame) => {
        const markup = drawShot({
          frame,
          input: REHEARSAL_INPUTS[name],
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

test("the step that waits is there, and never stronger than the one at hand", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground, surface } = getTheme(themeName).semantic.color;
    // The marks lie on their cards, unless a theme's cards are see-through.
    const card = toRgba(surface).a === 1 ? surface : ground;
    const getStrength = (value: string): number => {
      const marks = getMarkedInk({
        frame: 30,
        themeName,
        name: "data-step-mark",
        value,
      });
      return Math.max(
        ...marks.map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground: card });
        }),
      );
    };
    assert.ok(getStrength("upcoming") >= 1.2, themeName);
    assert.ok(
      getStrength("upcoming") <= getStrength("active") + 0.01,
      themeName,
    );
  });
});

test("the inside of the open locker can be made out in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const strengths = getMarkedInk({
      frame: 150,
      themeName,
      name: "data-locker-inside",
    }).map(({ color, opacity }) => {
      return getPaintedContrast({ fill: color, opacity, ground });
    });
    const seen = strengths.filter((strength) => {
      return strength >= 1.5;
    });
    assert.ok(seen.length >= 3, themeName);
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 14, 30, 44, 52, 58, 64, 70, 76, 90, 96, 112, 150, 179];
  const order = [...frames, ...[...frames].reverse(), 60.5, 101.25, 27];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = rehearsalStage.makeElement({
      frame,
      input: REHEARSAL_INPUTS.changed,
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
    [0, 30, 76, 112],
  );
});
