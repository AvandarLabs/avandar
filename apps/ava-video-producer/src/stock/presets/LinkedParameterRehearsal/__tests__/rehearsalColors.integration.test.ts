import assert from "node:assert/strict";
import test from "node:test";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { getContrastOver } from "../../MobileClinicRelocation/clinicColors/getContrastOver";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { LinkedParameterRehearsal } from "../LinkedParameterRehearsal";
import { inputSchema, type Input } from "../LinkedParameterRehearsal.schema";
import { REHEARSAL_INPUTS } from "./rehearsalStage";
import { propEq } from "@avandar/utils";

const CLEAR = "#ffffff00";
const DARK = "#0b1219";
const PAPER = { ground: "#ffffff", surface: "#ffffff", text: "#101e28" };

/** Themes whose color for resting shapes is lost, by what it is lost on. */
const LOST_THEMES = [
  { name: "clear", color: { inactive: CLEAR }, grounds: [DARK] },
  { name: "nearly-clear", color: { inactive: "#ffffff20" }, grounds: [DARK] },
  { name: "like-the-ground", color: { inactive: DARK }, grounds: [DARK] },
  {
    name: "clear-on-paper",
    color: { ...PAPER, inactive: CLEAR },
    grounds: ["#ffffff"],
  },
  {
    name: "white-on-paper",
    color: { ...PAPER, inactive: "#ffffff", textMuted: "#ffffff" },
    grounds: ["#ffffff"],
  },
  {
    name: "every-quiet-color-clear",
    color: { inactive: CLEAR, textMuted: CLEAR, text: CLEAR },
    grounds: [DARK],
  },
  {
    name: "light-fill-over-dark-ground",
    color: { inactive: "#ffffff", textMuted: "#ffffff", groundFill: "#ffffff" },
    grounds: ["#ffffff"],
  },
  {
    name: "gradient-fill",
    color: {
      inactive: "#777777",
      textMuted: "#777777",
      groundFill: { from: "#000000", to: "#555555", deg: 90 },
    },
    grounds: ["#000000", "#555555"],
  },
];

const colorStage = makePresetStage<Input>({
  presetId: "linked-parameter-rehearsal",
  Preset: LinkedParameterRehearsal,
  inputSchema,
  themes: LOST_THEMES.map(({ name, color }) => {
    return makeClassicTheme({ name, semantic: { color } });
  }),
});

/** How the pointer and the ring of the output that never moves are painted. */
function _getFixedMark({
  frame,
  themeName,
}: Readonly<{ frame: number; themeName: string }>): {
  pointer: string;
  ring: string;
  ringOpacity: number;
} {
  const input = REHEARSAL_INPUTS.default;
  const { id } = input.outputs.find(propEq("multiplier", 0))!;
  const markup = colorStage.draw({ frame, input, themeName });
  const pointer = new RegExp(`<circle data-output-id="${id}"[^>]*>`).exec(
    markup,
  )?.[0];
  const ring = new RegExp(`data-baseline-id="${id}"[^>]*>.*?</g>`).exec(
    markup,
  )?.[0];
  assert.ok(pointer && ring, `${themeName} f${frame}`);
  return {
    pointer: / fill="([^"]*)"/.exec(pointer)![1],
    ring: / stroke="([^"]*)"/.exec(ring)![1],
    ringOpacity: SvgAttributes.getNumberFromMarkup({
      attributes: ring,
      name: "stroke-opacity",
    }),
  };
}

test("the output that never moves stays visible in any theme's colors", () => {
  LOST_THEMES.forEach(({ name, grounds }) => {
    [30, 60, 85, 93, 150].forEach((frame) => {
      const { pointer, ring, ringOpacity } = _getFixedMark({
        frame,
        themeName: name,
      });
      const where = `${name} f${frame}`;
      assert.equal(ring, pointer, where);
      assert.ok(ringOpacity >= 0.5, where);
      grounds.forEach((behind) => {
        const contrast = getContrastOver({ color: pointer, behind });
        assert.ok(contrast >= 3, `${where}: ${pointer} ${contrast}`);
      });
    });
  });
});

test("a theme's own color for resting shapes is kept where it can be seen", () => {
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      const { inactive } = colorStage.getTheme(themeName).semantic.color;
      assert.equal(_getFixedMark({ frame: 85, themeName }).pointer, inactive);
    },
  );
});
