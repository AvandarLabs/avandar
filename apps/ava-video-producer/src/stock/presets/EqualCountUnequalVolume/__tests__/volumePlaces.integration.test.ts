import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getShelfFromMarkup } from "./volumeMarks";
import { VOLUME_INPUTS, volumeStage } from "./volumeStage";

const { draw, getTheme, paintThemes } = volumeStage;

test("each count stands under the title of its own shelf", () => {
  paintThemes.forEach((themeName) => {
    const { groups } = VOLUME_INPUTS.default;
    const frame = draw({ input: VOLUME_INPUTS.default, frame: 14, themeName });
    groups.forEach(({ id: groupId, label }) => {
      const markup = getShelfFromMarkup({ markup: frame, groupId });
      const words = getWordsFromMarkup(markup);
      const [title, count] = [label, "3"].map((text) => {
        return words.find(propEq("label", text))!;
      });
      const middle = (count.left + count.right) / 2;
      const where = `${themeName} ${label}`;
      assert.ok(middle > title.left && middle < title.right, where);
      assert.ok(count.top >= title.bottom, where);
      assert.ok(count.top - title.bottom < 30, where);
      const tab = getPaintedInkFromMarkup(markup).find(({ data }) => {
        return data["data-count-tab"] !== undefined;
      })!;
      assert.ok(count.bottom <= tab.top, where);
    });
  });
});

test("there is one scale with one zero and one maximum", () => {
  [14, 60, 125].forEach((frame) => {
    const markup = draw({ input: VOLUME_INPUTS.default, frame });
    const words = getWordsFromMarkup(markup);
    const [zero, ...otherZeros] = words.filter(({ label }) => {
      return label === "0 B";
    });
    const [most, ...otherMost] = words.filter(({ label }) => {
      return label === "2400 B";
    });
    assert.equal(otherZeros.length + otherMost.length, 0);
    assert.ok(Math.abs(zero.left - 440) < 2);
    assert.ok(Math.abs(most.right - 900) < 2);
    assert.equal([...markup.matchAll(/data-byte-scale=/g)].length, 1);
  });
});

Object.entries(VOLUME_INPUTS).forEach(([name, input]) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [12, 60, 100, 125].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        const clashes = listWordClashes({
          markup,
          isMark: ({ data }) => {
            return (
              data["data-byte-strip"] !== undefined ||
              data["data-total-piece"] !== undefined
            );
          },
        });
        assert.deepEqual(clashes, [], where);
      });
    });
  });
});

test("every word is readable on its own card in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [12, 46, 98, 121].forEach((frame) => {
      const markup = draw({ frame, input: VOLUME_INPUTS.default, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("the shelves and their bars follow the theme", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "equal-count-unequal-volume",
      schemaVersion: 1,
      input: VOLUME_INPUTS.default,
    },
    frames: [20, 60, 95, 125],
    marks: [
      "data-byte-strip",
      "data-total-piece",
      "data-count-tab",
      "data-byte-scale",
      "data-count-guide",
    ],
  });
});
