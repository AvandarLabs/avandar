import type { Input } from "./ChoroplethClassBreaks.schema";

/** Steps the border's way is shown in at least. */
const NUM_STEPS = 20;
/** Decimals of a border that are always shown, and the most there can be. */
const MOST_AUTHORED = 4;
const MOST_DECIMALS = 20;
/** From here on numbers are written with a power of ten. */
const LARGE = 1e15;
const LARGE_DIGITS = 4;
/** What rounding errors may take from the distance of two values. */
const ALMOST = 1 - 1e-9;

/** How many decimals a number is written with, also as a power of ten. */
function _getNumDecimals(value: number): number {
  const [digits, exponent = "0"] = String(value).split("e");
  const numWritten = digits.split(".")[1]?.length ?? 0;
  return Math.max(0, numWritten - Number(exponent));
}

/** The values the border passes or comes close to. */
function _getValuesOnWay({ schemes, zones }: Input): number[] {
  const [from, to] = [schemes[0].breaks[1], schemes[1].breaks[1]];
  const reach = Math.abs(to - from) / NUM_STEPS;
  return zones.flatMap(({ value }) => {
    const isOnWay =
      value !== null &&
      value >= Math.min(from, to) - reach &&
      value <= Math.max(from, to) + reach;
    return isOnWay ? [value] : [];
  });
}

/**
 * The decimals of the border on its whole way: enough to see it move, to read
 * both of its ends, and to have a number between any two values it passes.
 */
function _getWayDecimals({
  input,
  values,
}: Readonly<{ input: Input; values: readonly number[] }>): number {
  const [from, to] = input.schemes.map(({ breaks }) => {
    return breaks[1];
  });
  const places = [...new Set([from, to, ...values])].sort((one, other) => {
    return one - other;
  });
  const gaps = places.slice(1).map((place, index) => {
    return place - places[index];
  });
  const getNumFromStep = (step: number): number => {
    return Math.max(0, Math.ceil(-Math.log10(step)));
  };
  const numDecimals = Math.max(
    getNumFromStep(Math.abs(to - from) / NUM_STEPS),
    getNumFromStep(Math.min(...gaps) / 2 / ALMOST),
    Math.min(MOST_AUTHORED, Math.max(...[from, to].map(_getNumDecimals))),
  );
  return Math.min(MOST_DECIMALS, numDecimals);
}

/** Whether a rounded border is on the same side of a value as the border. */
function _isOnSameSide({
  shown,
  threshold,
  value,
}: Readonly<Record<"shown" | "threshold" | "value", number>>): boolean {
  return threshold === value
    ? shown <= value
    : Math.sign(shown - value) === Math.sign(threshold - value);
}

/** A number without the sign of a zero. */
function _getFixedText({
  value,
  numDecimals,
}: Readonly<{ value: number; numDecimals: number }>): string {
  const text = value.toFixed(numDecimals);
  return Number(text) === 0 ? text.replace("-", "") : text;
}

/**
 * The border as a number, with the same decimals from the first scheme to the
 * second one. Right beside a value it is not rounded onto that value but to
 * the next number on the border's own side, so that it always agrees with the
 * class of every zone.
 */
export function getThresholdText({
  threshold,
  input,
}: Readonly<{ threshold: number; input: Input }>): string {
  const [from, to] = input.schemes.map(({ breaks }) => {
    return breaks[1];
  });
  if (from === to) {
    return String(threshold);
  }
  if (Math.max(Math.abs(from), Math.abs(to)) >= LARGE) {
    return threshold.toPrecision(LARGE_DIGITS);
  }
  const values = _getValuesOnWay(input);
  const numDecimals = _getWayDecimals({ input, values });
  const step = 10 ** -numDecimals;
  const texts = [0, step, -step].map((aside) => {
    const rounded = Number(threshold.toFixed(numDecimals));
    return _getFixedText({ value: rounded + aside, numDecimals });
  });
  const text = texts.find((candidate) => {
    return values.every((value) => {
      return _isOnSameSide({ shown: Number(candidate), threshold, value });
    });
  });
  return text ?? texts[0];
}
