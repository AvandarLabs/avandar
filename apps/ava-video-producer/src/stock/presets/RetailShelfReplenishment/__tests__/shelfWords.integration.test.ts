import assert from "node:assert/strict";
import test from "node:test";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { DEFAULT_INPUT } from "../RetailShelfReplenishment.fixtures";
import { readShelfFrame } from "./readShelfFrame";
import { getFiguresFromMarkup } from "./shelfFigures";
import { getGap, getLinesFromMarkup, type Box } from "./shelfInk";
import {
  getShelfInput,
  getSmoothThemeName,
  SHELF_INPUTS,
  SHELF_STAGE,
} from "./shelfStage";
import { prop } from "@avandar/utils";

/** Before the carrier leaves, while it unloads, and the result. */
const STILL_FRAMES = [24, 31, 61, 95, 150];
const COLOR_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
  "light-and-clear",
  "bright-muted",
];

/**
 * The ink of a text. Letters are measured with room for the highest and the
 * deepest one there is. A count only has digits, which reach three quarters of
 * their size over the line and nothing under it.
 */
function _getInk(text: Readonly<DrawnText>): Box {
  const { baselineY = 0, fontSize = 0 } = text.lines[0];
  return text.attributes["data-quantity"] === undefined
    ? text
    : {
        left: text.left,
        right: text.right,
        top: baselineY - fontSize * 0.75,
        bottom: baselineY + fontSize * 0.02,
      };
}

function _assertInsideStage({
  text,
  at,
}: Readonly<{ text: DrawnText; at: string }>): void {
  assert.ok(
    text.left >= 0 && text.right <= 960 && text.top >= 0 && text.bottom <= 600,
    `${at}: ${text.label} leaves the stage`,
  );
}

SHELF_STAGE.themeNames.forEach((themeName) => {
  test(`no words touch each other, a person, a good or a line under ${themeName}`, () => {
    ["default", "concentrated", "long-roles", "one-full-row"].forEach((id) => {
      const input = getShelfInput(id);
      STILL_FRAMES.forEach((frame) => {
        const at = `${id} f${frame}`;
        const draw = (name: string): string => {
          return SHELF_STAGE.draw({ input, frame, themeName: name });
        };
        const { texts } = getDrawnStockPaintFromMarkup(draw(themeName));
        const figures = getFiguresFromMarkup(
          draw(getSmoothThemeName(themeName)),
        );
        assert.ok(texts.length >= input.goods.length * 2 + 6, at);
        texts.forEach((text, index) => {
          _assertInsideStage({ text, at });
          texts.slice(index + 1).forEach((other) => {
            assert.ok(
              getGap(_getInk(text), _getInk(other)) >= 0,
              `${at}: ${text.label} on ${other.label}`,
            );
          });
          figures.forEach(([name, box]) => {
            const gap = getGap(_getInk(text), box);
            assert.ok(gap >= 0, `${at}: ${text.label} on ${name} by ${gap}`);
          });
        });
      });
    });
  });
});

/** The color behind a text: the stage, and the shelf's back over it. */
function _getGroundUnder({
  text,
  markup,
  stage,
}: Readonly<{ text: DrawnText; markup: string; stage: string }>): string {
  const back = getDrawnStockPaintFromMarkup(markup).rects.find(
    ({ attributes }) => {
      return attributes["data-shelf-back"] !== undefined;
    },
  );
  assert.ok(back, "the shelf has a back");
  const isOnShelf = getGap(text, back) < 0;
  const alpha = Math.round(back.fillOpacity * 255)
    .toString(16)
    .padStart(2, "0");
  return isOnShelf
    ? getOpaqueColor({
        color: `${getOpaqueColor({ color: back.fill, behind: stage })}${alpha}`,
        behind: stage,
      })
    : stage;
}

