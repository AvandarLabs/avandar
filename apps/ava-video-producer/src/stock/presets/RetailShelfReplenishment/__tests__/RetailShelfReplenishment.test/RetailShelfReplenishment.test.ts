import { RetailShelfReplenishmentTestState } from "./RetailShelfReplenishmentTestState";

const {
  render: _render,
  joinMarkedShapes: _joinMarkedShapes,
  getVisibleTexts: _getVisibleTexts,
  EXCLUDED_TEXT_FIELDS,
} = RetailShelfReplenishmentTestState;
import assert from "node:assert/strict";
import test from "node:test";
import { propGt } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { getStockRequestTextFitReport } from "../../../../../showcase/textFit/getStockRequestTextFitReport";
import { StockGraphic } from "../../../../../stock/StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../../../../../stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { RetailShelfReplenishment } from "../../RetailShelfReplenishment";
import { retailShelfReplenishmentContract } from "../../RetailShelfReplenishment.contract";
import {
  DEFAULT_INPUT,
  CHANGED_INPUT,
  fixtures,
  invalidInputs,
  DENSE_INPUT,
  MINIMUM_INPUT,
} from "../../RetailShelfReplenishment.fixtures";
import { inputSchema } from "../../RetailShelfReplenishment.schema";
import { readShelfFrame } from "../readShelfFrame";
import { assertEveryPhysicalUnitStaysInput as _assertEveryPhysicalUnitStaysInput } from "./assertEveryPhysicalUnitStaysInput";

test("closing shelf and basket conserve each authored product", () => {
  const markup = _render({ frame: 150 });
  DEFAULT_INPUT.goods.forEach((good) => {
    const units = [
      ...markup.matchAll(
        /<g data-good="([^"]*)" data-unit="[^"]*" data-owner="([^"]*)"/g,
      ),
    ].filter((match) => {
      return match[1] === good.id;
    });
    assert.equal(
      units.filter((match) => {
        return match[2] === "shelf";
      }).length,
      good.openingUnits + good.incomingUnits - good.selectedUnits,
    );
    assert.equal(
      units.filter((match) => {
        return match[2] === "basket";
      }).length,
      good.selectedUnits,
    );
  });
});

test("changed authored input emits its physical scene", () => {
  assert.notEqual(
    _joinMarkedShapes(
      renderToStaticMarkup(
        createElement(RetailShelfReplenishment, {
          frame: 150,
          input: CHANGED_INPUT,
          accent: "#9fefca",
          id: "test",
        }),
      ),
    ),
    "",
  );
});

test("changed zero-opening purchase leaves exactly zero stock and three basket units", () => {
  const markup = _render({ frame: 150, input: CHANGED_INPUT });
  assert.equal((markup.match(/data-owner="shelf"/g) ?? []).length, 0);
  assert.equal((markup.match(/data-owner="basket"/g) ?? []).length, 3);
});

test("every physical unit stays unique and handled units contact the active actor hand", () => {
  fixtures.forEach(({ input }) => {
    return _assertEveryPhysicalUnitStaysInput(input);
  });
});

test("retailer points and orders before a loaded carrier arrives, then shopper selects", () => {
  const pointing = _render({ frame: 24 });
  const ordering = _render({ frame: 34 });
  const loading = _render({ frame: 59 });
  const choosing = _render({ frame: 100 });
  assert.notEqual(
    pointing.match(/<path data-retailer-arm[^>]*>/)?.[0],
    ordering.match(/<path data-retailer-arm[^>]*>/)?.[0],
  );
  assert.match(ordering, /data-order-slip/);
  assert.match(loading, /data-owner="retailer-hand"/);
  assert.match(choosing, /data-owner="shopper-hand"/);
  assert.notEqual(
    _render({ frame: 40 }).match(/<g data-carrier[^>]*>/)?.[0],
    _render({ frame: 54 }).match(/<g data-carrier[^>]*>/)?.[0],
  );
  assert.doesNotMatch(
    _render({ frame: 150, input: CHANGED_INPUT }),
    /data-order-slip|data-quantity/,
  );
});

registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: retailShelfReplenishmentContract,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});

registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});

test("minimum empty identifiers and maximum accepted collections stay schema-valid", () => {
  assert.deepEqual(inputSchema.parse(MINIMUM_INPUT), MINIMUM_INPUT);
  assert.deepEqual(inputSchema.parse(DENSE_INPUT), DENSE_INPUT);
});

test("displayed quantity follows the actual shelf at every handoff frame", () => {
  fixtures
    .filter(({ input }) => {
      return input.showQuantityLabels;
    })
    .forEach(({ input }) => {
      return Array.from({ length: 180 }, (_, frame) => {
        return frame;
      }).forEach((frame) => {
        const markup = _render({ frame: frame, input: input });
        input.goods.forEach((good) => {
          const own = [
            ...markup.matchAll(
              /<g data-good="([^"]*)" data-unit="[^"]*" data-owner="([^"]*)"/g,
            ),
          ].filter((unit) => {
            return unit[1] === good.id && unit[2] === "shelf";
          }).length;
          const label = [
            ...markup.matchAll(
              /<text data-quantity="([^"]*)"[^>]*>([^<]*)<\/text>/g,
            ),
          ].find((candidate) => {
            return candidate[1] === good.id;
          });
          assert.ok(label);
          assert.equal(Number(label[2]), own);
        });
      });
    });
});

