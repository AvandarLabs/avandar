/* Checks what a still diagram's card paints, under any theme. */
import assert from "node:assert/strict";
import { getDrawnStockPaintFromMarkup } from "../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { getOverlap, isAround, type Rect } from "./focusHandoff.fixtures";

/**
 * The keyed rows write each key into a cell 22 units high. At eight times
 * Classic's smallest step the keys run over their neighbors in the preset's own
 * picture too, so a crop around the rows cuts them.
 */
export const KEYS_OVERFLOW: readonly string[] = [
  "font-step-3xs-at-96",
  "wide-letters-at-96",
];

/** Where a line of a card stands, and the type it is set in. */
export type CardText = Readonly<{
  left: number;
  top: number;
  width: number;
  fontSize: number;
  lineHeight: number;
  lines: readonly string[];
}>;

/** Reads a card's label, or the line of its result. */
export function readCardText(element: HTMLElement): CardText {
  const { style } = element;
  const [left, top, width, fontSize, lineHeight] = [
    style.left,
    style.top,
    style.width,
    style.fontSize,
    style.lineHeight,
  ].map(Number.parseFloat);
  const lines = element.textContent!.split("\n");
  return { left, top, width, fontSize, lineHeight, lines };
}

/** The contrast of a card's words with the card, which has to be solid. */
export function getCardContrast({
  card,
  color,
}: Readonly<{ card: Element; color: string }>): number {
  const { background } = (card as HTMLElement).style;
  assert.match(background, /^rgb\(\d+, \d+, \d+\)$/, "the card is solid");
  const channels = background.match(/\d+/g)!.map((channel) => {
    return Number(channel).toString(16).padStart(2, "0");
  });
  return TextContrast.getContrastRatioFromColors({
    foreground: color,
    background: `#${channels.join("")}`,
  });
}

/** Checks that a card holds its label beside its picture, and both show. */
export function assertLabeledCard(card: Element): {
  label: CardText;
  picture: Rect;
} {
  const element = card.querySelector<HTMLElement>(".stillDiagramLabel")!;
  const { style } = card.querySelector<HTMLElement>(".stillDiagramPicture")!;
  const label = readCardText(element);
  const [x, y, width, height] = [
    style.left,
    style.top,
    style.width,
    style.height,
  ].map(Number.parseFloat);
  const bottom =
    label.top + label.lines.length * label.fontSize * label.lineHeight;
  assert.ok(label.fontSize >= 12, `${label.fontSize} px`);
  assert.ok(
    bottom <= y || label.left + label.width <= x,
    "the label ends above the picture or left of it",
  );
  const { height: cardHeight } = (card as HTMLElement).style;
  assert.ok(bottom <= Number.parseFloat(cardHeight), "the label is inside");
  const contrast = getCardContrast({ card, color: element.style.color });
  assert.ok(contrast >= 4.5, `the label's contrast is ${contrast}`);
  return { label, picture: { x, y, width, height } };
}

/** Checks that the crop cuts through no word of the artwork. */
export function assertWholeWords(card: Element): void {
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

/** A rectangle with the same room added on each side. */
export function growRect({
  rect,
  by,
}: Readonly<{ rect: Rect; by: number }>): Rect {
  return {
    x: rect.x - by,
    y: rect.y - by,
    width: rect.width + 2 * by,
    height: rect.height + 2 * by,
  };
}
