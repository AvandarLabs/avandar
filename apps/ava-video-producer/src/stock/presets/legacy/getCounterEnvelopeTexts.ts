import { isDefined, prop } from "@avandar/utils";
import { getCachedTextCalculation } from "../../../textMetrics/getCachedTextCalculation";
import { getTextRunFromText } from "../../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

type Candidate = Readonly<{ digits: string; text: string; tight: boolean }>;
/**
 * The actual integer-only chart format. Units are appended without
 * modification.
 */
export function buildChartCounterText(
  value: number,
  unit = "",
  grouped = false,
): string {
  return `${grouped ? value.toLocaleString("en-US") : String(value)}${unit}`;
}
function _getCachedWitnesses(
  options: WitnessOptions & Readonly<{ slot: SingleLineTextSlot }>,
): readonly string[] {
  const { slot, style, ...range } = options;
  const cached = getCachedTextCalculation({
    namespace: "chart-counter-envelope",
    input: {
      ...range,
      role: slot.role,
      fontSize: slot.fontSize,
      source: style.font.assetSha256,
      metrics: style.metricsSha256,
      fallbacks: style.fallbacks?.map(prop("binding")),
    },
    calculate: () => {
      return { ok: true, value: _getWitnesses({ ...range, style }) };
    },
  });
  if (!cached.ok) {
    throw new Error("Counter envelope cache failed");
  }
  return cached.value;
}

function _getWitnesses({
  minimum,
  maximum,
  hasNegativeZero,
  unit,
  grouped,
  style,
}: WitnessOptions): readonly string[] {
  const zero: Candidate = { digits: "0", text: "0", tight: false };
  const boundCandidates = (
    [
      [maximum, ""],
      [-minimum, "-"],
    ] as const
  ).flatMap(([bound, sign]) => {
    const boundText = String(bound);
    return Array.from({ length: boundText.length }, (_, offset) => {
      const length = offset + 1;
      const limit =
        length === boundText.length ? boundText : "9".repeat(length);
      return _getLengthCandidates({ limit, grouped, style, sign });
    }).flat();
  });
  const candidates: Candidate[] = [
    zero,
    ...(hasNegativeZero ? [{ ...zero, digits: "-0", text: "-0" }] : []),
    ...boundCandidates,
  ];
  return _getFormattedWitnesses({ candidates, unit, grouped, style });
}

function _getLengthCandidates({
  limit,
  grouped,
  style,
  sign,
}: Readonly<{
  limit: string;
  grouped: boolean;
  style: TextStyle;
  sign: string;
}>): Candidate[] {
  return Array.from({ length: limit.length }, (_, index) => {
    return index;
  }).reduce<Candidate[]>(
    (candidates, index) => {
      const expanded = candidates.flatMap((candidate) => {
        const lastDigit = candidate.tight ? Number(limit[index]) : 9;
        return Array.from(
          { length: Math.max(0, lastDigit - (index === 0 ? 1 : 0) + 1) },
          (_, offset) => {
            const digit = offset + (index === 0 ? 1 : 0);
            const separator =
              grouped && index > 0 && (limit.length - index) % 3 === 0
                ? ","
                : "";
            return {
              digits: `${candidate.digits}${digit}`,
              text: `${candidate.text}${separator}${digit}`,
              tight: candidate.tight && digit === lastDigit,
            };
          },
        );
      });
      return [false, true].flatMap((tight) => {
        return _retainExtrema({
          candidates: expanded.filter((candidate) => {
            return candidate.tight === tight;
          }),
          style,
        });
      });
    },
    [{ digits: sign, text: sign, tight: true }],
  );
}

function _getScores(run: TextRun): readonly number[] {
  return [
    -run.advance,
    run.advance,
    -(run.inkBounds?.xMin ?? 0),
    run.inkBounds?.xMax ?? 0,
    -(run.inkBounds?.yMin ?? 0),
    run.inkBounds?.yMax ?? 0,
  ];
}

