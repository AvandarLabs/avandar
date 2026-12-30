import { prop } from "@avandar/utils";
import { getCachedTextCalculation } from "../../../../textMetrics/getCachedTextCalculation";
import { getTextRunFromText } from "../../../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getChartMotionProgressBounds } from "../../legacy/getChartCounterRange";
import type {
  Result,
  TextRun,
  TextStyle,
} from "../../../../textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../KernelDensitySpread.schema";

type Range = Readonly<{ minimum: number; maximum: number }>;

type RadiusExtremum = Readonly<{ text: string; value: number }>;

type WitnessState = Readonly<{
  extrema: readonly RadiusExtremum[];
  failure: string | undefined;
}>;

/** Preserves KernelDensitySpreadLabels' significant-digit number formatting. */
export function getKernelRadiusTextFromRadius(radius: number): string {
  return String(Number(radius.toPrecision(3)));
}

/**
 * Enumerates a finite superset of precision-three outputs for positive radii.
 * Each intersected decimal magnitude admits all 901 rounded coefficients,
 * including its carry. Number performs the renderer's zero/exponent stripping.
 */
export function getKernelRadiusTextsFromRange(
  range: Range,
): Result<readonly string[]> {
  if (
    !Number.isFinite(range.minimum) ||
    !Number.isFinite(range.maximum) ||
    range.minimum < 1e-6 ||
    range.maximum >= 1e21 ||
    range.minimum > range.maximum
  ) {
    return {
      ok: false,
      issues: [
        { reason: "unsupported-numeric-domain", field: "numeric-domain" },
      ],
    };
  }
  const lower = Number(range.minimum.toExponential().split("e")[1]);
  const upper = Number(range.maximum.toExponential().split("e")[1]);
  return {
    ok: true,
    value: [
      ...new Set(
        Array.from({ length: upper - lower + 1 }, (_, index) => {
          return Array.from(
            { length: 901 },
            (_unusedCoefficient, coefficient) => {
              return String(
                Number(`${coefficient + 100}e${lower + index - 2}`),
              );
            },
          );
        }).flat(),
      ),
    ],
  };
}

function _extrema({
  selected,
  text,
  run,
}: Readonly<{
  selected: readonly RadiusExtremum[];
  text: string;
  run: TextRun;
}>): RadiusExtremum[] {
  const values = [
    run.advance,
    -run.advance,
    -run.bounds.xMin,
    run.bounds.xMax,
    -run.bounds.yMin,
    run.bounds.yMax,
  ];
  return values.map((value, index) => {
    return !selected[index] || value > selected[index].value
      ? { text, value }
      : selected[index];
  });
}

function _witnessTexts({
  texts,
  style,
}: Readonly<{
  texts: readonly string[];
  style: Readonly<TextStyle>;
}>): readonly string[] {
  const initialWitnesses: WitnessState = { extrema: [], failure: undefined };
  const witnesses = texts.reduce<WitnessState>((selected, text) => {
    const run = getTextRunFromText({ text, style });
    if (!run.ok) {
      return selected.failure ? selected : { ...selected, failure: text };
    }
    return {
      ...selected,
      extrema: _extrema({ selected: selected.extrema, text, run: run.value }),
    };
  }, initialWitnesses);
  return [
    ...new Set([
      ...witnesses.extrema.map(prop("text")),
      ...(witnesses.failure ? [witnesses.failure] : []),
    ]),
  ];
}

function _cachedWitnesses({
  slot,
  range,
  texts,
  style,
}: Readonly<{
  slot: WrappedTextSlot;
  range: Range;
  texts: readonly string[];
  style: Readonly<TextStyle>;
}>): readonly string[] {
  const result = getCachedTextCalculation({
    namespace: "kernel-radius-envelope",
    input: {
      ...range,
      role: slot.role,
      fontSize: slot.fontSize,
      source: style.font.assetSha256,
      metrics: style.metricsSha256,
      features: style.features,
      fallbacks: style.fallbacks?.map(prop("binding")),
    },
    calculate: () => {
      return { ok: true, value: _witnessTexts({ texts, style }) };
    },
  });
  if (!result.ok) {
    throw new Error("Kernel radius envelope cache failed");
  }
  return result.value;
}

/** Adds a bounded geometric certificate for every formatted radius state. */
export function withKernelRadiusEnvelope(
  slot: WrappedTextSlot,
  input: Input,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const progress = getChartMotionProgressBounds(theme, "travel");
  const values = [progress.minimum, progress.maximum].map((value) => {
    return (
      input.radii.initial + (input.radii.final - input.radii.initial) * value
    );
  });
  const range = { minimum: Math.min(...values), maximum: Math.max(...values) };
  const texts = getKernelRadiusTextsFromRange(range);
  if (!texts.ok) {
    return { ...slot, unsupportedNumericDomain: range };
  }
  const style = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     The widest radius texts are picked by exact glyph widths. Classic has none
     and checks only the value on screen. */
  if (!style.ok || style.value.profile === "classic") {
    return slot;
  }
  return {
    ...slot,
    envelopeTexts: _cachedWitnesses({
      slot,
      range,
      texts: texts.value,
      style: style.value,
    }),
  };
}
