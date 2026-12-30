/** No label leaves the picture or meets anything, under every theme. */
import test from "node:test";
import { assertTextsStandFree } from "./chartClearance";
import {
  INPUTS,
  isDrawable,
  readFrame,
  themeNames,
  type InputName,
} from "./chartStage";
import type { Input } from "../ChartFocusEdit.schema";

const INPUT_NAMES = Object.keys(INPUTS) as InputName[];
/** Before the move, on it, right after it, at the end and in the hold. */
const SCENES = [45, 46, 53, 60, 66, 72, 73, 78, 90, 107, 150];

themeNames.forEach((themeName) => {
  test(`words and numbers stand free under ${themeName}`, () => {
    INPUT_NAMES.forEach((inputName) => {
      const input: Input = INPUTS[inputName];
      if (!isDrawable({ themeName, input })) {
        return;
      }
      SCENES.forEach((frame) => {
        const drawn = readFrame({ frame, input, themeName });
        const name = `${inputName} f${frame}`;
        assertTextsStandFree({ drawn, input, name });
      });
    });
  });
});
