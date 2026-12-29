import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  sourceMergeChangedInput,
  sourceMergeDefaultInput,
} from "../../../presets/SourceMerge/SourceMerge.fixtures";
import {
  getColorAtPoint,
  getHookedLayerIndices,
  getPaintLayersFromMarkup,
  getVisibleShare,
  type PaintLayer,
} from "./paintLayers";
import { renderSourceMerge } from "./sourceMergeMarkup";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { SourceMergeInput } from "../../../presets/SourceMerge/SourceMerge.schema";

/**
 * What a shape shows on Classic, at least, to be held to it. Below this it is
 * the faint line under a source's bright front, which is meant to be covered.
 */
const LEAST_SHARE = 0.15;
/** A paint fainter than this is a wash, such as a dot's halo, and no mark. */
const LEAST_ALPHA = 0.15;
const HUB = { x: 508, y: 323 };
/** Classic's own hub radius, which no width moves. */
const HUB_RADIUS = 39;
const CLASSIC: StockThemeExtreme = {
  name: "classic",
  themeId: "classic",
  patches: [],
};
/** The stroke roles this preset reads, on its own or through a component. */
const STROKES = ["hairline", "outline", "default"] as const;
const MERGE_WIDTHS = {
  mergeStrokeWidth: 12,
  outEdgeWidth: 12,
  glyphWidth: 12,
  chipStrokeWidth: 12,
  slotStrokeWidth: 12,
};

/** Classic at the heaviest line weight, with some widths at their most. */
function _makeThickExtreme({
  name,
  merge = {},
  strokes = [],
  margin,
}: Readonly<{
  name: string;
  merge?: Readonly<Record<string, number>>;
  strokes?: readonly string[];
  margin?: number;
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
      { components: { SourceMerge: { defaultProps: { ...merge } } } },
      {
        other: {
          video: {
            semantic: {
              stroke: { ...stroke, scale: 3 },
              ...(margin === undefined
                ? {}
                : { layout: { graphic: { margin } } }),
            },
          },
        },
      },
    ],
  };
}

/** The thickest rim, as solid as the trace that sets out from it. */
const OPAQUE_RIM = _makeThickExtreme({
  name: "opaque-rim",
  merge: { mergeStrokeWidth: 12, mergeStrokeAlpha: 1, outEdgeAlpha: 1 },
});
const THICK_EXTREMES = [
  _makeThickExtreme({ name: "scale-3" }),
  OPAQUE_RIM,
  ...Object.entries(MERGE_WIDTHS).map(([width, value]) => {
    return _makeThickExtreme({ name: width, merge: { [width]: value } });
  }),
  ...STROKES.map((role) => {
    return _makeThickExtreme({ name: role, strokes: [role] });
  }),
  _makeThickExtreme({
    name: "every-width",
    merge: MERGE_WIDTHS,
    strokes: STROKES,
  }),
];
const WIDE_MARGINS = [
  ...[138, 200, 282, 300].map((margin) => {
    return {
      name: `margin-${margin}`,
      themeId: "classic",
      patches: [
        {
          other: { video: { semantic: { layout: { graphic: { margin } } } } },
        },
      ],
    };
  }),
  _makeThickExtreme({
    name: "margin-282-every-width",
    merge: MERGE_WIDTHS,
    strokes: STROKES,
    margin: 282,
  }),
];

function _drawLayers({
  frame,
  extreme,
  input = sourceMergeChangedInput,
}: Readonly<{
  frame: number;
  extreme: StockThemeExtreme;
  input?: SourceMergeInput;
}>): PaintLayer[] {
  return getPaintLayersFromMarkup(renderSourceMerge({ frame, extreme, input }));
}

/** The least visible share among the shapes carrying one hook. */
function _getHookShare({
  layers,
  hook,
}: Readonly<{ layers: readonly PaintLayer[]; hook: string }>): number {
  const indices = getHookedLayerIndices({ layers, hook });
  assert.ok(indices.length > 0, `${hook} is drawn`);
  return Math.min(
    ...indices.map((index) => {
      return getVisibleShare({ layers, index });
    }),
  );
}

