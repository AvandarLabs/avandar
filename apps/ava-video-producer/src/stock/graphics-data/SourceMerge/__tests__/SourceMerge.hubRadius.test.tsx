import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getHookedLayerIndices,
  getPaintLayersFromMarkup,
  getVisibleShare,
  isBoxCrossedByStroke,
  type PaintLayer,
} from "./paintLayers";
import { renderSourceMerge } from "./sourceMergeMarkup";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";

const CANVAS_WIDTH = 960;
const HUB = { x: 508, y: 323 };
/** From the hub's center to the end of its glyph's stem. */
const GLYPH_REACH = 23;
/** The least bare canvas the output crosses to its destination. */
const SHORTEST_RUN = 40;
const TOLERANCE = 0.01;
/** The whole range a theme may name, 0 to 400, closest around Classic's 39. */
const RADII = [0, 12, 25, 39, 50, 60, 80, 112.5, 211, 300, 400];
/** The whole range a theme may name, 0 to 300. */
const MARGINS = [0, 40, 64, 96, 120, 138, 211, 300];
/** Margins that leave both lines their run beside any hub. */
const HONORED_MARGINS = [40, 64, 96];
const LINES = ["classic", "thickest"] as const;

type Size = {
  radius: number;
  margin: number;
  lines: (typeof LINES)[number];
};

function _makeExtreme({
  radius,
  margin,
  lines,
}: Readonly<Size>): StockThemeExtreme {
  const isThickest = lines === "thickest";
  const widths = {
    mergeStrokeWidth: 12,
    outEdgeWidth: 12,
    glyphWidth: 12,
    chipStrokeWidth: 12,
    slotStrokeWidth: 12,
  };
  const stroke = { hairline: 12, outline: 12, default: 12, scale: 3 };
  return {
    name: `radius ${radius}, margin ${margin}, ${lines} lines`,
    themeId: "classic",
    patches: [
      {
        components: {
          SourceMerge: {
            defaultProps: {
              mergeRadius: radius,
              ...(isThickest ? widths : {}),
            },
          },
        },
      },
      {
        other: {
          video: {
            semantic: {
              layout: { graphic: { margin } },
              ...(isThickest ? { stroke } : {}),
            },
          },
        },
      },
    ],
  };
}

const SIZES: ReadonlyArray<Readonly<Size>> = LINES.flatMap((lines) => {
  return RADII.flatMap((radius) => {
    return MARGINS.map((margin) => {
      return { radius, margin, lines };
    });
  });
});

function _draw({ size, frame }: Readonly<{ size: Size; frame: number }>): {
  markup: string;
  layers: PaintLayer[];
} {
  const markup = renderSourceMerge({ frame, extreme: _makeExtreme(size) });
  return { markup, layers: getPaintLayersFromMarkup(markup) };
}

function _getXs(layer: Readonly<PaintLayer>): number[] {
  return layer.outlines.flatMap(({ points }) => {
    return points.map(({ x }) => {
      return x;
    });
  });
}

/** Left and right edge of a shape, half its outline included. */
function _getPaintedSides(layer: Readonly<PaintLayer>): [number, number] {
  const xs = _getXs(layer);
  return [
    Math.min(...xs) - layer.strokeWidth / 2,
    Math.max(...xs) + layer.strokeWidth / 2,
  ];
}

/** The hub's disc and, painted right after it, its glyph. */
function _getHub(layers: readonly PaintLayer[]): {
  radius: number;
  rim: number;
  glyph: number;
} {
  const index = layers.findIndex(({ fill, outlines }) => {
    const [{ points }] = outlines;
    const radius = points[0].x - HUB.x;
    return (
      fill !== undefined &&
      points.length > 4 &&
      points.every(({ x, y }) => {
        return Math.abs(Math.hypot(x - HUB.x, y - HUB.y) - radius) < TOLERANCE;
      })
    );
  });
  assert.ok(index >= 0, "the hub is drawn");
  return {
    radius: layers[index].outlines[0].points[0].x - HUB.x,
    rim: layers[index].strokeWidth,
    glyph: layers[index + 1].strokeWidth,
  };
}

function _getFirstLayer({
  layers,
  hook,
}: Readonly<{ layers: readonly PaintLayer[]; hook: string }>): PaintLayer {
  const [index] = getHookedLayerIndices({ layers, hook });
  assert.ok(index !== undefined, `${hook} is drawn`);
  return layers[index];
}

