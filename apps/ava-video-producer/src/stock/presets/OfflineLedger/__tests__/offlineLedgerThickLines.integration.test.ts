import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getColorAtPoint,
  getColorDistance,
  getHookedLayerIndices,
  getPaintLayersFromMarkup,
  getVisibleShare,
  isBoxCrossedByStroke,
  type PaintLayer,
} from "../../../graphics-data/SourceMerge/__tests__/paintLayers";
import { DEFAULT_INPUT, fixtures } from "../OfflineLedger.fixtures";
import { renderLedger } from "./ledgerMarkup";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { Input } from "../OfflineLedger.schema";

/** The stroke roles this preset reads. */
const STROKES = ["default", "emphasis"] as const;
const CASINGS = ["tablet", "laptop", "notebook"] as const;
const CLASSIC: StockThemeExtreme = {
  name: "classic",
  themeId: "classic",
  patches: [],
};
const DENSE = fixtures.find(propEq("id", "dense"))!.input;

/** Classic at the heaviest line weight, with some widths at their most. */
function _makeThickExtreme({
  name,
  strokes,
}: Readonly<{
  name: string;
  strokes: readonly string[];
}>): StockThemeExtreme {
  const stroke = Object.fromEntries(
    strokes.map((role) => {
      return [role, 12];
    }),
  );
  return {
    name,
    themeId: "classic",
    patches: [
      { other: { video: { semantic: { stroke: { ...stroke, scale: 3 } } } } },
    ],
  };
}

const THICK_EXTREMES = [
  _makeThickExtreme({ name: "scale-3", strokes: [] }),
  ...STROKES.map((role) => {
    return _makeThickExtreme({ name: role, strokes: [role] });
  }),
  _makeThickExtreme({ name: "every-width", strokes: STROKES }),
];

function _drawLayers(
  options: Readonly<{
    frame: number;
    extreme: StockThemeExtreme;
    input?: Input;
  }>,
): PaintLayer[] {
  return getPaintLayersFromMarkup(renderLedger(options));
}

/** Points along the casing's bottom edge and the drawer's lip. */
const EDGE_POINTS = Array.from({ length: 28 }, (_, step) => {
  return 205 + step * 20.3;
}).flatMap((x) => {
  return [
    { x, y: 430 },
    { x, y: 494 },
  ];
});

test("the drawer emphasis leaves the casing's bottom edge and the drawer's lip on top", () => {
  THICK_EXTREMES.forEach((extreme) => {
    CASINGS.forEach((deviceShape) => {
      const input = { ...DEFAULT_INPUT, deviceShape };
      const quiet = _drawLayers({ frame: 111, extreme, input });
      [112, 115.5, 116, 119.75].forEach((frame) => {
        const layers = _drawLayers({ frame, extreme, input });
        EDGE_POINTS.forEach((point) => {
          assert.deepEqual(
            getColorAtPoint({ layers, point }),
            getColorAtPoint({ layers: quiet, point }),
            `${extreme.name} ${deviceShape} f${frame}: covered at ${point.x},${point.y}`,
          );
        });
      });
    });
  });
});

test("the drawer emphasis shows as an outline of its own inside the thickest casing", () => {
  THICK_EXTREMES.forEach((extreme) => {
    const layers = _drawLayers({ frame: 115.5, extreme });
    const [emphasis] = getHookedLayerIndices({
      layers,
      hook: "data-ledger-emphasis",
    });
    const reach = 482 + layers[emphasis].strokeWidth / 2;
    const [casing] = getHookedLayerIndices({ layers, hook: "data-casing" });
    const casingInside = 494 - layers[casing].strokeWidth / 2;
    assert.ok(
      reach < casingInside,
      `${extreme.name}: emphasis reaches ${reach}, casing from ${casingInside}`,
    );
    const difference = getColorDistance({
      first: getColorAtPoint({ layers, point: { x: 480, y: 482.5 } }),
      second: getColorAtPoint({ layers, point: { x: 480, y: casingInside } }),
    });
    assert.ok(difference > 12, `${extreme.name}: emphasis stands out`);
  });
});

test("every mark keeps at least half of its Classic visibility in the thickest lines", () => {
  [DENSE, { ...DENSE, showLabels: false }].forEach((input, inputIndex) => {
    [31, 50, 55, 115.5, 150].forEach((frame) => {
      const classic = _drawLayers({ frame, extreme: CLASSIC, input });
      const classicShares = classic.map((_, index) => {
        return getVisibleShare({ layers: classic, index });
      });
      THICK_EXTREMES.forEach((extreme) => {
        const layers = _drawLayers({ frame, extreme, input });
        assert.equal(layers.length, classic.length);
        layers.forEach((layer, index) => {
          const share = getVisibleShare({ layers, index });
          assert.ok(
            share >= classicShares[index] / 2,
            `${extreme.name} input ${inputIndex} f${frame}, shape ${index} ${layer.hooks}: ${share} shows, ${classicShares[index]} on Classic`,
          );
        });
      });
    });
  });
});

test("no thick outline runs through a line of text", () => {
  CASINGS.forEach((deviceShape) => {
    const input = { ...DENSE, deviceShape };
    THICK_EXTREMES.forEach((extreme) => {
      const markup = renderLedger({ frame: 150, extreme, input });
      const layers = getPaintLayersFromMarkup(markup);
      const { texts } = getDrawnStockPaintFromMarkup(markup);
      assert.ok(texts.length >= 12, `${texts.length} texts`);
      texts.forEach(({ label, ...box }) => {
        const crossing = layers.find((layer) => {
          return isBoxCrossedByStroke({ layer, box });
        });
        assert.equal(
          crossing?.hooks,
          undefined,
          `${extreme.name} ${deviceShape}: a line crosses "${label}"`,
        );
      });
    });
  });
});
