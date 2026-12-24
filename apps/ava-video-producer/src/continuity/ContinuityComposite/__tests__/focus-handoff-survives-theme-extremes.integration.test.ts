import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeStockTextExtremes,
  STOCK_THEME_EXTREMES,
} from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import {
  CONTROLS,
  drawHandoff,
  getOverlap,
  type Handoff,
  type HandoffFrame,
  isAround,
  makeHandoff,
  type Rect,
} from "./focusHandoff.fixtures";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";

type Row = Readonly<{
  name: string;
  themeId: string;
  patches: readonly VideoThemePatch[];
}>;

const CARD = { x: 484, y: 530, width: 842, height: 250 };
/** How far a hand-drawn outline may stray from its card. */
const STRAY = 1.5;

/** A row of Classic with one patch of its semantic tokens. */
function _makeRow({
  name,
  ...semantic
}: Readonly<{ name: string } & Record<string, unknown>>): Row {
  return {
    name,
    themeId: "classic",
    patches: [{ other: { video: { semantic } } }],
  };
}

/** Every text role the label and the two pictures draw with. */
function _setTextRoles(role: Record<string, unknown>): object {
  return {
    stage: { floatingLabel: role },
    graphic: { data: role, label: role },
  };
}

const ANTICIPATING = [0.25, -1, 0.75, 2];
const ROWS: readonly Row[] = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  ...makeStockTextExtremes({
    fontSizeSteps: ["3xs", "xs", "md", "xl", "2xl", "5xl"],
    textRoles: ["label"],
  }),
  ...[0.125, 0.24, 0.4].map((letterSpacing) => {
    return _makeRow({
      name: `letter-spacing-${letterSpacing}`,
      text: _setTextRoles({ letterSpacing }),
    });
  }),
  _makeRow({
    name: "wide-letters-at-96",
    text: _setTextRoles({ letterSpacing: 0.4, size: 96 }),
  }),
  ...[0.8, 3.5].map((lineHeight) => {
    return _makeRow({
      name: `label-line-height-${lineHeight}`,
      text: { stage: { floatingLabel: { lineHeight } } },
    });
  }),
  _makeRow({ name: "light-surface", color: { surface: "#eef2f5" } }),
  _makeRow({
    name: "light-ground",
    color: { ground: "#ffffff", text: "#101820", surface: "#ffffff" },
  }),
  _makeRow({ name: "clear-ground", color: { ground: "#0b121940" } }),
  _makeRow({
    name: "clear-accent",
    color: { accent: "#ffffff40", inactive: "#ffffff00" },
  }),
  _makeRow({ name: "white-scrim", color: { scrim: "#ffffff99" } }),
  _makeRow({ name: "heaviest-lines", stroke: { default: 12, scale: 3 } }),
  _makeRow({ name: "slowest-tempo", motion: { tempo: 0.8 } }),
  _makeRow({ name: "no-tempo", motion: { tempo: 0, staggerScale: 0 } }),
  ...["reveal", "travel", "entrance", "depart"].map((step) => {
    return _makeRow({
      name: `anticipating-${step}`,
      motion: { [step]: { easing: ANTICIPATING, duration: 60 } },
    });
  }),
  _makeRow({
    name: "late-reveal",
    motion: { reveal: { easing: [0.25, 0, 0.75, 0] } },
  }),
];

/**
 * The keyed rows write each key into a cell 22 units high. At eight times
 * Classic's smallest step the keys run over their neighbors in the preset's own
 * picture too, so a crop around the rows cuts them.
 */
const KEYS_OVERFLOW = ["font-step-3xs-at-96", "wide-letters-at-96"];

const FRAMES = [
  321.75, 322, 331.75, 332, 350, 350.25, 357, 357.75, 358, 443.75, 444, 453.75,
  454, 463.75, 464, 513, 513.25, 523, 523.75, 524,
] as const;

function _makeReader(handoff: Handoff): (frame: number) => HandoffFrame {
  const drawn = drawHandoff({ handoff, frames: FRAMES });
  return (frame) => {
    return drawn[
      FRAMES.findIndex((known) => {
        return known === frame;
      })
    ];
  };
}

function _readPixels(element: HTMLElement): Record<string, number> {
  return Object.fromEntries(
    ["left", "top", "width", "height", "fontSize", "lineHeight"].map((name) => {
      return [
        name,
        Number.parseFloat(
          element.style.getPropertyValue(
            name.replace(/[A-Z]/g, (letter) => {
              return `-${letter.toLowerCase()}`;
            }),
          ),
        ),
      ];
    }),
  );
}

