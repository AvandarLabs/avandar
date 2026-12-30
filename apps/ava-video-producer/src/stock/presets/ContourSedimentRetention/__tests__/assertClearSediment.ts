import assert from "node:assert/strict";
import {
  getBoxFromPoints,
  getMarkedShapes,
  getReachAtX,
  getSampleXs,
  isInkInBox,
  isTouching,
  type PaintedShape,
} from "./SedimentPaint";
import { getHillY, type SedimentFacts } from "./sedimentStage";

/**
 * How far a hand-drawn line may stray from its edge, so how deep two of them
 * may cross where both edges are the same.
 */
const ROUGH_STRAY = 1.5;

/**
 * How deep the sediment's outline may press into the outline it rests on
 * where the lane bends back onto the slope. No screen shows this much.
 */
const LEAST_DEPTH = 0.01;

/** Clear air the steward keeps from everything that moves or has settled. */
const STEWARD_AIR = 3;

/** The captions' band and the hill's cut face under the sediment. */
const CAPTION_TOP = 415;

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
      !isTouching({ shape: band, other }),
      `${context}: sediment ${JSON.stringify(band.markers)} runs into the treatment`,
    );
  });
}

/**
 * Fails when any sediment of one drawn frame sinks into the hill, runs into
 * the treatment or the steward, or covers a word, and when there is no
 * steward to keep clear of. The one contact allowed is
 * retained sediment against the uphill face of the treatment.
 */
export function assertClearSediment({
  facts,
  context,
}: Readonly<{ facts: SedimentFacts; context: string }>): void {
  assert.ok(facts.sediment.length > 0, `${context}: no sediment at all`);
  assert.ok(facts.steward.length > 0, `${context}: no steward at all`);
  facts.sedimentInk.forEach((band) => {
    getSampleXs(band).forEach((x) => {
      const bottom = getReachAtX({ shape: band, x })?.bottom ?? 0;
      const ground = _getGroundTop({ facts, x });
      assert.ok(
        bottom <= ground + LEAST_DEPTH,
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
        !isTouching({ shape: band, other, air: STEWARD_AIR }),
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
