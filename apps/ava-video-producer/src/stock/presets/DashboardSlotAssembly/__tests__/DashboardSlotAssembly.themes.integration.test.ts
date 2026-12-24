import assert from "node:assert/strict";
import test from "node:test";
import {
  makeStockTextExtremes,
  makeVideoThemeSourceFromStockThemeExtreme,
  STOCK_THEME_EXTREMES,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { getHandDrawnInkFromMarkup } from "../../../primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
import { drawStock } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { DEFAULT_INPUT, fixtures } from "../DashboardSlotAssembly.fixtures";
import { inputSchema } from "../DashboardSlotAssembly.schema";
import {
  _getPanelMarkupFromId,
  _getRectFromPanel,
  _render,
} from "./DashboardSlotAssemblyTestHelpers";

const PRESET = "dashboard-slot-assembly";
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

function _draw({
  extreme,
  frame,
  input,
}: Readonly<{
  extreme: (typeof THEMES)[number];
  frame: number;
  input: typeof DEFAULT_INPUT;
}>): string {
  const source = makeVideoThemeSourceFromStockThemeExtreme({
    extreme,
    presetId: PRESET,
  });
  return drawStock({ preset: PRESET, input }, source, frame);
}

test("the dense dashboard admits tracked text at compact and settled poses", () => {
  const input = inputSchema.parse(fixtures[2].input);
  [
    { themeId: "inter-studio", letterSpacing: 0.06 },
    { themeId: "inter-studio", letterSpacing: 0.08 },
    { themeId: "figtree-studio", letterSpacing: 0.08 },
  ].forEach(({ themeId, letterSpacing }) => {
    const extreme = {
      name: themeId,
      themeId,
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
    [12, 36, 72, 150].forEach((frame) => {
      const markup = _draw({ extreme, frame, input });
      assert.equal((markup.match(/data-widget-line=/gu) ?? []).length, 10);
    });
  });
});

test("every theme settles inside the board and keeps the scope and guide cues", () => {
  THEMES.forEach((extreme) => {
    const input = inputSchema.parse(DEFAULT_INPUT);
    const at = (frame: number) => {
      return _draw({ extreme, frame, input });
    };
    assert.ok(!at(43.75).includes(input.scopeLabel), extreme.name);
    assert.ok(at(44).includes(input.scopeLabel), extreme.name);
    assert.match(at(116.75), /data-alignment-guides=/u);
    assert.doesNotMatch(at(117), /data-alignment-guides=/u);
    assert.doesNotMatch(at(12), /NaN|Infinity/u);
    assert.equal(at(138), at(149), extreme.name);
  });
});

test("only the featured panel has a painted accent at contact", () => {
  const input = inputSchema.parse(DEFAULT_INPUT);
  const accent = "#9fefca";
  const outlines = (frame: number) => {
    return input.widgets.map(({ id }) => {
      const markup = _getPanelMarkupFromId({
        markup: _render({ input, frame }),
        id,
      });
      const outline = markup.match(
        /<rect[^>]*fill="none"[^>]*stroke="([^"]+)"[^>]*stroke-width="([^"]+)"/u,
      );
      assert.ok(outline);
      assert.ok(Number(outline[2]) > 0);
      return outline[1];
    });
  };
  assert.ok(
    outlines(71.75).every((stroke) => {
      return stroke !== accent;
    }),
  );
  assert.deepEqual(
    outlines(72).map((stroke) => {
      return stroke === accent;
    }),
    input.widgets.map(({ id }) => {
      return id === input.featuredWidgetId;
    }),
  );
});

type Edges = { left: number; top: number; right: number; bottom: number };

function _plainOutline(markup: string): Edges {
  const attributes = markup.match(
    /<rect[^>]*fill="none"[^>]*stroke-width="[^"]*"[^>]*>/u,
  )?.[0];
  assert.ok(attributes, "panel has a painted outline");
  const attr = (name: string) => {
    return SvgAttributes.getNumberFromMarkup({ attributes, name });
  };
  const reach = attr("stroke-width") / 2;
  return {
    left: attr("x") - reach,
    top: attr("y") - reach,
    right: attr("x") + attr("width") + reach,
    bottom: attr("y") + attr("height") + reach,
  };
}

function _paintedPanel({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>): Edges {
  const { x, y, width, height } = _getRectFromPanel({ markup, id });
  const panel = _getPanelMarkupFromId({ markup, id });
  const rough = getHandDrawnInkFromMarkup(panel);
  const outlines = rough.length ? rough : [_plainOutline(panel)];
  return {
    left: Math.min(
      x,
      ...outlines.map((outline) => {
        return outline.left;
      }),
    ),
    top: Math.min(
      y,
      ...outlines.map((outline) => {
        return outline.top;
      }),
    ),
    right: Math.max(
      x + width,
      ...outlines.map((outline) => {
        return outline.right;
      }),
    ),
    bottom: Math.max(
      y + height,
      ...outlines.map((outline) => {
        return outline.bottom;
      }),
    ),
  };
}

test("stroke-inclusive panels stay inside the board with eight units of clearance", () => {
  THEMES.forEach((extreme) => {
    (["feature-left", "feature-top"] as const).forEach((layout) => {
      const input = inputSchema.parse({ ...fixtures[2].input, layout });
      const at = (frame: number) => {
        return _draw({ extreme, frame, input });
      };
      [12, 55.25, 72, 82.25, 105, 149].forEach((frame) => {
        const markup = at(frame);
        const panels = input.widgets.map(({ id }) => {
          return _paintedPanel({ markup, id });
        });
        panels.forEach((panel, index) => {
          assert.ok(
            panel.left >= 16 &&
              panel.top >= 120 &&
              panel.right <= 944 &&
              panel.bottom <= 588,
            extreme.name,
          );
          panels.slice(index + 1).forEach((other) => {
            const distance = Math.max(
              other.left - panel.right,
              panel.left - other.right,
              other.top - panel.bottom,
              panel.top - other.bottom,
            );
            assert.ok(
              distance >= 7.99,
              `${extreme.name}, ${layout}, f${frame}: ${distance}`,
            );
          });
        });
      });
    });
  });
});
