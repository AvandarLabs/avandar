/** Cues, contact, room and the criterion link under every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { DEFAULT_INPUT } from "../RejectAndReplace.fixtures";
import {
  draw,
  getCardCenter,
  getTheme,
  getWords,
  INPUTS,
  makeElement,
  readFrame,
  SLOT_CENTER,
  themeNames,
} from "./selectionStage";

const REJECTED_REASON = DEFAULT_INPUT.rejected.reason;
const { selected: SELECTED, rejected: SET_ASIDE } =
  DEFAULT_INPUT.decisionLabels;

function _read(options: Readonly<{ frame: number; themeName: string }>) {
  return readFrame({ ...options, input: DEFAULT_INPUT });
}

themeNames.forEach((themeName) => {
  test(`the original is rejected and read in the slot under ${themeName}`, () => {
    const before = _read({ frame: 36.75, themeName });
    assert.doesNotMatch(before.markup, /data-rejection-mark/);
    assert.equal(getWords(before, SET_ASIDE), undefined);
    assert.equal(getWords(before, REJECTED_REASON), undefined);
    const cue = _read({ frame: 37, themeName });
    assert.match(cue.markup, /data-rejection-mark="strike"/);
    assert.ok(getWords(cue, SET_ASIDE)!.opacity >= 0.3);
    [48, 55, 62].forEach((frame) => {
      const read = _read({ frame, themeName });
      assert.equal(getCardCenter(read, "rejected"), SLOT_CENTER);
      assert.equal(getWords(read, SET_ASIDE)?.opacity, 1, `f${frame}`);
      assert.equal(getWords(read, REJECTED_REASON)?.opacity, 1, `f${frame}`);
    });
    assert.notEqual(
      getCardCenter(_read({ frame: 63, themeName }), "rejected"),
      SLOT_CENTER,
    );
  });
});

themeNames.forEach((themeName) => {
  test(`the slot stands empty before the replacement under ${themeName}`, () => {
    const { rejected, replacement, slot } = _read({ frame: 85, themeName });
    assert.ok(rejected && slot && rejected.right < slot.left);
    assert.equal(replacement, undefined);
    assert.equal(_read({ frame: 85.75, themeName }).replacement, undefined);
    const { ink } = _read({ frame: 86, themeName });
    const entering = ink.filter(({ data }) => {
      return data["data-option"] === "replacement";
    });
    assert.ok(entering.length > 0);
    assert.ok(entering[0].opacity >= 0.3, `${entering[0].opacity}`);
  });
});

themeNames.forEach((themeName) => {
  test(`only a seated replacement is selected under ${themeName}`, () => {
    const { accent } = getTheme(themeName).semantic.color;
    getQuarterFrames({ from: 86, to: 102.75 }).forEach((frame) => {
      const { ink, texts, markup } = _read({ frame, themeName });
      assert.doesNotMatch(markup, /data-selected/, `f${frame}`);
      assert.ok(
        ink.every(({ color }) => {
          return ![accent, "#51a7ff"].includes(color);
        }),
        `f${frame}`,
      );
      assert.ok(
        texts.every(({ label }) => {
          return ![SELECTED, DEFAULT_INPUT.replacement.reason].includes(label);
        }),
      );
    });
    const approach = _read({ frame: 102, themeName });
    assert.ok(getCardCenter(approach, "replacement") > SLOT_CENTER);
    const seated = _read({ frame: 103, themeName });
    assert.equal(getCardCenter(seated, "replacement"), SLOT_CENTER);
    assert.match(seated.markup, /data-selected/);
    [SELECTED, DEFAULT_INPUT.replacement.reason].forEach((label) => {
      assert.ok(getWords(seated, label)!.opacity >= 0.3, label);
      assert.equal(
        getWords(_read({ frame: 118, themeName }), label)?.opacity,
        1,
        label,
      );
    });
  });
});

themeNames.forEach((themeName) => {
  test(`both cards only move toward their seats under ${themeName}`, () => {
    const centers = getQuarterFrames({ from: 60, to: 104 }).map((frame) => {
      const read = _read({ frame, themeName });
      return {
        rejected: getCardCenter(read, "rejected"),
        replacement: read.replacement && getCardCenter(read, "replacement"),
      };
    });
    centers.slice(1).forEach(({ rejected, replacement }, index) => {
      assert.ok(rejected <= centers[index].rejected + 1e-9);
      if (replacement !== undefined) {
        assert.ok(replacement <= (centers[index].replacement ?? 760) + 1e-9);
        assert.ok(replacement >= 520 - 1e-9);
      }
    });
    assert.ok(centers.at(-1)!.rejected === 182);
  });
});

themeNames.forEach((themeName) => {
  test(`nothing changes from f118 to the loop fade under ${themeName}`, () => {
    const held = draw({ frame: 118, input: DEFAULT_INPUT, themeName });
    getQuarterFrames({ from: 118, to: 150 }).forEach((frame) => {
      assert.equal(draw({ frame, input: DEFAULT_INPUT, themeName }), held);
    });
  });
});

test("the tempo and the travel curve still govern both moves", () => {
  const at = (options: { themeName: string; frame: number }): number => {
    return getCardCenter(_read(options), "rejected");
  };
  assert.notEqual(
    at({ themeName: "fast-tempo", frame: 68 }),
    at({ themeName: "classic", frame: 68 }),
  );
  assert.notEqual(
    at({ themeName: "slow-tempo", frame: 72 }),
    at({ themeName: "classic", frame: 72 }),
  );
  assert.notEqual(
    at({ themeName: "slow-start", frame: 68 }),
    at({ themeName: "classic", frame: 68 }),
  );
});

test("a mounted selection seeks like a fresh one", async (context) => {
  const tree = mountInDom(context);
  for (const frame of [30, 118, 48, 86, 103, 70, 104, 62, 150, 85, 37, 0]) {
    const element = makeElement({ frame, input: INPUTS["long reasons"] });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }
});
