import assert from "node:assert/strict";
import test from "node:test";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getColorAtPoint,
  getColorDistance,
  getPaintLayersFromMarkup,
} from "./paintLayers";
import { BUILT_IN_EXTREMES, renderSourceMerge } from "./sourceMergeMarkup";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";

/** The hub label's baseline on every built-in theme. */
const USUAL_BASELINE = 394;
/** The whole range a theme may name, with 12 and Classic's 39 in it. */
const RADII = [0, 12, 39, 60, 400];
/** Type sizes of the hub's label. Classic draws it at 15. */
const NOTE_SIZES = [10, 15, 24, 36, 40, 60, 96, 140];
/** The narrowest and widest a theme may name, and Classic's own. */
const MARGINS = [0, 64, 300];
const LINES = ["classic", "thickest"] as const;
/** The last dot passes the label, the hub confirms, and every card is there. */
const FRAMES = [72, 84, 150];
/** What the capitals of "MERGE" paint, as shares of the type size. */
const CAPITALS = { above: 0.73, below: 0.015 };
/** Two paints closer than this, summed over the channels, look the same. */
const LEAST_DIFFERENCE = 12;

type Setting = {
  radius: number;
  noteSize: number;
  margin: number;
  lines: (typeof LINES)[number];
  themeId: string;
};

function _makeExtreme({
  radius,
  noteSize,
  margin,
  lines,
  themeId,
}: Readonly<Setting>): StockThemeExtreme {
  const isThickest = lines === "thickest";
  const widths = { mergeStrokeWidth: 12, outEdgeWidth: 12, glyphWidth: 12 };
  const stroke = { hairline: 12, outline: 12, default: 12, scale: 3 };
  return {
    name: `${themeId}, radius ${radius}, note ${noteSize}px, margin ${margin}, ${lines} lines`,
    themeId,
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
              text: { graphic: { note: { size: `${noteSize}px` } } },
              ...(isThickest ? { stroke } : {}),
            },
          },
        },
      },
    ],
  };
}

const SETTINGS: ReadonlyArray<Readonly<Setting>> = [
  ...LINES.flatMap((lines) => {
    return MARGINS.flatMap((margin) => {
      return RADII.flatMap((radius) => {
        return NOTE_SIZES.map((noteSize) => {
          return { radius, noteSize, margin, lines, themeId: "classic" };
        });
      });
    });
  }),
  // The studio themes set the label in fonts with measured letters.
  ...["figtree-studio", "inter-studio"].flatMap((themeId) => {
    return RADII.flatMap((radius) => {
      return [15, 36, 60, 96].map((noteSize) => {
        return { radius, noteSize, margin: 64, lines: LINES[0], themeId };
      });
    });
  }),
];

function _getLabel(markup: string): { label: DrawnText; others: DrawnText[] } {
  const { texts } = getDrawnStockPaintFromMarkup(markup);
  const label = texts.find(({ text }) => {
    return text === "MERGE";
  });
  assert.ok(label, "the hub's label is drawn");
  return {
    label,
    others: texts.filter((text) => {
      return text !== label;
    }),
  };
}

/** The box around the label's capitals, without the room of other letters. */
function _getLetters(
  label: DrawnText,
): Pick<DrawnText, "left" | "right" | "top" | "bottom"> {
  return {
    left: label.left,
    right: label.right,
    top: label.y - CAPITALS.above * label.fontSize,
    bottom: label.y + CAPITALS.below * label.fontSize,
  };
}

/** What runs into the label's letters in one frame, if anything does. */
function _getClash(markup: string): string | undefined {
  const { label, others } = _getLabel(markup);
  const { left, right, top, bottom } = _getLetters(label);
  const layers = getPaintLayersFromMarkup(markup).filter(({ bounds }) => {
    return (
      bounds.left < right &&
      bounds.right > left &&
      bounds.top < bottom &&
      bounds.bottom > top
    );
  });
  const ground = layers[0].fill?.color;
  assert.ok(ground, "the ground is painted first");
  const columns = Math.ceil((right - left) / 3);
  const rows = Math.ceil((bottom - top) / 1.5);
  const covered = Array.from({ length: columns * rows }, (_, index) => {
    return {
      x: left + (((index % columns) + 0.5) / columns) * (right - left),
      y: top + ((Math.floor(index / columns) + 0.5) / rows) * (bottom - top),
    };
  }).find((point) => {
    const color = getColorAtPoint({ layers, point });
    return (
      getColorDistance({ first: color, second: ground }) > LEAST_DIFFERENCE
    );
  });
  const neighbor = others.find((other) => {
    return (
      other.left < right &&
      other.right > left &&
      other.top < bottom &&
      other.bottom > top
    );
  });
  return covered
    ? `paint at ${covered.x.toFixed(1)}, ${covered.y.toFixed(1)}`
    : neighbor && `the text "${neighbor.text}"`;
}

test("the hub's label stands on bare canvas for every hub radius and type size", () => {
  const clashes = SETTINGS.flatMap((setting) => {
    const extreme = _makeExtreme(setting);
    return FRAMES.flatMap((frame) => {
      const clash = _getClash(renderSourceMerge({ frame, extreme }));
      return clash ? [`${extreme.name} f${frame}: ${clash}`] : [];
    });
  });
  assert.equal(
    clashes.length,
    0,
    `${clashes.length} of ${SETTINGS.length * FRAMES.length} frames draw over the label:\n${clashes.join("\n")}`,
  );
});

test("the hub's label keeps the theme's type size wherever it fits between the cards", () => {
  RADII.forEach((radius) => {
    [10, 15, 24, 36, 40, 60].forEach((noteSize) => {
      const extreme = _makeExtreme({
        radius,
        noteSize,
        margin: 64,
        lines: "classic",
        themeId: "classic",
      });
      const { label } = _getLabel(renderSourceMerge({ frame: 84, extreme }));
      assert.equal(label.fontSize, noteSize, extreme.name);
    });
  });
});

test("the hub's label stays in its usual place on every built-in theme", () => {
  BUILT_IN_EXTREMES.forEach((extreme) => {
    [38, 84, 150].forEach((frame) => {
      const { label } = _getLabel(renderSourceMerge({ frame, extreme }));
      assert.deepEqual(
        [label.y, label.fontSize],
        [USUAL_BASELINE, 15],
        `${extreme.name} f${frame}`,
      );
    });
  });
});
