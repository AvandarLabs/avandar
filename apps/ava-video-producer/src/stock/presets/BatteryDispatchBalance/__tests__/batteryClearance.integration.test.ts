/** Every text and every route has its place alone, in every theme. */
import test from "node:test";
import { getBatteryScheduleFromMotion } from "../batteryLedger/getBatteryScheduleFromMotion";
import { assertEverythingApart } from "./assertEverythingApart";
import {
  drawBattery,
  getMotionFromThemeName,
  THEME_NAMES,
  type InputName,
} from "./batteryStage";
import { readBatteryFrame } from "./readBatteryFrame";

/** Rest, both moves, the press and the written account. */
const FRAMES = [20, 64, 82, 100, 112, 150];
const LONGEST_INPUTS: InputName[] = [
  "changed",
  "changed-vertical",
  "wide-letters",
  "wide-letters-vertical",
  "wide-signs",
  "wide-signs-vertical",
  "long-amounts",
];
/**
 * Four lines a caption, in letters the studio fonts do not hold. A studio
 * theme refuses these inputs before it draws them.
 */
const TALLEST_INPUTS: InputName[] = ["dense", "vertical-dense"];
const STUDIO_THEMES = ["figtree-studio", "inter-studio"];

function _assertFramesApart({
  frames,
  inputName,
  themeName,
}: Readonly<{
  frames: readonly number[];
  inputName: InputName;
  themeName: string;
}>): void {
  frames.forEach((frame) => {
    assertEverythingApart({
      drawn: readBatteryFrame(drawBattery({ frame, inputName, themeName })),
      label: `${inputName} f${frame}`,
    });
  });
}

/** Every frame of a cycle's moves, and quarter frames around its contacts. */
function _getMovingFrames(themeName: string): number[] {
  const { charge, reach, dispatch } = getBatteryScheduleFromMotion(
    getMotionFromThemeName(themeName),
  );
  const first = Math.floor(charge.from);
  const numFrames = Math.ceil(dispatch.to) + 2 - first;
  const contacts = [charge.to, reach.to, dispatch.to].flatMap((contact) => {
    return [-0.5, -0.25, 0.25, 0.5, 0.75, 1.25].map((offset) => {
      return Math.round(contact) + offset;
    });
  });
  return [
    ...Array.from({ length: numFrames }, (_, index) => {
      return first + index;
    }),
    ...contacts,
  ];
}

THEME_NAMES.forEach((themeName) => {
  test(`${themeName}: no text or route runs into another`, () => {
    const inputNames = STUDIO_THEMES.includes(themeName)
      ? LONGEST_INPUTS
      : [...LONGEST_INPUTS, ...TALLEST_INPUTS];
    inputNames.forEach((inputName) => {
      _assertFramesApart({ frames: FRAMES, inputName, themeName });
    });
  });
});

["classic", "heavy-lines", "wildest-lines", "slow-and-wide"].forEach(
  (themeName) => {
    test(`${themeName}: nothing runs into another on any frame of a move`, () => {
      const frames = _getMovingFrames(themeName);
      (["changed", "vertical-dense"] as const).forEach((inputName) => {
        _assertFramesApart({ frames, inputName, themeName });
      });
    });
  },
);