/** The hub's disc, by its place. The next shape painted is its glyph. */
function _getHubIndex(layers: readonly PaintLayer[]): number {
  const hub = layers.findIndex(({ fill, outlines }) => {
    return (
      fill !== undefined &&
      outlines[0].points.length > 4 &&
      outlines[0].points.every(({ x, y }) => {
        return Math.abs(Math.hypot(x - HUB.x, y - HUB.y) - HUB_RADIUS) < 0.01;
      })
    );
  });
  assert.ok(hub >= 0, "the hub is drawn");
  return hub;
}

function _getOutputEnds(layers: readonly PaintLayer[]): [number, number] {
  const [index] = getHookedLayerIndices({
    layers,
    hook: "data-merge-output-front",
  });
  const xs = layers[index].outlines.flatMap(({ points }) => {
    return points.map(prop("x"));
  });
  return [xs[0], xs[xs.length - 1]];
}

test("a theme without any line weight gives every line a width of 0", () => {
  const extreme: StockThemeExtreme = {
    name: "no-line-weight",
    themeId: "classic",
    patches: [{ other: { video: { semantic: { stroke: { scale: 0 } } } } }],
  };
  [38, 60, 100, 150].forEach((frame) => {
    const markup = renderSourceMerge({ frame, extreme });
    const widths = [...markup.matchAll(/ stroke-width="([^"]*)"/gu)].map(
      ([, width]) => {
        return width;
      },
    );
    assert.deepEqual([...new Set(widths)], ["0"], `f${frame}`);
  });
});

test("the packet-off output shows past an opaque rim from its launch frame", () => {
  [OPAQUE_RIM, ...THICK_EXTREMES].forEach((extreme) => {
    [90, 90.25, 91, 99.5].forEach((frame) => {
      const layers = _drawLayers({ frame, extreme });
      const share = _getHookShare({ layers, hook: "data-merge-output-front" });
      assert.ok(
        share >= 0.9,
        `${extreme.name} f${frame}: ${share} of the output shows`,
      );
      const [from, to] = _getOutputEnds(layers);
      assert.ok(
        to - from >= 6,
        `${extreme.name} f${frame}: output runs ${from} to ${to}`,
      );
    });
  });
});

test("a packet-off source line shows past its thickest card outline from f38", () => {
  THICK_EXTREMES.forEach((extreme) => {
    [38, 38.25, 40].forEach((frame) => {
      const layers = _drawLayers({ frame, extreme });
      const share = _getHookShare({ layers, hook: "data-merge-front" });
      // The rest is the round cap behind the line's start, under the outline.
      assert.ok(
        share >= 0.8,
        `${extreme.name} f${frame}: ${share} of the source line shows`,
      );
    });
  });
});

test("no card covers an arrived port under the widest margins, for every count", () => {
  WIDE_MARGINS.forEach((extreme) => {
    [1, 2, 3].forEach((count) => {
      const input = {
        ...sourceMergeChangedInput,
        sources: sourceMergeDefaultInput.sources.slice(0, count),
      };
      [62, 69, 76, 114, 150].forEach((frame) => {
        const layers = _drawLayers({ frame, extreme, input });
        const share = _getHookShare({ layers, hook: `data-merge-arrived="` });
        const [firstPort] = getHookedLayerIndices({
          layers,
          hook: "data-merge-arrived",
        });
        const lastSource = getHookedLayerIndices({
          layers,
          hook: "data-merge-source",
        }).at(-1)!;
        assert.ok(
          firstPort > lastSource,
          `${extreme.name}, ${count} sources, f${frame}: a source is painted over a port`,
        );
        assert.ok(
          share >= 0.95,
          `${extreme.name}, ${count} sources, f${frame}: ${share} of a port shows`,
        );
      });
    });
  });
});

