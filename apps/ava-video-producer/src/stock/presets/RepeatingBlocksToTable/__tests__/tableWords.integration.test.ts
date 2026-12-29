import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getGroupMarkup, getStill } from "./readTable";
import { TABLE_INPUTS, tableStage } from "./tableStage";

const { draw, getTheme, paintThemes } = tableStage;

Object.entries(TABLE_INPUTS).forEach(([name, input]) => {
  test(`no words run into words or lines in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [12, 55, 58, 77, 88, 99, 128].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const where = `${name} ${themeName} f${frame}`;
        const clashes = listWordClashes({ markup: getStill(markup) });
        assert.deepEqual(clashes, [], where);
        const group = getGroupMarkup({ markup, mark: "data-travelers" });
        assert.deepEqual(
          group === undefined ? [] : listWordClashes({ markup: group }),
          [],
          where,
        );
      });
    });
  });
});

test("every word is readable on what it stands on in any theme", () => {
  [...new Set([...INK_THEMES, ...paintThemes])].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [
      { name: "default", frames: [12, 55, 60, 70, 77, 90, 99, 128] },
      // The frames on which its sections are complete, with none on its way.
      { name: "denseMissing", frames: [12, 55, 69, 84, 99, 128] },
    ].forEach(({ name, frames }) => {
      frames.forEach((frame) => {
        const input = TABLE_INPUTS[name as keyof typeof TABLE_INPUTS];
        const markup = draw({ input, frame, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});

test("the table follows the theme", () => {
  const inputs = [
    { input: TABLE_INPUTS.default, marks: ["data-traveler", "data-cell-box"] },
    { input: TABLE_INPUTS.denseMissing, marks: ["data-lit-cell"] },
  ];
  inputs.forEach(({ input, marks }) => {
    assertFollowsSentinelTheme({
      request: { preset: "repeating-blocks-to-table", schemaVersion: 1, input },
      frames: [20, 50, 66, 95, 110, 125, 140],
      marks: [...marks, "data-column-check", "data-row-check"],
    });
  });
});

test("rules and check lines are drawn by hand where a theme asks for it", () => {
  const input = TABLE_INPUTS.default;
  const getLines = (frame: number) => {
    const markup = draw({ input, frame, themeName: "rough-lines" });
    const lines = ["data-name-rule", "data-column-check", "data-row-check"].map(
      (mark) => {
        return getGroupMarkup({ markup, mark })!;
      },
    );
    lines.forEach((line) => {
      assert.match(line, /data-rough-shape=/, `f${frame}`);
    });
    return lines.map((line) => {
      return [...line.matchAll(/ d="([^"]*)"/g)].map(([, path]) => {
        return path;
      });
    });
  };
  // A line that is still growing does not wriggle on its way.
  assert.deepEqual(getLines(116), getLines(128));
  assert.deepEqual(getLines(120), getLines(128));
});