/** The outline of one card, which follows any line of its group. */
function _getCard({
  layers,
  hook,
  width,
}: Readonly<{
  layers: readonly PaintLayer[];
  hook: string;
  width: number;
}>): PaintLayer {
  const card = getHookedLayerIndices({ layers, hook })
    .map((index) => {
      return layers[index];
    })
    .find((layer) => {
      const xs = _getXs(layer);
      return Math.abs(Math.max(...xs) - Math.min(...xs) - width) < TOLERANCE;
    });
  assert.ok(card, `the card of ${hook} is drawn`);
  return card;
}

test("the output travels right to its destination for every hub radius and margin", () => {
  SIZES.forEach((size) => {
    const { name } = _makeExtreme(size);
    const tips = [90, 90.25, 99.5, 108].map((frame) => {
      const { layers } = _draw({ size, frame });
      const { radius, rim } = _getHub(layers);
      const xs = _getXs(
        _getFirstLayer({ layers, hook: "data-merge-output-front" }),
      );
      assert.ok(
        Math.abs(xs[0] - (HUB.x + radius + rim / 2)) <= TOLERANCE,
        `${name} f${frame}: output starts at ${xs[0]}, off the hub's edge`,
      );
      return xs[xs.length - 1];
    });
    tips.slice(1).forEach((tip, index) => {
      assert.ok(tip > tips[index], `${name}: the output's tip runs ${tips}`);
    });
    const { layers } = _draw({ size, frame: 108 });
    const { radius, rim } = _getHub(layers);
    const run = tips[tips.length - 1] - (HUB.x + radius + rim / 2);
    assert.ok(
      run >= SHORTEST_RUN - TOLERANCE,
      `${name}: the output crosses ${run} units`,
    );
  });
});

test("both cards keep their whole outline on the canvas for every hub radius and margin", () => {
  SIZES.forEach((size) => {
    const { name } = _makeExtreme(size);
    const { layers } = _draw({ size, frame: 150 });
    const source = _getCard({ layers, hook: "data-merge-source", width: 226 });
    const destination = _getCard({
      layers,
      hook: "data-merge-destination",
      width: 234,
    });
    const [left] = _getPaintedSides(source);
    const [, right] = _getPaintedSides(destination);
    assert.ok(
      left >= -TOLERANCE,
      `${name}: a source card's border reaches x${left}`,
    );
    assert.ok(
      right <= CANVAS_WIDTH + TOLERANCE,
      `${name}: the destination's border reaches x${right}`,
    );
    if (HONORED_MARGINS.includes(size.margin)) {
      assert.deepEqual(
        [
          Math.min(..._getXs(source)),
          CANVAS_WIDTH - Math.max(..._getXs(destination)),
        ],
        [size.margin, size.margin],
        `${name}: both cards keep the margin the theme names`,
      );
    }
  });
});

test("the hub stays between its glyph and its label, with every port in sight, for every radius and margin", () => {
  SIZES.forEach((size) => {
    const { name } = _makeExtreme(size);
    const { markup, layers } = _draw({ size, frame: 84 });
    const { radius, rim, glyph } = _getHub(layers);
    assert.ok(
      GLYPH_REACH + glyph / 2 < radius - rim / 2,
      `${name}: a hub of ${radius} cuts its glyph`,
    );
    const label = getDrawnStockPaintFromMarkup(markup).texts.find(
      ({ text }) => {
        return text === "MERGE";
      },
    );
    assert.ok(label, `${name}: the hub's label is drawn`);
    const crossing = layers.find((layer) => {
      return isBoxCrossedByStroke({ layer, box: label });
    });
    assert.equal(
      crossing,
      undefined,
      `${name}: a line crosses the hub's label`,
    );
    const ports = getHookedLayerIndices({
      layers,
      hook: `data-merge-arrived="`,
    });
    assert.equal(ports.length, 3);
    ports.forEach((index) => {
      const share = getVisibleShare({ layers, index });
      assert.ok(share >= 0.95, `${name}: ${share} of a port shows`);
    });
  });
});

test("a hub radius with room around it is drawn as the theme names it", () => {
  [30, 39, 45].forEach((radius) => {
    const { layers } = _draw({
      size: { radius, margin: 64, lines: "classic" },
      frame: 84,
    });
    assert.equal(_getHub(layers).radius, radius);
  });
});
