import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { toRgba } from "@mantine/core";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getEdgeFromMarkup,
  getPlacesFromMarkup,
  getTabsFromMarkup,
  listCapacityClashes,
} from "./capacityMarks";
import { CAPACITY_INPUTS, capacityStage } from "./capacityStage";

const { draw, getTheme, paintThemes } = capacityStage;

test("the first waiting tab takes the place that was free before", () => {
  const input = CAPACITY_INPUTS.freePlace;
  const markup = draw({ input, frame: 125 });
  assert.deepEqual(
    getTabsFromMarkup(markup).map(({ x }) => {
      return (x - 90) / 86;
    }),
    [0, 1, 2, 3],
  );
  assert.deepEqual(getPlacesFromMarkup(markup), { current: 3, extra: 2 });
});

test("the limit stands right over the edge it belongs to", () => {
  const cases = [
    { frame: 12, label: "Demo starter allowance: 3" },
    { frame: 66, label: "Demo expanded allowance: 5" },
  ];
  cases.forEach(({ frame, label }) => {
    const markup = draw({ frame, input: CAPACITY_INPUTS.default });
    const word = getWordsFromMarkup(markup).find(propEq("label", label))!;
    assert.ok(Math.abs(word.right - getEdgeFromMarkup(markup)) < 8, label);
    assert.ok(word.bottom < 220 && word.bottom > 200, label);
  });
});

test("nine places, their limit and all lines stay on the stage", () => {
  paintThemes.forEach((themeName) => {
    [12, 65, 66, 125].forEach((frame) => {
      const input = CAPACITY_INPUTS.dense;
      const markup = draw({ input, frame, themeName });
      const where = `${themeName} f${frame}`;
      getPaintedInkFromMarkup(markup).forEach((ink) => {
        assert.ok(ink.left >= 0 && ink.right <= 960, where);
        assert.ok(ink.top >= 0 && ink.bottom <= 600, where);
      });
    });
  });
});

Object.entries(CAPACITY_INPUTS).forEach(([name, input]) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [12, 52, 66, 95, 125].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listCapacityClashes(markup), [], where);
      });
    });
  });
});

test("nothing shows through a tab that moves over the tray", () => {
  [...paintThemes, ...INK_THEMES].forEach((themeName) => {
    const markup = draw({
      frame: 95,
      input: CAPACITY_INPUTS.default,
      themeName,
    });
    const [card] = getPaintedInkFromMarkup(markup).filter(({ data }) => {
      return data["data-resource-tab"] === "s-d";
    });
    assert.equal(toRgba(card.color).a, 1, themeName);
    assert.equal(card.opacity, 1, themeName);
  });
});

test("every word is readable on its own card in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [39, 66, 95, 125].forEach((frame) => {
      const markup = draw({ frame, input: CAPACITY_INPUTS.default, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("the tray follows the theme", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "workspace-capacity-extension",
      schemaVersion: 1,
      input: CAPACITY_INPUTS.default,
    },
    frames: [20, 50, 66, 95, 125],
    marks: ["data-capacity-tray", "data-tray-growth", "data-extra-slot"],
  });
});
