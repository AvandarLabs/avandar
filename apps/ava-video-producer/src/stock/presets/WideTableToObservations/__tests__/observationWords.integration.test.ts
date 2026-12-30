import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { getInksByMark } from "../../RepeatingBlocksToTable/__tests__/readTable";
import {
  getAllInputs,
  OBSERVATION_INPUTS,
  observationStage,
} from "./observationStage";
import { getGroup } from "./readObservations";

const { draw, getTheme, paintThemes } = observationStage;

getAllInputs().forEach(({ name, input }) => {
  test(`no words run into words or lines in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [12, 56, 69, 83, 97, 110, 150].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const clashes = listWordClashes({ markup });
        assert.deepEqual(clashes, [], `${name} ${themeName} f${frame}`);
      });
    });
  });
});

test("every word is readable on what it stands on in any theme", () => {
  [...new Set([...INK_THEMES, ...paintThemes])].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "omitGuidesOn", "unitsAndZeroOmitted"] as const).forEach(
      (name) => {
        [12, 56, 69, 83, 96, 110, 111, 150].forEach((frame) => {
          const input = OBSERVATION_INPUTS[name];
          const markup = draw({ input, frame, themeName });
          const where = `${name} ${themeName} f${frame}`;
          assert.deepEqual(listFaintWords({ markup, ground }), [], where);
        });
      },
    );
  });
});

test("what is missing or left out never stands out more than what is marked", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = draw({
      input: OBSERVATION_INPUTS.omitGuidesOn,
      frame: 110,
      themeName,
    });
    const getContrasts = (mark: string): number[] => {
      return getInksByMark({ markup, mark })
        .filter(({ left, right, top, bottom }) => {
          return right - left < 20 || bottom - top < 20;
        })
        .map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground });
        });
    };
    const marked = Math.max(...getContrasts("data-pair-mark"));
    ["data-left-out", "data-missing-cell"].forEach((mark) => {
      const contrasts = getContrasts(mark);
      assert.ok(contrasts.length > 0, `${themeName} ${mark}`);
      contrasts.forEach((contrast) => {
        // Every line keeps 1.5:1, also where the accent itself has less.
        const most = Math.max(marked, 1.6) + 0.1;
        assert.ok(contrast <= most, `${themeName} ${mark} ${contrast}`);
        assert.ok(contrast >= 1.4, `${themeName} ${mark} ${contrast}`);
      });
    });
  });
});

test("tables, marks and signs follow the theme", () => {
  const contract = {
    preset: "wide-table-to-observations" as const,
    schemaVersion: 1 as const,
  };
  assertFollowsSentinelTheme({
    request: { ...contract, input: OBSERVATION_INPUTS.default },
    frames: [20, 40, 56, 60, 66, 75, 90, 105, 110, 111, 140],
    marks: [
      "data-pair-mark",
      "data-row-mark",
      "data-missing-value",
      "data-missing-count",
    ],
  });
  assertFollowsSentinelTheme({
    request: { ...contract, input: OBSERVATION_INPUTS.allMissingOmitted },
    frames: [56, 60, 75, 110, 140],
    marks: ["data-left-out", "data-empty-result"],
  });
});

test("marks and signs are drawn by hand where a theme asks for it", () => {
  const markup = draw({
    input: OBSERVATION_INPUTS.omitGuidesOn,
    frame: 110,
    themeName: "rough-lines",
  });
  ["data-pair-mark", "data-left-out", "data-missing-cell"].forEach((mark) => {
    const group = getGroup({ markup, mark });
    assert.match(group, /data-rough-(shape|box)=/, mark);
  });
});
