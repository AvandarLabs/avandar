import { ClassicTextMetrics } from "../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getIssuesFromLayoutConstraints } from "../../../textMetrics/getIssuesFromLayoutConstraints";
import { getTextLayoutFromText } from "../../../textMetrics/getTextLayoutFromText";
import { makeContentIds } from "../../../textMetrics/makeContentIds/makeContentIds";
import { setBoundedCacheEntry } from "../../../textMetrics/setBoundedCacheEntry/setBoundedCacheEntry";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getContentKey } from "../../caching/getContentKey/getContentKey";
import {
  getClassicStockTextFailure,
  getClassicStockTextLayout,
} from "./getClassicStockTextLayout";
import { getFieldFromUnsupportedGeometry } from "./getFieldFromUnsupportedGeometry";
import {
  getSingleLineBoundsInputIssues,
  getSingleLineBoundsIssues,
} from "./getSingleLineBoundsIssues";
import { getSingleLineTextEnvelope } from "./getSingleLineTextEnvelope";
import { getSingleLineTextLayout } from "./getSingleLineTextLayout";
import { getTextSlotIssue } from "./getTextSlotIssue";
import type {
  Result,
  TextIssue,
  TextLayout,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { StockTextLayoutResult, TextSlot } from "./stockTextLayout.types";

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

function _getFailure({
  slot,
  issues,
}: Readonly<{
  slot: TextSlot;
  issues: readonly TextIssue[];
}>): StockTextLayoutResult {
  return {
    ok: false,
    issues: issues.map((issue) => {
      return getTextSlotIssue(slot, issue);
    }),
  };
}

function _getGenericPreflightIssues(slot: TextSlot): TextIssue[] {
  if (slot.unsupportedNumericDomain) {
    return [{ reason: "unsupported-numeric-domain", field: "numeric-domain" }];
  }
  if (slot.policy !== "single-line" && slot.unsupportedGeometry) {
    return [
      {
        reason: "unsupported-geometry",
        field:
          slot.unsupportedGeometryField ??
          getFieldFromUnsupportedGeometry(slot.unsupportedGeometry),
      },
    ];
  }
  return slot.policy === "single-line"
    ? []
    : getSingleLineBoundsInputIssues(slot);
}

function _getMeasuredGenericLayout({
  slot,
  style,
}: Readonly<{
  slot: TextSlot;
  style: Readonly<TextStyle>;
}>): Result<TextLayout> {
  if (slot.policy === "single-line") {
    return getSingleLineTextLayout(slot, style);
  }
  return getTextLayoutFromText({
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
}

function _getGenericLayout({
  slot,
  style,
}: Readonly<{
  slot: TextSlot;
  style: Readonly<TextStyle>;
}>): StockTextLayoutResult {
  const preflightIssues = _getGenericPreflightIssues(slot);
  if (preflightIssues.length) {
    return _getFailure({ slot, issues: preflightIssues });
  }
  const measured = _getMeasuredGenericLayout({ slot, style });
  if (!measured.ok) {
    return _getFailure({ slot, issues: measured.issues });
  }
  const boundsIssues =
    slot.policy === "single-line"
      ? []
      : getSingleLineBoundsIssues(slot, measured.value);
  if (boundsIssues.length) {
    return _getFailure({ slot, issues: boundsIssues });
  }
  const envelope = getSingleLineTextEnvelope(slot, style, measured.value);
  if (!envelope.ok) {
    return _getFailure({ slot, issues: envelope.issues });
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

function _getLayoutFromSlot(slot: TextSlot): StockTextLayoutResult {
  const inputIssues = _getInputIssues(slot);
  if (inputIssues.length) {
    return _getFailure({ slot, issues: inputIssues });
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
    return _getFailure({ slot, issues: resolved.issues });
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
  return _getGenericLayout({ slot, style });
}

/** Most slots that keep their layout. */
const MAX_LAYOUTS = 4096;
/** Stands for a slot's whole type style in its key. */
const getRoleId = makeContentIds(getContentKey);
/** Layouts by everything a slot declares. */
const LAYOUTS = new Map<string, StockTextLayoutResult>();

/** Freezes what callers share. The slot itself stays the caller's own. */
function _freezeResult(result: StockTextLayoutResult): StockTextLayoutResult {
  if (!result.ok) {
    result.issues.forEach(Object.freeze);
    Object.freeze(result.issues);
  } else if (result.value.profile === "classic") {
    Object.freeze(result.value.lines);
  }
  return result;
}

/**
 * Resolves declared wrapping or literal single-line slots for preflight and
 * drawing. Generic line-box baselines translate by slot.y minus the first
 * baseline. Anchors shift each complete line by its measured run advance.
 *
 * A graphic declares the same slots on every frame, so equal slots share one
 * frozen layout. The result always names the slot it was asked for.
 */
export function getStockTextLayoutFromSlot(
  slot: TextSlot,
): StockTextLayoutResult {
  const { role, ...rest } = slot;
  const key = `${getRoleId(role)} ${getContentKey(rest)}`;
  const known = LAYOUTS.get(key);
  if (known) {
    return known.ok ? { ok: true, value: { ...known.value, slot } } : known;
  }
  const result = _freezeResult(_getLayoutFromSlot(slot));
  setBoundedCacheEntry({
    cache: LAYOUTS,
    key,
    value: result,
    maxEntries: MAX_LAYOUTS,
  });
  return result;
}
