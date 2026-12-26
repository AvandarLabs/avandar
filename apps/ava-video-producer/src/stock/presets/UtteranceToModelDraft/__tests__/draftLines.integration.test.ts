import assert from "node:assert/strict";
import test from "node:test";
import {
  DRAFT_INPUTS,
  DRAFT_NAMES,
  draftStage,
  getCard,
  getItems,
  getTexts,
  getTimedItems,
} from "./draftStage";

const { getMarkedInk, timingThemes } = draftStage;
const LINES = [
  "data-relation-arrow",
  "data-direction-head",
  "data-relation-hinge",
];

/** The lines of the relation on one frame. */
function _getArrow(shot: Parameters<typeof getTexts>[0]) {
  return LINES.flatMap((name) => {
    return getMarkedInk({ ...shot, name });
  });
}

test("the arrow waits for both cards and the word, and is complete at f107", () => {
  timingThemes.forEach((themeName) => {
    DRAFT_NAMES.forEach((name) => {
      const input = DRAFT_INPUTS[name];
      const where = `${name} ${themeName}`;
      [12, 56, 76, 98, 99, 99.75].forEach((frame) => {
        assert.deepEqual(_getArrow({ frame, input, themeName }), [], where);
      });
      assert.ok(_getArrow({ frame: 100, input, themeName }).length > 0, where);
      const whole = _getArrow({ frame: 107, input, themeName });
      assert.deepEqual(
        whole,
        _getArrow({ frame: 150, input, themeName }),
        where,
      );
      whole.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, where);
      });
    });
  });
});

test("the arrow is drawn from its source to its target", () => {
  (["default", "reversed", "changed", "reversedStacked"] as const).forEach(
    (name) => {
      const input = DRAFT_INPUTS[name];
      const isStacked = input.modelLayout === "stacked";
      const [{ fromEntityId, toEntityId }] = input.draft.relationships;
      const getReach = (frame: number) => {
        const line = draftStage.getMarkedBox({
          ...{ frame, input },
          name: "data-relation-arrow",
        })!;
        return isStacked ? [line.top, line.bottom] : [line.left, line.right];
      };
      const getEdge = (id: string) => {
        const card = getCard({ frame: 150, input, id })!;
        return isStacked ? card.top : card.left;
      };
      const isForward = getEdge(fromEntityId) < getEdge(toEntityId);
      const whole = getReach(107);
      const near = isForward ? 0 : 1;
      const reaches = [100, 102, 104, 106, 107].map(getReach);
      reaches.forEach((reach, index) => {
        // It always starts at its source and gets no shorter.
        assert.ok(Math.abs(reach[near] - whole[near]) <= 1.5, name);
        const drawn = Math.abs(reach[1 - near] - whole[near]);
        const before = reaches[Math.max(0, index - 1)];
        const drawnBefore = Math.abs(before[1 - near] - whole[near]);
        assert.ok(drawn >= drawnBefore - 1e-6, `${name} ${drawn}`);
      });
      const first = Math.abs(reaches[0][1 - near] - whole[near]);
      assert.ok(first < Math.abs(whole[1] - whole[0]) / 3, `${name} ${first}`);
    },
  );
});

test("an attribute's line is drawn from f122 to f130, and only with an attribute", () => {
  timingThemes.forEach((themeName) => {
    DRAFT_NAMES.forEach((name) => {
      const input = DRAFT_INPUTS[name];
      const getLine = (frame: number) => {
        const shot = { frame, input, themeName };
        return getMarkedInk({ ...shot, name: "data-attribute-attachment" });
      };
      const where = `${name} ${themeName}`;
      const hasAttribute = input.draft.attributes.length > 0;
      [107, 121, 121.75].forEach((frame) => {
        assert.deepEqual(getLine(frame), [], where);
      });
      assert.equal(getLine(122).length > 0, hasAttribute, where);
      assert.deepEqual(getLine(130), getLine(150), where);
      getLine(130).forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, where);
      });
    });
  });
});

test("a guide comes with its own phrase, and hidden guides change nothing else", () => {
  const input = DRAFT_INPUTS.changedAcross;
  timingThemes.forEach((themeName) => {
    getTimedItems(input).forEach(({ id, cue, land }) => {
      const getGuide = (frame: number) => {
        const guide = { name: "data-source-guide", value: id };
        return getMarkedInk({ frame, input, themeName, ...guide });
      };
      assert.deepEqual(getGuide(cue - 0.25), [], `${themeName} ${id}`);
      assert.ok(getGuide(cue).length > 0, `${themeName} ${id}`);
      assert.deepEqual(getGuide(land), getGuide(150), `${themeName} ${id}`);
    });
  });
  const hidden = { ...input, showSourceGuides: false };
  [38, 45, 56, 66, 76, 90, 99, 107, 115, 121, 131, 150].forEach((frame) => {
    const guides = { frame, input: hidden, name: "data-source-guide" };
    assert.deepEqual(getMarkedInk(guides), []);
    assert.deepEqual(
      getTexts({ frame, input: hidden }),
      getTexts({ frame, input }),
    );
    getItems(input).forEach(({ id }) => {
      assert.deepEqual(
        getCard({ frame, input: hidden, id }),
        getCard({ frame, input, id }),
      );
    });
  });
});
