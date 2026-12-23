import assert from "node:assert/strict";
import {
  getBoxFromPoints,
  getInkBox,
  getMarkedShapes,
  getReachAtX,
  hasOverlap,
  isInkInBox,
  type Box,
  type PaintedShape,
} from "./SedimentPaint";
import { getHillY, type SedimentFacts } from "./sedimentStage";

/** Distance between two readings along a shape. */
const STEP = 2;

/**
 * How far a hand-drawn line may stray from its edge, so how deep two of them
 * may cross where both edges are the same.
 */
const ROUGH_STRAY = 1.5;

/** The captions' band and the hill's cut face under the sediment. */
const CAPTION_TOP = 415;

function _getSamples({ left, right }: Box): number[] {
  const numSteps = Math.floor((right - left) / STEP);
  return [
    ...Array.from({ length: numSteps + 1 }, (_, index) => {
      return left + index * STEP;
    }),
    right,
  ];
}

/** Where the inked ground begins under one spot of the hill. */
function _getGroundTop({
  facts,
  x,
}: Readonly<{ facts: SedimentFacts; x: number }>): number {
  const tops = getMarkedShapes({
    frame: facts.drawn,
    marker: "data-ground",
  }).flatMap((shape) => {
    const reach =
      shape.stroke === "none" ? undefined : getReachAtX({ shape, x });
    return reach ? [reach.top] : [];
  });
  return tops.length === 0 ? getHillY(x) : Math.min(...tops);
}

/** Whether two painted shapes share a spot, read along the first one. */
function _isTouching({
  sediment,
  other,
}: Readonly<{ sediment: PaintedShape; other: PaintedShape }>): boolean {
  if (!hasOverlap(getInkBox(sediment), getInkBox(other))) {
    return false;
  }
  return _getSamples(sediment).some((x) => {
    const own = getReachAtX({ shape: sediment, x });
    const theirs = getReachAtX({ shape: other, x });
    return own && theirs && own.top < theirs.bottom && theirs.top < own.bottom;
  });
}

function _assertClearOfTreatment({
  facts,
  band,
  context,
}: Readonly<{
  facts: SedimentFacts;
  band: PaintedShape;
  context: string;
}>): void {
  const treatment = getMarkedShapes({
    frame: facts.drawn,
    marker: "data-treatment",
  });
  // The one contact this picture is about: sediment held by the uphill face.
  const isRough = [band, ...treatment].some(({ markers }) => {
    return "data-rough-shape" in markers;
  });
  const stray = isRough ? 2 * ROUGH_STRAY : 1e-9;
  if (band.right <= facts.treatment.left + stray) {
    return;
  }
  treatment.forEach((other) => {
    assert.ok(
      !_isTouching({ sediment: band, other }),
      `${context}: sediment ${JSON.stringify(band.markers)} runs into the treatment`,
    );
  });
}

/**
 * Fails when any sediment of one drawn frame sinks into the hill, runs into
 * the treatment or the steward, or covers a word. The one contact allowed is
 * retained sediment against the uphill face of the treatment.
 */
export function assertClearSediment({
  facts,
  context,
}: Readonly<{ facts: SedimentFacts; context: string }>): void {
  assert.ok(facts.sediment.length > 0, `${context}: no sediment at all`);
  facts.sediment.forEach((band) => {
    _getSamples(band).forEach((x) => {
      const bottom = getReachAtX({ shape: band, x })?.bottom ?? 0;
      const ground = _getGroundTop({ facts, x });
      assert.ok(
        bottom <= ground + 1e-6,
        `${context}: sediment reaches ${bottom} where the ground starts at ${ground}, x ${x}`,
      );
    });
    assert.ok(
      band.bottom < CAPTION_TOP,
      `${context}: sediment in the captions`,
    );
    _assertClearOfTreatment({ facts, band, context });
    facts.steward.forEach((other) => {
      assert.ok(
        !_isTouching({ sediment: band, other }),
        `${context}: sediment runs into the steward`,
      );
    });
    facts.drawn.texts.forEach((text) => {
      assert.ok(
        !isInkInBox({
          shape: band,
          box: getBoxFromPoints([
            { x: text.left, y: text.top },
            { x: text.right, y: text.bottom },
          ]),
        }),
        `${context}: sediment covers "${text.label}"`,
      );
    });
  });
}
