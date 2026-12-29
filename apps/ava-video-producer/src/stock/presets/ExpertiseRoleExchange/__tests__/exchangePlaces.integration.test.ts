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
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { METADATA } from "../ExpertiseRoleExchange.metadata";
import {
  EXCHANGE_INPUTS,
  EXCHANGE_NAMES,
  exchangeStage,
  getLabels,
} from "./exchangeStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../ExpertiseRoleExchange.schema";

const {
  drawShot,
  getMarkedBox,
  getMarkedInk,
  getTheme,
  paintThemes,
  timingThemes,
} = exchangeStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

/** Fails where words meet words, a person, the table or what is on it. */
function _assertFreeWords(
  shot: Readonly<Shot<Input> & Readonly<{ where: string }>>,
) {
  const { where } = shot;
  const markup = drawShot(shot);
  assert.deepEqual(listWordClashes({ markup }), [], where);
  const parts = getMarkedInk({ ...shot, name: "data-exchange-part" });
  assert.ok(parts.length > 12, where);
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
  });
}

EXCHANGE_NAMES.forEach((name) => {
  test(`no words run into words, people or the table: ${name}`, () => {
    const input = EXCHANGE_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [34, 60, 72, 93, 120, 150].forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        _assertFreeWords({ frame, input, themeName, where });
      });
    });
  });
});

/** What stands on the stage from the first frame on. */
const FURNITURE = ["data-table", "data-board", "data-grip"];

test("only the table with its board and the example's name are there before f12", () => {
  EXCHANGE_NAMES.forEach((name) => {
    const input = EXCHANGE_INPUTS[name];
    [0, 6, 11.75].forEach((frame) => {
      const parts = getMarkedInk({ frame, input, name: "data-exchange-part" });
      const others = parts.filter(({ data }) => {
        return FURNITURE.every((mark) => {
          return !(mark in data);
        });
      });
      assert.ok(parts.length > 0, `${name} f${frame}`);
      assert.deepEqual(others, [], `${name} f${frame}`);
      input.people.forEach(({ label }) => {
        assert.deepEqual(getLabels({ frame, input, text: label }), []);
      });
    });
  });
});

test("no hand, tool or board touches a word on its way", () => {
  (["dense", "denseOpposite", "toolsSwapped"] as const).forEach((name) => {
    const input = EXCHANGE_INPUTS[name];
    ["classic", "thickest-lines"].forEach((themeName) => {
      getQuarterFrames({ from: 35, to: 138 }).forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        _assertFreeWords({ frame, input, themeName, where });
      });
    });
  });
});

test("the board rests on the table all the way and never on a person", () => {
  EXCHANGE_NAMES.forEach((name) => {
    const input = EXCHANGE_INPUTS[name];
    getQuarterFrames({ from: 14, to: 150 }).forEach((frame) => {
      const where = `${name} f${frame}`;
      const [board, table] = ["data-board", "data-table"].map((mark) => {
        return getMarkedBox({ frame, input, name: mark })!;
      });
      assert.ok(board.left >= table.left, where);
      assert.ok(board.right <= table.right, where);
      assert.ok(Math.abs(board.bottom - table.top) <= 3, where);
      getMarkedInk({ frame, input, name: "data-body-of" }).forEach((body) => {
        assert.ok(!isOverlapping(board, body), where);
      });
    });
  });
});

test("the two hands' arms meet at the grip only, and nobody has a third", () => {
  EXCHANGE_NAMES.forEach((name) => {
    const input = EXCHANGE_INPUTS[name];
    ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
      (themeName) => {
        getQuarterFrames({ from: 14, to: 150 }).forEach((frame) => {
          const people = getPeopleFromMarkup(
            drawShot({ frame, input, themeName }),
          );
          assert.equal(people.length, 2);
          people.forEach((person) => {
            assert.deepEqual(
              { total: person.ownArms.length + person.addedArms.length },
              { total: 2 },
            );
            assert.deepEqual(
              getArmCounts(person),
              { clear: 2, apart: 2 },
              `${name} ${themeName} f${frame}`,
            );
          });
          const [left, right] = people.map(({ place, addedArms }) => {
            return place.x + addedArms[0].at(-1)!.x * place.scaleX;
          });
          assert.ok(left <= right + 0.5, `${name} ${themeName} f${frame}`);
        });
      },
    );
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed"] as const).forEach((name) => {
      [34, 60, 93, 107, 150].forEach((frame) => {
        assert.deepEqual(
          listFaintWords({
            markup: drawShot({
              frame,
              input: EXCHANGE_INPUTS[name],
              themeName,
            }),
            ground,
          }),
          [],
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

test("the board can be made out while it is passed, in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const strengths = getMarkedInk({
      frame: 98,
      themeName,
      name: "data-board",
    }).map(({ color, opacity }) => {
      return getPaintedContrast({ fill: color, opacity, ground });
    });
    assert.ok(Math.max(...strengths) >= 1.45, themeName);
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
  const frames = [0, 14, 34, 45, 60, 75, 83, 93, 100, 107, 120, 140, 150, 179];
  const order = [...frames, ...[...frames].reverse(), 92.5, 106.75, 27];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = EXCHANGE_INPUTS.changed;
    const element = exchangeStage.makeElement({ frame, input });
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
    [12, 35, 73, 107, 138],
  );
});