COLOR_THEMES.forEach((themeName) => {
  test(`every word is readable on what is painted under it under ${themeName}`, () => {
    const { ground } = SHELF_STAGE.getTheme(themeName).semantic.color;
    [24, 150].forEach((frame) => {
      const markup = SHELF_STAGE.draw({
        input: DEFAULT_INPUT,
        frame,
        themeName,
      });
      getDrawnStockPaintFromMarkup(markup).texts.forEach((text) => {
        const behind = _getGroundUnder({ text, markup, stage: ground });
        text.lines.forEach(({ fill, opacity, fillOpacity }) => {
          const ratio = getPaintedContrast({
            fill,
            opacity: opacity * fillOpacity,
            ground: behind,
          });
          assert.ok(ratio >= 4.5, `f${frame} ${text.label}: ${ratio}`);
        });
      });
    });
  });
});

/** How much the last outline in a piece of markup stands out. */
function _getOutlineContrast({
  markup,
  pattern,
  ground,
}: Readonly<{ markup: string; pattern: RegExp; ground: string }>): number {
  const tag = markup.match(pattern)?.[0];
  assert.ok(tag, String(pattern));
  const strokes = [...tag.matchAll(/\sstroke="([^"]+)"/g)];
  const opacity = tag.match(/\sstroke-opacity="([^"]+)"/)?.[1];
  return getPaintedContrast({
    fill: strokes[strokes.length - 1][1],
    opacity: Number(opacity ?? 1),
    ground,
  });
}

COLOR_THEMES.forEach((themeName) => {
  test(`goods, people and the carrier stand out, and empty places less than goods, under ${themeName}`, () => {
    const { ground } = SHELF_STAGE.getTheme(themeName).semantic.color;
    const markup = SHELF_STAGE.draw({
      input: DEFAULT_INPUT,
      frame: 61,
      themeName,
    });
    const [good, place, ...others] = [
      /<g data-good=[^>]*><rect[^>]*>/,
      /<rect[^>]*stroke-dasharray[^>]*>/,
      /data-retailer-arm=""><path[^>]*>/,
      /data-shopper-arm=""><path[^>]*>/,
      /<path [^>]*data-deck[^>]*>/,
      /<path [^>]*data-basket[^>]*>/,
    ].map((pattern) => {
      return _getOutlineContrast({ markup, pattern, ground });
    });
    assert.ok(place < good, `${place} is quieter than ${good}`);
    assert.ok(place >= 1.5, `${place} can still be counted`);
    [good, ...others].forEach((contrast) => {
      assert.ok(contrast >= 3, String(contrast));
    });
  });
});

/** The words of a row: the name of its good, and its count. */
function _getRowWords({
  texts,
  row,
}: Readonly<{ texts: DrawnText[]; row: number }>): {
  name: DrawnText;
  count: DrawnText;
} {
  const index = texts.findIndex(({ attributes }) => {
    return attributes["data-quantity"] !== undefined;
  });
  // Each row paints its name and then its count.
  const [name, count] = texts.slice(index - 1 + row * 2);
  return { name, count };
}

test("each count stands on the line of its good's name, in the row of its goods", () => {
  SHELF_INPUTS.filter(({ input }) => {
    return input.showQuantityLabels && input.goods[0].label !== "";
  }).forEach(({ id, input }) => {
    const markup = SHELF_STAGE.draw({ input, frame: 150 });
    const { texts } = getDrawnStockPaintFromMarkup(markup);
    const boards = getLinesFromMarkup({ markup, marker: "data-shelf-boards" });
    const rows = [
      ...new Set(
        readShelfFrame(markup).slots.map(prop("y")),
      ),
    ];
    input.goods.forEach(({ label }, row) => {
      const { name, count } = _getRowWords({ texts, row });
      assert.equal(name.label, label, id);
      assert.notEqual(count.attributes["data-quantity"], undefined, id);
      const [baseline, ownBaseline] = [name, count].map(({ lines }) => {
        return lines[0].baselineY;
      });
      assert.ok(baseline !== undefined && ownBaseline !== undefined, id);
      assert.ok(Math.abs(baseline - ownBaseline) <= 0.5, `${id}: ${label}`);
      // Between the board over the row and the goods in it.
      const [{ y: board }] = boards[row];
      assert.ok(count.top > board && count.bottom < rows[row], id);
    });
  });
});