/** Checks that a card holds its label above its picture, and both show. */
function _assertCard(card: Element): void {
  const { background } = (card as HTMLElement).style;
  assert.match(background, /^rgb\(\d+, \d+, \d+\)$/, "the card is solid");
  const label = card.querySelector<HTMLElement>(".stillDiagramLabel")!;
  const picture = card.querySelector<HTMLElement>(".stillDiagramPicture")!;
  const type = _readPixels(label);
  const room = _readPixels(picture);
  const numLines = label.textContent!.split("\n").length;
  assert.ok(type.fontSize >= 12, `${type.fontSize} px`);
  assert.ok(
    type.top + numLines * type.fontSize * type.lineHeight <= room.top,
    "the label ends above the picture",
  );
  assert.ok(room.height >= 0.7 * 226 - 12);
  const channels = background.match(/\d+/g)!.map((channel) => {
    return Number(channel).toString(16).padStart(2, "0");
  });
  const contrast = TextContrast.getContrastRatioFromColors({
    foreground: label.style.color,
    background: `#${channels.join("")}`,
  });
  assert.ok(contrast >= 4.5, `the label's contrast is ${contrast}`);
}

/** Checks that the crop cuts through no word of the artwork. */
function _assertWholeWords(card: Element): void {
  const crop = card.querySelector("svg[viewBox]")!;
  const [left, top, width, height] = crop
    .getAttribute("viewBox")!
    .split(" ")
    .map(Number);
  const { texts } = getDrawnStockPaintFromMarkup(
    crop.querySelector("svg")!.outerHTML,
  );
  const inside = { x: left, y: top, width, height };
  texts.forEach((text) => {
    // A line's box also holds the empty room over its capitals and under its
    // descenders.
    const [above, below] = [0.25 * text.fontSize, 0.08 * text.fontSize];
    const ink = {
      x: text.left,
      y: text.top + above,
      width: text.right - text.left,
      height: text.bottom - text.top - above - below,
    };
    const overlap = getOverlap(ink, inside);
    assert.ok(
      overlap.x <= 0 || overlap.y <= 0 || isAround(inside, ink),
      `"${text.label}" is cut: ${JSON.stringify(ink)}`,
    );
  });
}

function _grow({ rect, by }: Readonly<{ rect: Rect; by: number }>): Rect {
  return {
    x: rect.x - by,
    y: rect.y - by,
    width: rect.width + 2 * by,
    height: rect.height + 2 * by,
  };
}

/** Checks when each picture and its mark are gone, partly there and whole. */
function _assertCues(read: (frame: number) => HandoffFrame): void {
  const show = (frame: number) => {
    return read(frame).pictures[0]?.opacity ?? 0;
  };
  const mark = (frame: number) => {
    return read(frame).spotlights[0]?.opacity ?? 0;
  };
  [321.75, 358, 443.75, 453.75, 524].forEach((frame) => {
    assert.equal(show(frame), 0, `picture on f${frame}`);
  });
  [322, 454, 357, 523].forEach((frame) => {
    assert.ok(show(frame) > 0, `picture on f${frame}`);
  });
  [332, 350, 464, 513].forEach((frame) => {
    assert.equal(show(frame), 1, `picture on f${frame}`);
  });
  [350.25, 513.25].forEach((frame) => {
    assert.ok(show(frame) < 1, `picture on f${frame}`);
  });
  [350, 443.75, 524].forEach((frame) => {
    assert.equal(mark(frame), 0, `mark on f${frame}`);
  });
  assert.ok(mark(444) > 0);
  [454, 464, 513].forEach((frame) => {
    assert.equal(mark(frame), 1, `mark on f${frame}`);
  });
}

/** Everything a card paints but its shadow. */
function _getPaintedCard({ semantic }: Handoff["theme"]): Rect {
  const { sketch, stroke } = semantic;
  const line = (stroke.default * stroke.scale) / 2;
  return sketch.box.roughness > 0
    ? _grow({ rect: CARD, by: STRAY + line })
    : CARD;
}

ROWS.forEach(({ name, ...theme }) => {
  test(`both pictures and the mark keep their frames and places under ${name}`, () => {
    const handoff = makeHandoff(theme);
    const read = _makeReader(handoff);
    _assertCues(read);
    [332, 464].forEach((frame) => {
      const [{ element, ...place }] = read(frame).pictures;
      assert.doesNotMatch(element.outerHTML, /NaN|Infinity/);
      assert.deepEqual(place, { ...CARD, opacity: 1 });
      Object.entries(CONTROLS).forEach(([control, rect]) => {
        const { x, y } = getOverlap(_getPaintedCard(handoff.theme), rect);
        assert.ok(x <= 0 || y <= 0, `the card is on ${control}`);
      });
      _assertCard(element);
      if (frame === 464 || !KEYS_OVERFLOW.includes(name)) {
        _assertWholeWords(element);
      }
    });
  });
});
