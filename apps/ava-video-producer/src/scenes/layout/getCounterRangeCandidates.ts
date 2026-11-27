import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { formatStageMetric } from "./formatStageMetric";
import type { TextStyle } from "../../textMetrics/textMetrics.types";

type DigitMetric = { digit: number; advance: number; width: number };
type DigitMetricKey = "advance" | "width";

type WidestDigitOptions = {
  metrics: readonly DigitMetric[];
  minDigit: number;
  maxDigit: number;
  key: DigitMetricKey;
};

type BoundaryBranchOptions = {
  prefix: string;
  minDigit: number;
  maxDigit: number;
  tail: string;
  metrics: readonly DigitMetric[];
  key: DigitMetricKey;
  candidates: Set<number>;
};

type SuffixBranchOptions = {
  lowDigits: string;
  highDigits: string;
  firstDiffIndex: number;
  fillDigit: string;
  metrics: readonly DigitMetric[];
  key: DigitMetricKey;
  candidates: Set<number>;
};

type FixedLengthOptions = {
  low: number;
  high: number;
  digitCount: number;
  metrics: readonly DigitMetric[];
  key: DigitMetricKey;
  candidates: Set<number>;
};

type PositiveIntervalOptions = {
  minScaled: number;
  maxScaled: number;
  metrics: readonly DigitMetric[];
};

type ScaledTextsOptions = {
  lowScaled: number;
  highScaled: number;
  scale: number;
  precision: number;
  metrics: readonly DigitMetric[];
  texts: Set<string>;
};

type CounterRangeCandidatesOptions = {
  from: number;
  to: number;
  precision: number;
  style: Readonly<TextStyle>;
};

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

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

function _pickWidestDigit(
  options: Readonly<WidestDigitOptions>,
): number | undefined {
  const { metrics, minDigit, maxDigit, key } = options;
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

function _addBoundaryBranch(options: Readonly<BoundaryBranchOptions>): void {
  const { prefix, minDigit, maxDigit, tail, metrics, key, candidates } =
    options;
  const chosen = _pickWidestDigit({ metrics, minDigit, maxDigit, key });
  if (chosen !== undefined) {
    candidates.add(Number(`${prefix}${chosen}${tail}`));
  }
}

function _appendSuffixBranches(options: Readonly<SuffixBranchOptions>): void {
  const {
    lowDigits,
    highDigits,
    firstDiffIndex,
    fillDigit,
    metrics,
    key,
    candidates,
  } = options;
  const digitCount = lowDigits.length;
  const positions = Array.from(
    { length: Math.max(0, digitCount - firstDiffIndex - 1) },
    (_, offset) => {
      return firstDiffIndex + 1 + offset;
    },
  );
  positions.forEach((digitIndex) => {
    const tail = fillDigit.repeat(digitCount - 1 - digitIndex);
    _addBoundaryBranch({
      prefix: lowDigits.slice(0, digitIndex),
      minDigit: Number(lowDigits[digitIndex]) + 1,
      maxDigit: 9,
      tail,
      metrics,
      key,
      candidates,
    });
    _addBoundaryBranch({
      prefix: highDigits.slice(0, digitIndex),
      minDigit: 0,
      maxDigit: Number(highDigits[digitIndex]) - 1,
      tail,
      metrics,
      key,
      candidates,
    });
  });
}

function _collectFixedLengthCandidates(
  options: Readonly<FixedLengthOptions>,
): void {
  const { low, high, digitCount, metrics, key, candidates } = options;
  candidates.add(low);
  candidates.add(high);
  const lowDigits = String(low).padStart(digitCount, "0");
  const highDigits = String(high).padStart(digitCount, "0");
  const maxDigit = _pickWidestDigit({ metrics, minDigit: 0, maxDigit: 9, key });
  const firstDiffIndex = Array.from({ length: digitCount }, (_, index) => {
    return index;
  }).find((index) => {
    return lowDigits[index] !== highDigits[index];
  });
  if (maxDigit === undefined || firstDiffIndex === undefined) {
    return;
  }
  const fillDigit = String(maxDigit);
  _addBoundaryBranch({
    prefix: lowDigits.slice(0, firstDiffIndex),
    minDigit: Number(lowDigits[firstDiffIndex]) + 1,
    maxDigit: Number(highDigits[firstDiffIndex]) - 1,
    tail: fillDigit.repeat(digitCount - 1 - firstDiffIndex),
    metrics,
    key,
    candidates,
  });
  _appendSuffixBranches({
    lowDigits,
    highDigits,
    firstDiffIndex,
    fillDigit,
    metrics,
    key,
    candidates,
  });
}

function _collectPositiveIntervalCandidates(
  options: Readonly<PositiveIntervalOptions>,
): number[] {
  const { minScaled, maxScaled, metrics } = options;
  if (maxScaled < minScaled) {
    return [];
  }
  const candidates = new Set<number>([minScaled, maxScaled]);
  const minLength = String(minScaled).length;
  const maxLength = String(maxScaled).length;
  const lengths = Array.from(
    { length: maxLength - minLength + 1 },
    (_, offset) => {
      return minLength + offset;
    },
  );
  lengths.forEach((digitCount) => {
    const low = Math.max(
      minScaled,
      digitCount === 1 ? 0 : 10 ** (digitCount - 1),
    );
    const high = Math.min(maxScaled, 10 ** digitCount - 1);
    if (low <= high) {
      (["advance", "width"] as const).forEach((key) => {
        _collectFixedLengthCandidates({
          low,
          high,
          digitCount,
          metrics,
          key,
          candidates,
        });
      });
    }
  });
  return [...candidates];
}

function _collectScaledTexts(options: Readonly<ScaledTextsOptions>): void {
  const { lowScaled, highScaled, scale, precision, metrics, texts } = options;
  if (highScaled >= 0) {
    _collectPositiveIntervalCandidates({
      minScaled: Math.max(0, lowScaled),
      maxScaled: highScaled,
      metrics,
    }).forEach((candidate) => {
      texts.add(formatStageMetric({ value: candidate / scale, precision }));
    });
  }
  if (lowScaled < 0) {
    _collectPositiveIntervalCandidates({
      minScaled: Math.max(1, -highScaled),
      maxScaled: -lowScaled,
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
export function getCounterRangeCandidates(
  options: Readonly<CounterRangeCandidatesOptions>,
): string[] {
  const { from, to, precision, style } = options;
  const metrics = _getDigitMetrics(style);
  const scale = 10 ** precision;
  const low = Math.min(from, to);
  const high = Math.max(from, to);
  const lowText = formatStageMetric({ value: low, precision });
  const highText = formatStageMetric({ value: high, precision });
  const lowRounded = Number(low.toFixed(precision));
  const highRounded = Number(high.toFixed(precision));
  const maxScaled =
    Math.max(Math.abs(lowRounded), Math.abs(highRounded)) * scale;
  if (!Number.isSafeInteger(Math.round(maxScaled))) {
    const widest = String(
      _pickWidestDigit({ metrics, minDigit: 0, maxDigit: 9, key: "advance" }) ??
        8,
    );
    return [
      ...new Set([
        lowText,
        highText,
        lowText.replace(/\d/g, widest),
        highText.replace(/\d/g, widest),
      ]),
    ];
  }
  const texts = new Set<string>([lowText, highText]);
  _collectScaledTexts({
    lowScaled: Math.round(lowRounded * scale),
    highScaled: Math.round(highRounded * scale),
    scale,
    precision,
    metrics,
    texts,
  });
  return [...texts];
}
