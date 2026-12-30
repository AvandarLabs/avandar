import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getWithoutKeys,
  REGISTRATION_INPUT_NAMES,
  REGISTRATION_INPUTS,
  registrationStage,
} from "./registrationStage";

const { draw, getTheme, paintThemes } = registrationStage;

const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];

REGISTRATION_INPUT_NAMES.forEach((name) => {
  test(`no words run into words or lines in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [12, 47, 60, 73, 80, 110].forEach((frame) => {
        const markup = draw({
          input: REGISTRATION_INPUTS[name],
          frame,
          themeName,
        });
        assert.deepEqual(
          listWordClashes({ markup: getWithoutKeys(markup) }),
          [],
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

test("numbers that move with the second grid never touch each other", () => {
  (
    [
      "default",
      "stretched",
      "mostlyOutside",
      "longEdges",
      "negativeOffsets",
      "corners",
    ] as const
  ).forEach((name) => {
    [...BUILT_IN, "widest-tracking-classic", "font-step-3xs-at-96"]
      .filter((themeName) => {
        return registrationStage.themeNames.includes(themeName);
      })
      .forEach((themeName) => {
        getQuarterFrames({ from: 47, to: 74 }).forEach((frame) => {
          const input = REGISTRATION_INPUTS[name];
          const markup = draw({ input, frame, themeName });
          assert.deepEqual(
            listWordClashes({ markup: getWithoutKeys(markup) }),
            [],
            `${name} ${themeName} f${frame}`,
          );
        });
      });
  });
});

test("every word is readable on what it stands on in any theme", () => {
  [...new Set([...INK_THEMES, ...paintThemes])].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [12, 73, 80, 110].forEach((frame) => {
      const markup = draw({
        input: REGISTRATION_INPUTS.default,
        frame,
        themeName,
      });
      assert.deepEqual(
        listFaintWords({ markup: getWithoutKeys(markup), ground }),
        [],
        `${themeName} f${frame}`,
      );
    });
  });
});
