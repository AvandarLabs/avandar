import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { SceneGeometry } from "./SceneGeometry";
import type { TextStyle } from "../../textMetrics/textMetrics.types";

type DigitMetric = { digit: number; advance: number; width: number };

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/** Formats a finite metric with fixed precision for scene labels. */
export function formatStageMetric({
  value,
  precision = 0,
}: Readonly<{
  value: number;
  precision?: number;
}>): string {
  SceneGeometry.assertFinite({ value, name: "metric value" });
  if (!Number.isInteger(precision) || precision < 0 || precision > 6) {
    throw new Error("Metric precision must be an integer from 0 to 6");
  }
  const rounded = Number(value.toFixed(precision));
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(Object.is(rounded, -0) ? 0 : rounded);
}

function _getDigitMetrics(style: Readonly<TextStyle>): DigitMetric[] {
  return DIGITS.map((digit) => {
    const run = getTextRunFromText({ text: String(digit), style });
    if (!run.ok) {
      throw new Error(
        `Counter digit ${digit} cannot be measured (${run.issues[0]?.reason ?? "invalid-input"})`,
      );
    }
    return { digit, advance: run.value.advance, width: run.value.bounds.width };
  });
}

function _pickWidestDigit({
  metrics,
  minDigit,
  maxDigit,
  key,
}: Readonly<{
  metrics: readonly DigitMetric[];
  minDigit: number;
  maxDigit: number;
  key: "advance" | "width";
}>): number | undefined {
  let chosen: DigitMetric | undefined;
  metrics.forEach((metric) => {
    if (metric.digit < minDigit || metric.digit > maxDigit) {
      return;
    }
    if (!chosen || metric[key] > chosen[key]) {
      chosen = metric;
    }
  });
  return chosen?.digit;
}

function _addBoundaryBranch({
  prefix,
  minDigit,
  maxDigit,
  tail,
  metrics,
  key,
  out,
}: Readonly<{
  prefix: string;
  minDigit: number;
  maxDigit: number;
  tail: string;
  metrics: readonly DigitMetric[];
  key: "advance" | "width";
  out: Set<number>;
}>): void {
  const chosen = _pickWidestDigit({ metrics, minDigit, maxDigit, key });
  if (chosen !== undefined) {
    out.add(Number(`${prefix}${chosen}${tail}`));
  }
}

function _appendSuffixBranches({
  loStr,
  hiStr,
  div,
  fill,
  metrics,
  key,
  out,
}: Readonly<{
  loStr: string;
  hiStr: string;
  div: number;
  fill: string;
  metrics: readonly DigitMetric[];
  key: "advance" | "width";
  out: Set<number>;
}>): void {
  const length = loStr.length;
  for (let pos = div + 1; pos < length; pos += 1) {
    const tail = fill.repeat(length - 1 - pos);
    _addBoundaryBranch({
      prefix: loStr.slice(0, pos),
      minDigit: Number(loStr[pos]) + 1,
      maxDigit: 9,
      tail,
      metrics,
      key,
      out,
    });
    _addBoundaryBranch({
      prefix: hiStr.slice(0, pos),
      minDigit: 0,
      maxDigit: Number(hiStr[pos]) - 1,
      tail,
      metrics,
      key,
      out,
    });
  }
}

function _collectFixedLengthCandidates({
  lo,
  hi,
  length,
  metrics,
  key,
  out,
}: Readonly<{
  lo: number;
  hi: number;
  length: number;
  metrics: readonly DigitMetric[];
  key: "advance" | "width";
  out: Set<number>;
}>): void {
  out.add(lo);
  out.add(hi);
  const loStr = String(lo).padStart(length, "0");
  const hiStr = String(hi).padStart(length, "0");
  const maxDigit = _pickWidestDigit({ metrics, minDigit: 0, maxDigit: 9, key });
  const div = Array.from({ length }, (_, index) => {
    return index;
  }).find((index) => {
    return loStr[index] !== hiStr[index];
  });
  if (maxDigit === undefined || div === undefined) {
    return;
  }
  const fill = String(maxDigit);
  _addBoundaryBranch({
    prefix: loStr.slice(0, div),
    minDigit: Number(loStr[div]) + 1,
    maxDigit: Number(hiStr[div]) - 1,
    tail: fill.repeat(length - 1 - div),
    metrics,
    key,
    out,
  });
  _appendSuffixBranches({ loStr, hiStr, div, fill, metrics, key, out });
}

function _collectPositiveIntervalCandidates({
  minInt,
  maxInt,
  metrics,
}: Readonly<{
  minInt: number;
  maxInt: number;
  metrics: readonly DigitMetric[];
}>): number[] {
  if (maxInt < minInt) {
    return [];
  }
  const out = new Set<number>([minInt, maxInt]);
  const minLength = String(minInt).length;
  const maxLength = String(maxInt).length;
  for (let length = minLength; length <= maxLength; length += 1) {
    const lo = Math.max(minInt, length === 1 ? 0 : 10 ** (length - 1));
    const hi = Math.min(maxInt, 10 ** length - 1);
    if (lo <= hi) {
      (["advance", "width"] as const).forEach((key) => {
        _collectFixedLengthCandidates({ lo, hi, length, metrics, key, out });
      });
    }
  }
  return [...out];
}

function _collectScaledTexts({
  loInt,
  hiInt,
  scale,
  precision,
  metrics,
  texts,
}: Readonly<{
  loInt: number;
  hiInt: number;
  scale: number;
  precision: number;
  metrics: readonly DigitMetric[];
  texts: Set<string>;
}>): void {
  if (hiInt >= 0) {
    _collectPositiveIntervalCandidates({
      minInt: Math.max(0, loInt),
      maxInt: hiInt,
      metrics,
    }).forEach((candidate) => {
      texts.add(formatStageMetric({ value: candidate / scale, precision }));
    });
  }
  if (loInt < 0) {
    _collectPositiveIntervalCandidates({
      minInt: Math.max(1, -hiInt),
      maxInt: -loInt,
      metrics,
    }).forEach((candidate) => {
      texts.add(formatStageMetric({ value: -candidate / scale, precision }));
    });
  }
}

/**
 * Generates reachable formatted counter strings covering the widest possible
 * intermediate digits, signs, separators, and digit counts in `[from, to]`.
 */
export function getCounterRangeCandidates({
  from,
  to,
  precision,
  style,
}: Readonly<{
  from: number;
  to: number;
  precision: number;
  style: Readonly<TextStyle>;
}>): string[] {
  const metrics = _getDigitMetrics(style);
  const scale = 10 ** precision;
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const loText = formatStageMetric({ value: lo, precision });
  const hiText = formatStageMetric({ value: hi, precision });
  const maxScaled = Math.max(Math.abs(lo), Math.abs(hi)) * scale;
  if (!Number.isSafeInteger(Math.round(maxScaled))) {
    const widest = String(
      _pickWidestDigit({ metrics, minDigit: 0, maxDigit: 9, key: "advance" }) ??
        8,
    );
    return [
      ...new Set([
        loText,
        hiText,
        loText.replace(/\d/g, widest),
        hiText.replace(/\d/g, widest),
      ]),
    ];
  }
  const texts = new Set<string>([loText, hiText]);
  _collectScaledTexts({
    loInt: Math.round(lo * scale),
    hiInt: Math.round(hi * scale),
    scale,
    precision,
    metrics,
    texts,
  });
  return [...texts];
}
