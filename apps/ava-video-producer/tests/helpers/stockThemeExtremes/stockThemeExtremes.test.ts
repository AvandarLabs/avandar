import assert from "node:assert/strict";
import test from "node:test";
import { getResolvedTokenValue } from "../../../src/videoTheme/getResolvedTokenValue";
import { makeResolvedVideoThemeFromSource } from "../../../src/videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import {
  makeStockTextExtremes,
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
  type StockThemeExtreme,
} from "./stockThemeExtremes";

const ROUGH = { roughness: 3, bowing: 1, seed: 17, randomness: 3 };
const WILDEST = { roughness: 3, bowing: 10, seed: 5, randomness: 10 };
const REVERSING = [0.25, 2, 0.75, -1];
const OVERSHOOTING = [0.34, 1.56, 0.64, 1];

/** The tokens each extreme changes, and what a preset must read for them. */
const EXPECTED_TOKENS: Record<string, Record<string, unknown>> = {
  "heavy-lines": { "stroke.scale": 3 },
  "rough-lines": { "sketch.shape": ROUGH, "sketch.box": ROUGH },
  "wildest-lines": {
    "sketch.shape": WILDEST,
    "sketch.box": WILDEST,
    "stroke.scale": 3,
  },
  "slow-tempo": { "motion.tempo": 0.8 },
  "fast-tempo": { "motion.tempo": 1.5 },
  "together-stagger": { "motion.staggerScale": 0 },
  "loose-stagger": { "motion.staggerScale": 2 },
  "wide-stagger": { "motion.staggerScale": 3 },
  "reversing-travel": { "motion.travel.easing": REVERSING },
  "overshooting-travel": { "motion.travel.easing": OVERSHOOTING },
  "reversing-entrance": { "motion.entrance.easing": REVERSING },
  "overshooting-entrance": { "motion.entrance.easing": OVERSHOOTING },
  "reversing-depart": { "motion.depart.easing": REVERSING },
  "overshooting-depart": { "motion.depart.easing": OVERSHOOTING },
  "loop-fade-12": { "motion.loopFade.graphic": 12 },
  "loop-fade-30": { "motion.loopFade.graphic": 30 },
  "data-line-height-0.8": { "text.graphic.data.lineHeight": 0.8 },
  "data-line-height-2.4": { "text.graphic.data.lineHeight": 2.4 },
  "data-line-height-3.5": { "text.graphic.data.lineHeight": 3.5 },
  "font-step-28-at-36": { "fontSizes.28": "36px" },
  "font-step-28-at-40": { "fontSizes.28": "40px" },
  "font-step-28-at-96": { "fontSizes.28": "96px" },
  "label-line-height-0.8": { "text.graphic.label.lineHeight": 0.8 },
  "label-line-height-2.4": { "text.graphic.label.lineHeight": 2.4 },
  "label-line-height-3.5": { "text.graphic.label.lineHeight": 3.5 },
};

const ROWS: readonly StockThemeExtreme[] = [
  ...STOCK_THEME_EXTREMES,
  ...makeStockTextExtremes({ fontSizeSteps: ["28"], textRoles: ["label"] }),
];

test("the table holds every extreme once, under its own name", () => {
  assert.deepEqual(
    ROWS.map(({ name }) => {
      return name;
    }),
    Object.keys(EXPECTED_TOKENS),
  );
});

ROWS.forEach((extreme) => {
  test(`a preset under ${extreme.name} reads the extreme values`, () => {
    const theme = makeResolvedVideoThemeFromSource(
      makeVideoThemeSourceFromStockThemeExtreme({
        extreme,
        presetId: "vaccination-session-balance",
      }),
    );
    const expected = EXPECTED_TOKENS[extreme.name];
    assert.ok(expected, `${extreme.name} has no expected tokens`);
    assert.deepEqual(
      Object.fromEntries(
        Object.keys(expected).map((path) => {
          return [path, getResolvedTokenValue({ theme, path })];
        }),
      ),
      expected,
    );
  });
});

test("the type-check refuses a type step or text role no theme has", () => {
  // The producer's type-check is what fails here: each marked line must be a
  // type error. At run time either row would quietly draw plain Classic.
  makeStockTextExtremes({
    // @ts-expect-error Classic has no step 82.
    fontSizeSteps: ["82"],
    // @ts-expect-error No text role is spelled this way.
    textRoles: ["lable"],
  });
});
