import { REGISTRATION_CUES } from "./registrationCues.constants";
import type { Input } from "./CoordinateFrameRegistration.schema";
import type { GridName, Point } from "./registrationPlaces.constants";

/** A landmark with its coordinates in both grids. */
export type Landmark = {
  id: string;
  label: string;
  /** Its place in the input, from 0. Its number is one higher. */
  index: number;
  /** The frame on which it is found in the second grid. */
  contact: number;
  at: Record<GridName, Point>;
};

/** The digits a decimal number keeps for certain in a computer's sums. */
const NUM_EXACT_DIGITS = 15;

/** The power of ten that the first digit of a number stands for. */
function _getMagnitude(value: number): number {
  return Math.floor(Math.log10(Math.abs(value)));
}

/**
 * A coordinate in the numbers of the second grid, without the traces that
 * adding and multiplying leaves. Where nothing changes it is the given one.
 */
function _getTransformed({
  value,
  scale,
  offset,
}: Readonly<{ value: number; scale: number; offset: number }>): number {
  if (scale === 1 && offset === 0) {
    return value;
  }
  const scaled = value * scale;
  const sum = scaled + offset;
  if (sum === 0) {
    return 0;
  }
  // Two large numbers that nearly cancel out leave fewer digits to rely on.
  const largest = Math.max(Math.abs(scaled), Math.abs(offset));
  const numDigits =
    NUM_EXACT_DIGITS - Math.max(0, _getMagnitude(largest) - _getMagnitude(sum));
  return numDigits > 0 ? Number(sum.toPrecision(numDigits)) : 0;
}

/**
 * The landmarks in the numbers of both grids. The transform only changes how
 * a place is named, so nothing here depends on the frame.
 */
export function getLandmarksFromInput({
  landmarks,
  transform: { scaleX, scaleY, offsetX, offsetY },
}: Readonly<Input>): Landmark[] {
  const { firstContact, lastContact } = REGISTRATION_CUES;
  return landmarks.map(({ id, label, x, y }, index) => {
    const share = index / (landmarks.length - 1);
    return {
      id,
      label,
      index,
      contact: firstContact + Math.round((lastContact - firstContact) * share),
      at: {
        source: { x, y },
        target: {
          x: _getTransformed({ value: x, scale: scaleX, offset: offsetX }),
          y: _getTransformed({ value: y, scale: scaleY, offset: offsetY }),
        },
      },
    };
  });
}
