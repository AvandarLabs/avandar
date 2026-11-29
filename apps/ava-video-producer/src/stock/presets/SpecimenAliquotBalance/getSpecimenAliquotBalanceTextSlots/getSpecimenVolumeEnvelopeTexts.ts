import { prop } from "@avandar/utils";
import { getTextBoundsFromRun } from "../../../../textMetrics/getTextBoundsFromRun";
import { getTextRunFromText } from "../../../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import type {
  TextRun,
  TextStyle,
} from "../../../../textMetrics/textMetrics.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";

type VolumeEnvelopeOptions = {
  slot: Readonly<WrappedTextSlot>;
  minimum: number;
  maximum: number;
};

type ExtremumEntry = Readonly<{
  text: string;
  score: number;
}>;

type WitnessAccumulator = Readonly<{
  extrema: readonly ExtremumEntry[];
  failure: string | undefined;
}>;

function _getCandidateScores(
  slot: Readonly<WrappedTextSlot>,
  run: Readonly<TextRun>,
): readonly number[] {
  const bounds = getTextBoundsFromRun({
    run,
    anchor: slot.anchor ?? "start",
    baseline: slot.y,
  });
  return [
    run.advance,
    -run.advance,
    -bounds.xMin,
    bounds.xMax,
    -bounds.yMin,
    bounds.yMax,
  ];
}

function _updateExtrema(
  current: readonly ExtremumEntry[],
  text: string,
  scores: readonly number[],
): readonly ExtremumEntry[] {
  return scores.map((score, index) => {
    const existing = current[index];
    return !existing || score > existing.score ? { text, score } : existing;
  });
}

function _selectWitnesses(
  slot: Readonly<WrappedTextSlot>,
  candidates: readonly string[],
  style: Readonly<TextStyle>,
): readonly string[] {
  const collected = candidates.reduce<WitnessAccumulator>(
    (accumulator, text) => {
      const run = getTextRunFromText({ text, style });
      if (!run.ok) {
        return accumulator.failure
          ? accumulator
          : { ...accumulator, failure: text };
      }
      const scores = _getCandidateScores(slot, run.value);
      return {
        ...accumulator,
        extrema: _updateExtrema(accumulator.extrema, text, scores),
      };
    },
    { extrema: [], failure: undefined },
  );
  return [
    ...new Set([
      ...collected.extrema.map(prop("text")),
      ...(collected.failure ? [collected.failure] : []),
    ]),
  ];
}

/**
 * Returns a bounded, frame-invariant set of `.toFixed(1)` witness strings
 * covering every tenth in `[minimum, maximum]` for a generic volume slot.
 */
export function getSpecimenVolumeEnvelopeTexts(
  options: Readonly<VolumeEnvelopeOptions>,
): readonly string[] | undefined {
  const { slot, minimum, maximum } = options;
  const lowTenth = Math.round(Math.min(minimum, maximum) * 10);
  const highTenth = Math.round(Math.max(minimum, maximum) * 10);
  const lowText = (lowTenth / 10).toFixed(1);
  const highText = (highTenth / 10).toFixed(1);
  const resolved = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  if (!resolved.ok || resolved.value.profile === "classic") {
    return [...new Set([lowText, highText])];
  }
  const candidates = Array.from(
    { length: highTenth - lowTenth + 1 },
    (_unused, offset) => {
      return ((lowTenth + offset) / 10).toFixed(1);
    },
  );
  return [
    ...new Set([
      lowText,
      highText,
      ..._selectWitnesses(slot, candidates, resolved.value),
    ]),
  ];
}
