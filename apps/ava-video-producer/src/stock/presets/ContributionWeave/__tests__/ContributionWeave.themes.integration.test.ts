import assert from "node:assert/strict";
import test from "node:test";
import {
  makeStockTextExtremes,
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { drawStock } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { DEFAULT_INPUT, fixtures } from "../ContributionWeave.fixtures";
import { inputSchema } from "../ContributionWeave.schema";

const PRESET = "contribution-weave";
const ANTICIPATING = { easing: [0.25, -1, 0.75, 2] };
const THEMES = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  ...makeStockTextExtremes({ fontSizeSteps: [] }),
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

function _widths(markup: string): number[] {
  return [
    ...markup.matchAll(/data-weft-band="[^"]*"[^>]* width="([^"]*)"/gu),
  ].map(([, width]) => {
    return Number(width);
  });
}

test("every theme keeps the shuttle sequence forward and the result gated", () => {
  THEMES.forEach((extreme) => {
    const input = inputSchema.parse(fixtures[2].input);
    const source = makeVideoThemeSourceFromStockThemeExtreme({
      extreme,
      presetId: PRESET,
    });
    const draw = (frame: number) => {
      return drawStock({ preset: PRESET, input }, source, frame);
    };
    assert.doesNotMatch(draw(12), /NaN|Infinity/u, extreme.name);
    const width = [
      39, 40, 55, 63, 63.75, 64.25, 75, 87.75, 88.25, 108, 111,
    ].map((frame) => {
      return _widths(draw(frame));
    });
    assert.deepEqual(width[0], [0, 0, 0], extreme.name);
    assert.ok(width[1][0] > 0, extreme.name);
    assert.deepEqual(width.at(-1), [530, 530, 530], extreme.name);
    width.slice(1).forEach((row, index) => {
      assert.ok(
        row.every((item, band) => {
          return item >= width[index][band] && item <= 530;
        }),
        extreme.name,
      );
      assert.ok(
        row.every((item, band) => {
          return band === 0 || item === 0 || row[band - 1] === 530;
        }),
        extreme.name,
      );
    });
    assert.doesNotMatch(draw(111.75), /data-weave-result=/u);
    assert.match(draw(112), /data-weave-result=/u);
    assert.equal(draw(138), draw(149), extreme.name);
  });
});

function _classicCrossings(): string {
  const source = makeVideoThemeSourceFromStockThemeExtreme({
    extreme: THEMES[0],
    presetId: PRESET,
  });
  return drawStock(
    { preset: PRESET, input: inputSchema.parse(DEFAULT_INPUT) },
    source,
    150,
  );
}
test("the crossing edges have visible contrast and positive stroke width", () => {
  const markup = _classicCrossings();
  const edges = [
    ...markup.matchAll(
      /data-top-edges="[^"]*"><path[^>]* stroke="([^"]*)" stroke-width="([^"]*)"/gu,
    ),
  ];
  assert.equal(edges.length, 4);
  edges.forEach(([, color, width]) => {
    assert.equal(color, "#edf7f4");
    assert.ok(Number(width) > 0);
  });
});

test("each lower band has an actual cutout at the crossing", () => {
  const markup = _classicCrossings();
  assert.match(markup, /M376 212h48v56h-48Z/u);
  assert.match(markup, /M772 216h56v48h-56Z/u);
});
