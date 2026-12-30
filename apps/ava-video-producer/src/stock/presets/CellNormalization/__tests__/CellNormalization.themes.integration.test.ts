import assert from "node:assert/strict";
import test from "node:test";
import {
  makeStockTextExtremes,
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { drawStock } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { DEFAULT_INPUT, fixtures } from "../CellNormalization.fixtures";
import { inputSchema } from "../CellNormalization.schema";

const PRESET = "cell-normalization";
const ANTICIPATING = { easing: [0.25, -1, 0.75, 2] };
const THEMES = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  ...makeStockTextExtremes({ fontSizeSteps: ["xs"], textRoles: ["value"] }),
  ...[-0.1, 0.08].map((letterSpacing) => {
    return {
      name: `letter spacing ${letterSpacing}`,
      themeId: "classic",
      patches: [
        {
          other: {
            video: {
              semantic: { text: { graphic: { data: { letterSpacing } } } },
            },
          },
        },
      ],
    };
  }),
  {
    name: "heaviest lines",
    themeId: "classic",
    patches: [
      { other: { video: { semantic: { stroke: { default: 12, scale: 3 } } } } },
    ],
  },
  {
    name: "anticipating",
    themeId: "classic",
    patches: [
      {
        other: {
          video: {
            semantic: {
              motion: {
                travel: ANTICIPATING,
                entrance: ANTICIPATING,
                depart: ANTICIPATING,
                reveal: { ...ANTICIPATING, duration: 60 },
              },
            },
          },
        },
      },
    ],
  },
  {
    name: "zero tempo and stagger",
    themeId: "classic",
    patches: [
      {
        other: {
          video: { semantic: { motion: { tempo: 0, staggerScale: 0 } } },
        },
      },
    ],
  },
];

function _opacities(markup: string): number[] {
  return [
    ...markup.matchAll(/data-cleanup-row="[^"]*"[^>]* opacity="([^"]*)"/gu),
  ].map(([, opacity]) => {
    return Number(opacity);
  });
}

test("theme entrance and the edit cues resolve before the held values", () => {
  THEMES.forEach((extreme) => {
    const input = inputSchema.parse(DEFAULT_INPUT);
    const source = makeVideoThemeSourceFromStockThemeExtreme({
      extreme,
      presetId: PRESET,
    });
    const at = (frame: number) => {
      return drawStock({ preset: PRESET, input }, source, frame);
    };
    assert.deepEqual(_opacities(at(43)), [1, 1, 1], extreme.name);
    if (extreme.name === "together-stagger") {
      const opacity = _opacities(at(15));
      assert.deepEqual(opacity, [opacity[0], opacity[0], opacity[0]]);
    }
    assert.doesNotMatch(at(43.75), /data-retained-literal=/u);
    assert.match(at(44), /data-retained-literal=/u);
    assert.match(
      at(59.75),
      /data-cleanup-label="original" data-label-placement="primary"/u,
    );
    assert.match(
      at(60),
      /data-cleanup-label="result" data-label-placement="primary"/u,
    );
    assert.doesNotMatch(at(60.75), /data-change-mark=/u);
    assert.match(at(61), /data-change-mark=/u);
    assert.doesNotMatch(at(107), /data-change-mark=/u);
    assert.equal(at(138), at(149), extreme.name);
  });
});

test("Classic marks the full advances of the changed letters", () => {
  const input = inputSchema.parse(fixtures[0].input);
  const source = makeVideoThemeSourceFromStockThemeExtreme({
    extreme: THEMES[0],
    presetId: PRESET,
  });
  const request = { preset: PRESET, input } as const;
  const markup = drawStock(request, source, 84);
  const mark = markup.match(/data-change-mark="range"[^>]*>(.*?)<\/g>/u)?.[1];
  assert.ok(mark);
  const boxes = [...mark.matchAll(/<rect x="([^"]*)"[^>]* width="([^"]*)"/gu)];
  assert.equal(boxes.length, 2);
  [
    [88, 7.79],
    [115.23, 7.79],
  ].forEach(([left, width], index) => {
    assert.ok(Math.abs(Number(boxes[index][1]) - left) < 0.1);
    assert.ok(Math.abs(Number(boxes[index][2]) - width) < 0.1);
  });
  assert.match(
    markup,
    /<text[^>]*style="[^"]*font-kerning:none[^"]*"[^>]*aria-label="bay b"|<text[^>]*aria-label="bay b"[^>]*style="[^"]*font-kerning:none/u,
  );
});
