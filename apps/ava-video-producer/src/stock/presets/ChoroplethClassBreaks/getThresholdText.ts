import { getZoneClass } from "./getZoneClass";
import type { Input } from "./ChoroplethClassBreaks.schema";

/** Steps the border's way is shown in at least. */
const NUM_STEPS = 20;
const MOST_DECIMALS = 20;
/** From here on numbers are written with a power of ten. */
const LARGE = 1e15;
const LARGE_DIGITS = 4;

/** A number without the sign of a zero. */
function _getFixedText({
  value,
  numDecimals,
}: Readonly<{ value: number; numDecimals: number }>): string {
  const text =
    Math.abs(value) < LARGE
      ? value.toFixed(numDecimals)
      : value.toPrecision(LARGE_DIGITS + numDecimals);
  return Number(text) === 0 ? text.replace("-", "") : text;
}

/**
 * The border as a number. Where it stands still, or on a value, it is written
 * as it is. On its way it has as many digits as it takes to see it move, and
 * more next to a value, so that the number is on the same side of every value
 * as the border.
 */
export function getThresholdText({
  threshold,
  input: { schemes, zones },
}: Readonly<{ threshold: number; input: Input }>): string {
  const [from, to] = [schemes[0].breaks[1], schemes[1].breaks[1]];
  const isExact = [
    from,
    to,
    ...zones.map(({ value }) => {
      return value;
    }),
  ].includes(threshold);
  if (isExact) {
    return String(threshold);
  }
  const step = Math.abs(to - from) / NUM_STEPS;
  const least = Math.min(
    MOST_DECIMALS,
    Math.max(0, Math.ceil(-Math.log10(step))),
  );
  const texts = Array.from({ length: MOST_DECIMALS - least + 1 }, (_, more) => {
    return _getFixedText({ value: threshold, numDecimals: least + more });
  });
  const text = texts.find((candidate) => {
    const shown = Number(candidate);
    return zones.every(({ value }) => {
      return (
        value !== shown &&
        getZoneClass({ value, threshold }) ===
          getZoneClass({ value, threshold: shown })
      );
    });
  });
  return text ?? String(threshold);
}
