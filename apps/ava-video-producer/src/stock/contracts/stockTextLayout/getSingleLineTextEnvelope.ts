import { isDefined, prop } from "@avandar/utils";
import { getTextLayoutFromText } from "../../../textMetrics/getTextLayoutFromText";
import { getUnionFromBounds } from "../../../textMetrics/getUnionFromBounds";
import { getSingleLineBoundsIssues } from "./getSingleLineBoundsIssues";
import { getSingleLineTextLayout } from "./getSingleLineTextLayout";
import type {
  Result,
  TextBounds,
  TextLayout,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { TextSlot } from "./stockTextLayout.types";

type Envelope = Readonly<{
  bounds: TextBounds;
  inkBounds?: TextBounds;
  width: number;
  height: number;
}>;

function _hasInvalidEnvelopeTexts(slot: TextSlot): boolean {
  return (
    !Array.isArray(slot.envelopeTexts) ||
    slot.envelopeTexts.length > 64 ||
    slot.envelopeTexts.some((text) => {
      return (
        typeof text !== "string" ||
        (slot.policy === "single-line" &&
          slot.displayPolicy !== "literal-data" &&
          /[\r\n]/u.test(text))
      );
    })
  );
}

function _getWitness({
  slot,
  style,
}: Readonly<{
  slot: TextSlot;
  style: Readonly<TextStyle>;
}>): Result<TextLayout> {
  if (slot.policy === "single-line") {
    return getSingleLineTextLayout(slot, style);
  }
  const measured = getTextLayoutFromText({
    text: slot.text,
    style,
    constraints: {
      width: slot.width,
      height: slot.height,
      maxLines: slot.maxLines,
      normalizeWhitespace: slot.normalizeWhitespace,
      breakLongWords: slot.breakLongWords,
    },
  });
  if (!measured.ok) {
    return measured;
  }
  const issues = getSingleLineBoundsIssues(slot, measured.value);
  return issues.length ? { ok: false, issues } : measured;
}

function _buildCheckedEnvelope({
  slot,
  layouts,
}: Readonly<{
  slot: TextSlot;
  layouts: readonly TextLayout[];
}>): Result<Envelope> {
  const bounds = getUnionFromBounds(layouts.map(prop("bounds")))!;
  const inkBounds =
    getUnionFromBounds(layouts.map(prop("inkBounds")).filter(isDefined)) ??
    undefined;
  const reason =
    bounds.width > slot.width
      ? "word-overflow"
      : slot.height !== undefined && bounds.height > slot.height
        ? "height-overflow"
        : undefined;
  if (reason) {
    return {
      ok: false,
      issues: [
        {
          reason,
          field: "envelopeTexts",
          requiredWidth: bounds.width,
          requiredHeight: bounds.height,
          requiredLines: Math.max(
            ...layouts.map((layout) => {
              return layout.lines.length;
            }),
          ),
        },
      ],
    };
  }
  return {
    ok: true,
    value: { bounds, inkBounds, width: bounds.width, height: bounds.height },
  };
}

/**
 * Checks bounded legal animation witnesses without replacing the painted
 * run.
 */
export function getSingleLineTextEnvelope(
  slot: TextSlot,
  style: Readonly<TextStyle>,
  primary: TextLayout,
): Result<Envelope | undefined> {
  if (slot.envelopeTexts === undefined) {
    return { ok: true, value: undefined };
  }
  if (_hasInvalidEnvelopeTexts(slot)) {
    return {
      ok: false,
      issues: [{ reason: "invalid-input", field: "envelopeTexts" }],
    };
  }
  const results = slot.envelopeTexts.map((text) => {
    return _getWitness({
      slot: { ...slot, text, envelopeTexts: undefined },
      style,
    });
  });
  const issues = results.flatMap((result) => {
    return result.ok ? [] : result.issues;
  });
  if (issues.length) {
    return { ok: false, issues };
  }
  const layouts = [
    primary,
    ...results.flatMap((result) => {
      return result.ok ? [result.value] : [];
    }),
  ];
  return _buildCheckedEnvelope({ slot, layouts });
}
