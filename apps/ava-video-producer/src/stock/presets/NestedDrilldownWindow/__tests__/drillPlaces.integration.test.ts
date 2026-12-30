import assert from "node:assert/strict";
import test from "node:test";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  DRILL_INPUT_NAMES,
  DRILL_INPUTS,
  drillStage,
  getCards,
  getMembers,
  getPlaces,
} from "./drillStage";
import { listCardClashes } from "./listCardClashes";

const { draw } = drillStage;
const FRAMES = getQuarterFrames({ from: 39, to: 125 });
DRILL_INPUT_NAMES.forEach((name) => {
  test(`no card touches a card, a head or an edge on its way: ${name}`, () => {
    const input = DRILL_INPUTS[name];
    FRAMES.forEach((frame) => {
      const clashes = listCardClashes({ frame, input });
      assert.deepEqual(clashes, [], `${name} f${frame}`);
    });
  });
});

test("no edge of a window strikes through a word while it opens", () => {
  DRILL_INPUT_NAMES.forEach((name) => {
    const input = DRILL_INPUTS[name];
    getQuarterFrames({ from: 39, to: 125 }).forEach((frame) => {
      const markup = draw({ frame, input });
      assert.deepEqual(listWordClashes({ markup }), [], `${name} f${frame}`);
    });
  });
});

test("no record is painted twice on any frame", () => {
  DRILL_INPUT_NAMES.forEach((name) => {
    const input = DRILL_INPUTS[name];
    getQuarterFrames({ from: 12, to: 126 }).forEach((frame) => {
      const markup = draw({ frame, input });
      const painted = [...markup.matchAll(/data-record-id="([^"]*)"/g)].map(
        ([, id]) => {
          return id;
        },
      );
      assert.equal(new Set(painted).size, painted.length, `${name} f${frame}`);
    });
  });
});

test("when every record stays, every card keeps its place from the start", () => {
  (["allDetail", "allInOneSubgroup"] as const).forEach((name) => {
    const input = DRILL_INPUTS[name];
    const first = getCards(draw({ frame: 36, input }));
    assert.equal(first.size, 8);
    getQuarterFrames({ from: 36, to: 126 }).forEach((frame) => {
      const cards = getCards(draw({ frame, input }));
      [...first].forEach(([id, { left, top, right }]) => {
        const card = cards.get(id)!;
        assert.deepEqual(
          [card.left, card.top, card.right],
          [left, top, right],
          `${name} f${frame} ${id}`,
        );
      });
    });
    const columns = new Set(
      [...first.values()].map(({ left }) => {
        return left;
      }),
    );
    const rows = new Set(
      [...first.values()].map(({ top }) => {
        return top;
      }),
    );
    assert.deepEqual([columns.size, rows.size], [2, 4], name);
  });
});

DRILL_INPUT_NAMES.forEach((name) => {
  test(`each window holds the cards that stay, inside each other: ${name}`, () => {
    const input = DRILL_INPUTS[name];
    const [group, subgroup] = input.selectionPath;
    getQuarterFrames({ from: 39, to: 126 }).forEach((frame) => {
      const markup = draw({ frame, input });
      const cards = getCards(markup);
      const [[outer], [inner]] = [
        "data-first-selection",
        "data-second-selection",
      ].map((attribute) => {
        return [...getPlaces({ markup, attribute }).values()];
      });
      const at = `${name} f${frame}`;
      const hasInner = subgroup !== undefined && frame >= 79;
      assert.ok(outer, at);
      assert.equal(inner !== undefined, hasInner, at);
      assert.ok(!inner || isInside(inner, outer), at);
      input.records.forEach(({ id, groups }) => {
        const card = cards.get(id);
        if (!card || groups[0] !== group) {
          return;
        }
        assert.ok(isInside(card, outer), `${at} ${id}`);
        if (inner && groups[1] === subgroup) {
          assert.ok(isInside(card, inner), `${at} ${id}`);
        } else if (inner) {
          assert.ok(!isOverlapping(card, inner), `${at} ${id} is not chosen`);
        }
      });
    });
  });
});

test("a record is marked as a detail only once its last step is done", () => {
  DRILL_INPUT_NAMES.forEach((name) => {
    const input = DRILL_INPUTS[name];
    const numLevels = input.selectionPath.length;
    const commit = numLevels === 1 ? 66 : 124;
    const getDetails = (frame: number): string[] => {
      const markup = draw({ frame, input });
      const attribute = "data-detail-id";
      return [...getPlaces({ markup, attribute }).keys()].sort();
    };
    const members = getMembers({ input, numLevels }).sort();
    assert.deepEqual(getDetails(commit - 0.25), [], name);
    assert.deepEqual(getDetails(commit), members, name);
  });
});

test("a window in the frame style stays inside the edge of the usual one", () => {
  (["default", "oneGroup"] as const).forEach((name) => {
    const [usual, framed] = (["window", "inset-frame"] as const).map(
      (selectionStyle) => {
        const input = { ...DRILL_INPUTS[name], selectionStyle };
        const markup = draw({ frame: 90, input });
        return ["data-first-selection", "data-second-selection"].map(
          (attribute) => {
            return [...getPlaces({ markup, attribute }).values()][0];
          },
        );
      },
    );
    framed.forEach((window, index) => {
      assert.ok(isInside(window, usual[index]), `${name} ${index}`);
    });
  });
});