test("the output travels right, from the hub's painted rim to the destination, under the widest margins", () => {
  WIDE_MARGINS.forEach((extreme) => {
    const tips = [90, 90.25, 95, 99.5, 107.75, 108].map((frame) => {
      const layers = _drawLayers({ frame, extreme });
      const hub = layers[_getHubIndex(layers)];
      const rim = HUB.x + HUB_RADIUS + hub.strokeWidth / 2;
      const [from, tip] = _getOutputEnds(layers);
      assert.ok(
        from >= rim - 0.01,
        `${extreme.name} f${frame}: output starts at ${from}, rim ${rim}`,
      );
      assert.ok(
        _getHookShare({ layers, hook: "data-merge-output-front" }) >= 0.9,
        `${extreme.name} f${frame}: the output shows`,
      );
      return tip;
    });
    tips.slice(1).forEach((tip, index) => {
      assert.ok(tip > tips[index], `${extreme.name}: tips ${tips}`);
    });
    const settled = _drawLayers({ frame: 150, extreme });
    const [card] = getHookedLayerIndices({
      layers: settled,
      hook: "data-merge-destination",
    });
    const cardLeft = settled[card].outlines[0].points[0].x;
    assert.ok(
      Math.abs(
        tips[tips.length - 1] - (cardLeft - settled[card].strokeWidth / 2),
      ) <= 0.01,
      `${extreme.name}: output ends at the painted edge of the card`,
    );
  });
});

test("every mark keeps at least half of its Classic visibility in the thickest lines", () => {
  [sourceMergeDefaultInput, sourceMergeChangedInput].forEach((input) => {
    [38, 61.75, 62.25, 84, 90, 107.75, 108.25, 150].forEach((frame) => {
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
            Math.max(layer.fill?.alpha ?? 0, layer.stroke?.alpha ?? 0) <
              LEAST_ALPHA ||
              classicShares[index] < LEAST_SHARE ||
              share >= classicShares[index] / 2,
            `${extreme.name} f${frame}, shape ${index} ${layer.hooks}: ${share} shows, ${classicShares[index]} on Classic`,
          );
        });
      });
    });
  });
});

test("a dot in the hub's own color still shows as it touches an opaque rim", () => {
  // Contact is where a dot overlaps its line and the rim at once, so less of
  // it stands out than anywhere else on its way.
  [68, 68.75].forEach((frame) => {
    const layers = _drawLayers({
      frame,
      extreme: OPAQUE_RIM,
      input: sourceMergeDefaultInput,
    });
    const dot = getHookedLayerIndices({
      layers,
      hook: `data-merge-dot="1"`,
    }).at(-1);
    assert.ok(dot !== undefined, `the dot is drawn at f${frame}`);
    const share = getVisibleShare({ layers, index: dot });
    assert.ok(share >= 0.15, `f${frame}: ${share} of the dot shows`);
  });
});

test("the merge glyph keeps clear of the thickest rim", () => {
  THICK_EXTREMES.forEach((extreme) => {
    const layers = _drawLayers({ frame: 60, extreme });
    const hub = layers[_getHubIndex(layers)];
    const glyph = layers[_getHubIndex(layers) + 1];
    // The glyph's stem starts 23 units over the hub's center.
    const reach = 23 + glyph.strokeWidth / 2;
    const rimInside = HUB_RADIUS - hub.strokeWidth / 2;
    assert.ok(
      reach < rimInside,
      `${extreme.name}: glyph reaches ${reach}, rim starts at ${rimInside}`,
    );
    const between = HUB.y - (reach + rimInside) / 2;
    assert.deepEqual(
      getColorAtPoint({ layers, point: { x: HUB.x, y: between } }),
      hub.fill?.color,
      `${extreme.name}: bare hub shows between the glyph and the rim`,
    );
  });
});
