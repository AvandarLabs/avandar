import { valGte } from "@avandar/utils";
import {
  FIT_TEXT_SIZES,
  type FitTextSize,
} from "../../../primitives/FitText/wrapTextToLines";

/**
 * The fixed size to measure a label at. Wrapped text comes in a few of them,
 * so a size between two is measured at the larger one: a label that fits
 * there also fits a little smaller. Undefined past the largest one.
 */
export function getMeasuredSizeFromSize(
  fontSize: number,
): FitTextSize | undefined {
  return FIT_TEXT_SIZES.find(valGte(fontSize));
}
