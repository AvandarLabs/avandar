import assert from "node:assert/strict";
import test from "node:test";
import {
  CONTROLS,
  drawHandoff,
  getOverlap,
  type Handoff,
  type HandoffFrame,
  makeHandoff,
  type Rect,
} from "./focusHandoff.fixtures";
import {
  assertLabeledCard,
  assertWholeWords,
  growRect,
  KEYS_OVERFLOW,
} from "./stillDiagramCard.fixtures";
import { STILL_DIAGRAM_THEMES } from "./stillDiagramThemes.fixtures";
import { valEq } from "@avandar/utils";

const CARD = { x: 484, y: 530, width: 842, height: 250 };
/** How far a hand-drawn outline may stray from its card. */
const STRAY = 1.5;

const FRAMES = [
  321.75, 322, 331.75, 332, 350, 350.25, 357, 357.75, 358, 443.75, 444, 453.75,
  454, 463.75, 464, 513, 513.25, 523, 523.75, 524,
] as const;

function _makeReader(
  handoff: Readonly<Handoff>,
): (frame: number) => HandoffFrame {
  const drawn = drawHandoff({ handoff, frames: FRAMES });
  return (frame) => {
    return drawn[
      FRAMES.findIndex(valEq(frame))
    ];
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
    ? growRect({ rect: CARD, by: STRAY + line })
    : CARD;
}

STILL_DIAGRAM_THEMES.forEach(({ name, ...theme }) => {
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
      const { picture } = assertLabeledCard(element);
      assert.ok(picture.height >= 0.7 * 226 - 12);
      if (frame === 464 || !KEYS_OVERFLOW.includes(name)) {
        assertWholeWords(element);
      }
    });
  });
});
