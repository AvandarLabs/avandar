import assert from "node:assert/strict";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { getInkByData, type CargoFrame } from "./cargoStage";
import type {
  Box,
  Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** The number of one parcel with the face it is painted on. */
type NumberOnParcel = {
  id: string;
  face: Ink;
  color: string;
  contrast: number;
};

function _getArea({ left, right, top, bottom }: Readonly<Box>): number {
  return (right - left) * (bottom - top);
}

/**
 * The number on each parcel of a frame, and how far its color stands out from
 * the largest thing its own parcel paints, which is the face.
 */
export function getNumbersOnParcels({
  ink,
  parcels,
  texts,
}: Readonly<Pick<CargoFrame, "ink" | "parcels" | "texts">>): NumberOnParcel[] {
  const numbers = texts.filter(({ label, top }) => {
    // The same numbers stand again next to the names at the bottom.
    return /^\d$/.test(label) && top < 420;
  });
  assert.equal(numbers.length, parcels.length, "one number for each parcel");
  return parcels.map(({ id }, index) => {
    const own = getInkByData({ ink, name: "data-parcel", value: id });
    const face = own.reduce((largest, part) => {
      return _getArea(part) > _getArea(largest) ? part : largest;
    });
    const { fill: color } = numbers[index].attributes;
    const contrast = getPaintedContrast({
      fill: color,
      opacity: 1,
      ground: face.color,
    });
    return { id, face, color, contrast };
  });
}