test("retailer points to the actual first incoming shelf gap", () => {
  fixtures.forEach(({ input }) => {
    const index = input.goods.findIndex(propGt("incomingUnits", 0));
    const numPlacesBefore = input.goods.slice(0, index).reduce((sum, good) => {
      return sum + good.openingUnits + good.incomingUnits;
    }, 0);
    const { retailer, slots } = readShelfFrame(
      _render({ frame: 24, input: input }),
    );
    // Places are drawn row by row, so the first empty one follows the units
    // that stand on the shelf already.
    const gap = slots[numPlacesBefore + input.goods[index].openingUnits];
    assert.deepEqual(retailer.hand, {
      x: gap.x + gap.width / 2 + 12,
      y: gap.y + gap.height / 2,
    });
  });
});

test("I1 retailer grips the emitted slip throughout its moving placement", () => {
  fixtures
    .filter(({ input }) => {
      return input.showOrderSlip;
    })
    .forEach(({ input }) => {
      Array.from({ length: 9 }, (_, offset) => {
        return 28 + offset;
      }).forEach((frame) => {
        const markup = _render({ frame: frame, input: input });
        const slip = markup.match(
          /data-order-slip[^>]*transform="translate\(([^ ]+) ([^)]+)\)"/,
        );
        const hand = markup.match(/<circle data-retailer-hand[^>]*>/);
        assert.ok(slip && hand);
        const handX = SvgAttributes.getNumberFromMarkup({
            attributes: hand[0],
            name: "cx",
          }),
          handY = SvgAttributes.getNumberFromMarkup({
            attributes: hand[0],
            name: "cy",
          });
        assert.ok(
          handX >= Number(slip[1]) && handX <= Number(slip[1]) + 72,
          `slip not held at frame ${frame}`,
        );
        assert.ok(
          handY >= Number(slip[2]) && handY <= Number(slip[2]) + 24,
          `slip not held vertically at frame ${frame}`,
        );
      });
    });
});

function _getFigtreeShelfSource(graphic: {
  data?: { lineHeight: number };
  secondary?: { size: string };
}) {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
  });
  return getScopedVideoThemeSource({
    outer: VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] }),
    inner: {
      patches: [{ other: { video: { semantic: { text: { graphic } } } } }],
    },
  });
}

function _renderThemedShelf({
  outerSource,
  input,
  frame,
}: Readonly<{
  outerSource: ReturnType<typeof _getFigtreeShelfSource>;
  input: Parameters<typeof _render>[0]["input"];
  frame: number;
}>): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: outerSource,
      element: "none",
      children: createElement(StockGraphic, {
        preset: "retail-shelf-replenishment",
        input,
        frame,
      }),
    }),
  );
}

test("a wrapped bottom shelf label beyond the canvas fails preflight and drawing", () => {
  const input = {
    ...DEFAULT_INPUT,
    goods: [
      ...DEFAULT_INPUT.goods.slice(0, 2),
      {
        id: "greens",
        label: "W".repeat(24),
        symbol: "vegetables" as const,
        openingUnits: 1,
        incomingUnits: 1,
        selectedUnits: 1,
      },
    ],
  };
  const request = { preset: "retail-shelf-replenishment", input } as const;
  const outerSource = _getFigtreeShelfSource({ data: { lineHeight: 10 } });
  const report = getRenderedTextFitReport({
    request,
    outerSource,
    frames: [150],
  });
  assert.ok(
    report.issues.some(({ slotId, reason }) => {
      return slotId === "goods.2.label" && reason === "height-overflow";
    }),
  );
  assert.throws(() => {
    return _renderThemedShelf({ outerSource, input, frame: 150 });
  }, /goods\.2\.label.*height-overflow/u);
});

test("curated shelf quantities admit only counts actually reached by ownership", () => {
  const input = {
    ...DEFAULT_INPUT,
    goods: [
      {
        ...DEFAULT_INPUT.goods[0],
        openingUnits: 4,
        incomingUnits: 1,
        selectedUnits: 1,
      },
    ],
    showQuantityLabels: true,
  };
  const request = { preset: "retail-shelf-replenishment", input } as const;
  const outerSource = _getFigtreeShelfSource({ secondary: { size: "450" } });
  const transitions = [
    [0, 4],
    [55, 4],
    [56, 5],
    [91, 5],
    [92, 4],
    [150, 4],
  ];
  const report = getRenderedTextFitReport({
    request,
    outerSource,
    frames: transitions.map(([frame]) => {
      return frame;
    }),
  });
  assert.deepEqual(report.issues, []);
  transitions.forEach(([frame, count]) => {
    const markup = _renderThemedShelf({ outerSource, input, frame });
    const label = markup.match(/<text\b[^>]*data-quantity="[^"]*"[^>]*>/u)?.[0];
    assert.ok(label);
    assert.ok(label.includes(`aria-label="${count}"`));
    assert.equal((markup.match(/data-owner="shelf"/gu) ?? []).length, count);
  });
});

test("Classic Retail admits and paints unbounded native shelf quantities", () => {
  const request = {
    preset: "retail-shelf-replenishment",
    input: DEFAULT_INPUT,
  } as const;
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
    patches: [
      {
        other: {
          video: {
            semantic: { text: { graphic: { secondary: { size: "2000" } } } },
          },
        },
      },
    ],
  });
  const outerSource = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [request.preset],
  });
  const markup = _renderThemedShelf({
    outerSource,
    input: DEFAULT_INPUT,
    frame: 150,
  });
  assert.match(
    markup,
    /<text data-quantity="grain" x="524" y="158" text-anchor="end" font-size="2000"[^>]*>2<\/text>/u,
  );
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
});