function _pickObjectiveWinner({
  measured,
  objective,
}: Readonly<{ measured: readonly MeasuredCandidate[]; objective: number }>):
  | Candidate
  | undefined {
  return measured.reduce<MeasuredCandidate | undefined>((best, entry) => {
    if (!entry.run.ok) {
      return best;
    }
    return !best ||
      !best.run.ok ||
      _getScores(entry.run.value)[objective] >
        _getScores(best.run.value)[objective]
      ? entry
      : best;
  }, undefined)?.candidate;
}

function _retainExtrema({
  candidates,
  style,
}: Readonly<{
  candidates: readonly Candidate[];
  style: TextStyle;
}>): Candidate[] {
  const measured = candidates.map((candidate) => {
    return {
      candidate,
      run: getTextRunFromText({ text: candidate.text, style }),
    };
  });
  // Unsupported copy remains a legal witness so the canonical slot reports it.
  const failures = measured
    .filter((entry) => {
      return !entry.run.ok;
    })
    .map(prop("candidate"));
  if (failures.length) {
    return failures.slice(0, 1);
  }
  const winners = Array.from({ length: 6 }, (_, objective) => {
    return _pickObjectiveWinner({ measured, objective });
  }).filter(isDefined);
  return [
    ...new Map(
      winners.map((candidate) => {
        return [candidate.digits, candidate];
      }),
    ).values(),
  ];
}

function _getFormattedWitnesses({
  candidates,
  unit,
  grouped,
  style,
}: Readonly<{
  candidates: readonly Candidate[];
  unit: string;
  grouped: boolean;
  style: TextStyle;
}>): readonly string[] {
  return [
    ...new Set(
      _retainExtrema({
        candidates: candidates.map((candidate) => {
          return {
            ...candidate,
            text: buildChartCounterText(
              Number(candidate.digits),
              unit,
              grouped,
            ),
          };
        }),
        style,
      }).map(prop("text")),
    ),
  ];
}

type GetCounterEnvelopeTextsOptions = {
  maximum: number;
  minimum?: number;
  hasNegativeZero?: boolean;
  unit?: string;
  grouped?: boolean;
  slot: SingleLineTextSlot;
};

/**
 * Formatter witnesses over a signed interval containing zero, at most seven
 * digits. The interval may conservatively bound correlated motion phases.
 * With context-free glyph advances, each continuation depends on a prefix only
 * through its advance and four ink edges. Both advance extrema are retained:
 * negative tracking can move later ink left. Tightness enforces the upper
 * bound.
 * Group separators are inserted at their actual fixed positions for each
 * length.
 */
export function getCounterEnvelopeTexts({
  maximum,
  minimum = 0,
  hasNegativeZero = false,
  unit = "",
  grouped = false,
  slot,
}: Readonly<GetCounterEnvelopeTextsOptions>): readonly string[] | undefined {
  if ((slot.anchor ?? "start") !== "start") {
    throw new Error("Chart counter envelopes require a start anchor");
  }
  const resolved = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     The widest counter texts are picked by exact glyph widths. Classic has
     none and checks only the value on screen. */
  if (!resolved.ok || resolved.value.profile === "classic") {
    return undefined;
  }
  if (
    ![minimum, maximum].every(Number.isSafeInteger) ||
    minimum > 0 ||
    maximum < 0 ||
    Math.max(-minimum, maximum) > 9999999
  ) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input counterRange`);
  }
  return _getCachedWitnesses({
    minimum,
    maximum,
    hasNegativeZero,
    unit,
    grouped,
    slot,
    style: resolved.value,
  });
}
type WitnessOptions = Readonly<{
  minimum: number;
  maximum: number;
  hasNegativeZero: boolean;
  unit: string;
  grouped: boolean;
  style: TextStyle;
}>;

type MeasuredCandidate = {
  candidate: Candidate;
  run: ReturnType<typeof getTextRunFromText>;
};
