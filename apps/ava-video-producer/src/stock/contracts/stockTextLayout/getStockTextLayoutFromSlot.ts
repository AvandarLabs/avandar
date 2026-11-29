import { ClassicTextMetrics } from "../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getIssuesFromLayoutConstraints } from "../../../textMetrics/getIssuesFromLayoutConstraints";
import { getTextLayoutFromText } from "../../../textMetrics/getTextLayoutFromText";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import {
  getClassicStockTextFailure,
  getClassicStockTextLayout,
} from "./getClassicStockTextLayout";
import {
  getSingleLineBoundsInputIssues,
  getSingleLineBoundsIssues,
} from "./getSingleLineBoundsIssues";
import { getSingleLineTextEnvelope } from "./getSingleLineTextEnvelope";
import { getSingleLineTextLayout } from "./getSingleLineTextLayout";
import { getTextSlotIssue } from "./getTextSlotIssue";
import type {
  TextIssue,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { StockTextLayoutResult, TextSlot } from "./stockTextLayout.types";

function _getInputIssues(slot: TextSlot): TextIssue[] {
  const coordinates = (["x", "y"] as const)
    .filter((field) => {
      return !Number.isFinite(slot[field]);
    })
    .map((field) => {
      return { reason: "invalid-input" as const, field };
    });
  const tokenPolicy: TextIssue[] =
    slot.policy !== "single-line" &&
    slot.preserveTokens &&
    (!Number.isFinite(slot.preserveTokens.lineGap) ||
      slot.preserveTokens.lineGap < 0)
      ? [{ reason: "invalid-input", field: "preserveTokens.lineGap" }]
      : [];
  const constraints = getIssuesFromLayoutConstraints({
    ...slot,
    preserveTokens:
      slot.policy !== "single-line" && Boolean(slot.preserveTokens),
    maxLines: slot.policy === "single-line" ? 1 : slot.maxLines,
  });
  return [
    ...coordinates,
    ..._getParagraphIssues(slot),
    ...tokenPolicy,
    ...constraints,
    ..._getReferenceIssues(slot),
  ];
}

function _getParagraphIssues(slot: TextSlot): TextIssue[] {
  if (
    slot.policy !== "single-line" ||
    slot.displayPolicy === "literal-data" ||
    !/[\r\n]/u.test(slot.text)
  ) {
    return [];
  }
  if (
    slot.classicValidation?.policy === "unbounded" &&
    slot.classicValidation.allowParagraphs
  ) {
    const resolved = getTextStyleFromTypeStyle({
      role: slot.role,
      sizePx: slot.fontSize,
      defaultLineHeight: 1.3,
    });
    if (resolved.ok && resolved.value.profile === "classic") {
      return [];
    }
  }
  return [{ reason: "invalid-input", field: "single-line" }];
}

function _getReferenceIssues(slot: TextSlot): TextIssue[] {
  if (slot.policy !== "single-line" || slot.classicReference === undefined) {
    return [];
  }
  const reference = slot.classicReference;
  return reference !== null &&
    typeof reference === "object" &&
    ["arial", "courier"].includes(reference.fontId) &&
    Number.isFinite(reference.fontSize) &&
    reference.fontSize > 0 &&
    (reference.width === undefined ||
      (Number.isFinite(reference.width) && reference.width > 0))
    ? []
    : [{ reason: "invalid-input", field: "classicReference" }];
}

function _getFailure(
  slot: TextSlot,
  issues: readonly TextIssue[],
): StockTextLayoutResult {
  return {
    ok: false,
    issues: issues.map((issue) => {
      return getTextSlotIssue(slot, issue);
    }),
  };
}

/**
 * Resolves declared wrapping or literal single-line slots for preflight and
 * drawing. Generic line-box baselines translate by slot.y minus the first
 * baseline. Anchors shift each complete line by its measured run advance.
 */
export function getStockTextLayoutFromSlot(
  slot: TextSlot,
): StockTextLayoutResult {
  const inputIssues = _getInputIssues(slot);
  if (inputIssues.length) {
    return _getFailure(slot, inputIssues);
  }
  if (slot.policy !== "single-line" && !slot.preserveTokens) {
    try {
      ClassicTextMetrics.wrapStockText({ ...slot, text: "" });
    } catch (error) {
      return getClassicStockTextFailure(slot, error);
    }
  }
  const resolved = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  if (!resolved.ok) {
    return _getFailure(slot, resolved.issues);
  }
  const selectedStyle =
    resolved.value.profile === "generic" &&
    slot.policy === "single-line" &&
    slot.displayPolicy === "literal-data"
      ? { ...resolved.value, textTransform: "none" as const }
      : resolved.value;
  const style =
    slot.policy !== "single-line" && slot.preserveTokens
      ? {
          ...selectedStyle,
          lineHeight: slot.fontSize + slot.preserveTokens.lineGap,
        }
      : selectedStyle;
  if (style.profile === "classic") {
    return getClassicStockTextLayout(slot, style);
  }
  return _getGenericLayout(slot, style);
}

function _getGenericLayout(
  slot: TextSlot,
  style: Readonly<TextStyle>,
): StockTextLayoutResult {
  if (slot.unsupportedNumericDomain) {
    return _getFailure(slot, [
      { reason: "unsupported-numeric-domain", field: "numeric-domain" },
    ]);
  }
  if (slot.policy !== "single-line" && slot.unsupportedGeometry) {
    return _getFailure(slot, [
      {
        reason: "unsupported-geometry",
        field:
          slot.unsupportedGeometryField ??
          (slot.unsupportedGeometry === "rough-edge"
            ? "components.Edge.sketch"
            : slot.unsupportedGeometry === "text-effect"
              ? "text-effect"
              : slot.unsupportedGeometry === "scale-arrive"
                ? "motion.entranceStyle"
                : slot.unsupportedGeometry === "legacy-neighbor"
                  ? "legacy-neighbor"
                  : slot.unsupportedGeometry === "rough-shape"
                    ? "sketch.shape"
                    : "sketch.box"),
      },
    ]);
  }
  const boundsInputIssues =
    slot.policy === "single-line" ? [] : getSingleLineBoundsInputIssues(slot);
  if (boundsInputIssues.length) {
    return _getFailure(slot, boundsInputIssues);
  }
  const measured =
    slot.policy === "single-line"
      ? getSingleLineTextLayout(slot, style)
      : getTextLayoutFromText({
          text: slot.text,
          style,
          constraints: {
            width: slot.width,
            height: slot.height,
            maxLines: slot.maxLines,
            normalizeWhitespace: slot.normalizeWhitespace,
            breakLongWords: slot.breakLongWords,
            preserveTokens: Boolean(slot.preserveTokens),
          },
        });
  if (!measured.ok) {
    return _getFailure(slot, measured.issues);
  }
  const boundsIssues =
    slot.policy === "single-line"
      ? []
      : getSingleLineBoundsIssues(slot, measured.value);
  if (boundsIssues.length) {
    return _getFailure(slot, boundsIssues);
  }
  const envelope = getSingleLineTextEnvelope(slot, style, measured.value);
  if (!envelope.ok) {
    return _getFailure(slot, envelope.issues);
  }
  return {
    ok: true,
    value: {
      profile: "generic",
      slot,
      style,
      layout: measured.value,
      ...(envelope.value ? { envelope: envelope.value } : {}),
      width: measured.value.width,
      height: measured.value.height,
    },
  };
}
