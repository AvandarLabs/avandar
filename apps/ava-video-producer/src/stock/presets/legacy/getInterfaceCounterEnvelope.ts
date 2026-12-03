import { prop } from "@avandar/utils";
import { getCachedTextCalculation } from "../../../textMetrics/getCachedTextCalculation";
import { getTextBoundsFromRun } from "../../../textMetrics/getTextBoundsFromRun";
import { getTextLayoutFromLines } from "../../../textMetrics/getTextLayoutFromLines";
import { getTextRunFromText } from "../../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

function _getScores(
  slot: SingleLineTextSlot,
  run: TextRun,
  style: TextStyle,
): readonly number[] {
  const anchored = getTextBoundsFromRun({
    run,
    anchor: slot.anchor ?? "start",
    baseline: 0,
  });
  const layout = getTextLayoutFromLines({
    text: run.originalText,
    style,
    wrapped: [{ run, start: 0, end: run.originalText.length }],
  });
  const bounds = layout.bounds;
  const ink = layout.inkBounds;
  return [
    run.advance,
    -anchored.xMin,
    anchored.xMax,
    -anchored.yMin,
    anchored.yMax,
    anchored.width,
    -bounds.xMin,
    bounds.xMax,
    -bounds.yMin,
    bounds.yMax,
    -(ink?.xMin ?? 0),
    ink?.xMax ?? 0,
    -(ink?.yMin ?? 0),
    ink?.yMax ?? 0,
  ];
}

function _getWitnesses(
  slot: SingleLineTextSlot,
  texts: readonly string[],
  style: Parameters<typeof getTextRunFromText>[0]["style"],
): string[] {
  const entries = texts.map((text) => {
    const run = getTextRunFromText({ text, style });
    if (!run.ok) {
      return { text, scores: undefined };
    }
    return { text, scores: _getScores(slot, run.value, style) };
  });
  const unsupported = entries.find((entry) => {
    return !entry.scores;
  });
  if (unsupported) {
    return [unsupported.text];
  }
  return [
    ...new Set(
      Array.from({ length: 14 }, (_, index) => {
        return entries.reduce((best, entry) => {
          return (entry.scores?.[index] ?? -Infinity) >
            (best.scores?.[index] ?? -Infinity)
            ? entry
            : best;
        }).text;
      }),
    ),
  ];
}

function _getCachedWitnesses(
  slot: SingleLineTextSlot,
  minimum: number,
  maximum: number,
  unit: string,
  style: TextStyle,
): string[] {
  const cached = getCachedTextCalculation({
    namespace: "interface-counter-envelope",
    input: {
      minimum,
      maximum,
      unit,
      anchor: slot.anchor ?? "start",
      role: slot.role,
      fontSize: slot.fontSize,
      source: style.font.assetSha256,
      metrics: style.metricsSha256,
      features: style.features,
      fallbacks: style.fallbacks?.map(prop("binding")),
    },
    calculate: () => {
      const texts = Array.from(
        { length: maximum - minimum + 1 },
        (_, index) => {
          return `${minimum + index}${unit}`;
        },
      );
      return { ok: true, value: _getWitnesses(slot, texts, style) };
    },
  });
  if (!cached.ok) {
    throw new Error(
      `${slot.item}/${slot.slotId}: counter envelope cache failed`,
    );
  }
  return cached.value;
}

/**
 * Reserves full integer paint for getDotMatrixTextSlots and
 * getStatusCycleTextSlots, whose validated targets are at most 100. Anchored,
 * line-box and ink extrema cover themed overshoot without frame sampling.
 */
export function getInterfaceCounterEnvelope({
  slot,
  theme,
  maximum,
  kind,
  unit = "",
}: Readonly<{
  slot: SingleLineTextSlot;
  theme: ResolvedVideoTheme;
  maximum: number;
  kind: "reveal" | "travel";
  unit?: string;
}>): string[] | undefined {
  const style = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  if (!style.ok || style.value.profile === "classic") {
    return undefined;
  }
  const motion = theme.semantic.motion;
  const easing =
    motion.easingProfile === "authored"
      ? motion[kind].easing
      : motion.easingProfiles[motion.easingProfile];
  if (!easing) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input counterRange`);
  }
  const ordinates =
    "powerInOut" in easing ? [0, 1] : [0, 1, easing[1], easing[3]];
  const minimum = Math.round(maximum * Math.min(...ordinates));
  const upper = Math.round(maximum * Math.max(...ordinates));
  return _getCachedWitnesses(slot, minimum, upper, unit, style.value);
}
