import { isDefined, prop } from "@avandar/utils";
import { ClassicTextMetrics } from "../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getPreservedTokenLinesFromTokens } from "../../../textMetrics/getPreservedTokenLinesFromTokens";
import { getLiteralSegmentsFromText } from "../../../textMetrics/literalDataText/getLiteralSegmentsFromText";
import { getTextSlotIssue } from "./getTextSlotIssue";
import type { TextIssue } from "../../../textMetrics/textMetrics.types";
import type { ClassicThemeTextStyle } from "../../../textMetrics/theme/theme.types";
import type {
  StockTextLayoutResult,
  TextSlot,
  WrappedTextSlot,
} from "./stockTextLayout.types";

/** Whole graphemes for known classic overflow requirements. */
const GRAPHEMES = new Intl.Segmenter("und", { granularity: "grapheme" });

type ClassicOverflowOptions = {
  slot: TextSlot;
  width: number;
  height: number;
  lineCount: number;
  availableWidth: number;
};

function _getClassicRequirements({
  slot,
  reason,
}: Readonly<{
  slot: WrappedTextSlot;
  reason: TextIssue["reason"];
}>): Partial<TextIssue> {
  if (reason === "line-overflow") {
    const lines = ClassicTextMetrics.wrapStockTextWithoutLineLimit(slot);
    return {
      requiredWidth: Math.max(
        0,
        ...lines.map((text) => {
          return ClassicTextMetrics.stockWidth({
            text,
            fontSize: slot.fontSize,
          });
        }),
      ),
      requiredLines: lines.length,
      requiredHeight:
        lines.length * slot.fontSize * (slot.role.lineHeight ?? 1.3),
    };
  }
  if (reason !== "word-overflow") {
    return {};
  }
  const tokens = slot.breakLongWords
    ? Array.from(GRAPHEMES.segment(slot.text), ({ segment }) => {
        return segment;
      })
    : slot.text.split(/\s+/u);
  return {
    requiredWidth: Math.max(
      0,
      ...tokens.map((text) => {
        return ClassicTextMetrics.stockWidth({ text, fontSize: slot.fontSize });
      }),
    ),
  };
}

/** Keeps frozen wrapping errors and known numeric requirements for callers. */
export function getClassicStockTextFailure(
  slot: WrappedTextSlot,
  error: unknown,
): StockTextLayoutResult {
  const message = error instanceof Error ? error.message : String(error);
  const reason = message.includes("line count")
    ? "line-overflow"
    : message.includes("cannot fit")
      ? "word-overflow"
      : "invalid-input";
  return {
    ok: false,
    issues: [
      getTextSlotIssue(
        slot,
        { reason, ..._getClassicRequirements({ slot, reason }) },
        message,
      ),
    ],
  };
}

function _getPreservedLines(slot: WrappedTextSlot): readonly string[] {
  const wrapped = getPreservedTokenLinesFromTokens({
    tokens: Array.from(slot.text.matchAll(/\S+\s*|\s+/g), (token) => {
      return Array.from(GRAPHEMES.segment(token[0]), ({ segment, index }) => {
        return {
          text: segment,
          start: token.index + index,
          end: token.index + index + segment.length,
        };
      });
    }),
    width: slot.width,
    measure: (segments) => {
      return {
        ok: true,
        value: ClassicTextMetrics.width({
          text: segments.map(prop("text")).join(""),
          fontSize: slot.fontSize,
        }),
      };
    },
  });
  if (!wrapped.ok) {
    throw new Error("Invalid Classic literal-spacing measurement.");
  }
  return wrapped.value.map((segments) => {
    return segments.map(prop("text")).join("");
  });
}

function _getPreservedLayout({
  slot,
  style,
}: Readonly<{
  slot: WrappedTextSlot;
  style: Readonly<ClassicThemeTextStyle>;
}>): StockTextLayoutResult {
  const lines = _getPreservedLines(slot);
  return {
    ok: true,
    value: {
      profile: "classic",
      slot,
      style,
      lines,
      width: Math.max(
        0,
        ...lines.map((text) => {
          return ClassicTextMetrics.width({ text, fontSize: slot.fontSize });
        }),
      ),
      height: lines.length * style.lineHeight,
    },
  };
}

function _getClassicOverflowIssues(
  options: Readonly<ClassicOverflowOptions>,
): TextIssue[] {
  const { slot, width, height, lineCount, availableWidth } = options;
  const requirements = {
    requiredWidth: width,
    requiredHeight: height,
    requiredLines: lineCount,
  };
  const isUnbounded =
    slot.policy === "single-line" &&
    slot.classicValidation?.policy === "unbounded";
  const skipsHeight =
    isUnbounded ||
    (slot.policy === "single-line" && slot.classicReference !== undefined);
  const issues: Array<TextIssue | undefined> = [
    width > availableWidth && !isUnbounded
      ? {
          reason: "word-overflow",
          available: availableWidth,
          required: width,
          ...requirements,
        }
      : undefined,
    slot.height !== undefined && height > slot.height && !skipsHeight
      ? {
          reason: "height-overflow",
          available: slot.height,
          required: height,
          ...requirements,
        }
      : undefined,
  ];
  return issues.filter(isDefined);
}

function _getLayout({
  slot,
  style,
  lines,
  width,
}: Readonly<{
  slot: TextSlot;
  style: Readonly<ClassicThemeTextStyle>;
  lines: readonly string[];
  width: number;
}>): StockTextLayoutResult {
  const height = lines.length * style.lineHeight;
  const availableWidth =
    slot.policy === "single-line"
      ? (slot.classicReference?.width ?? slot.width)
      : slot.width;
  const issues = _getClassicOverflowIssues({
    slot,
    width,
    height,
    lineCount: lines.length,
    availableWidth,
  });
  return issues.length
    ? {
        ok: false,
        issues: issues.map((issue) => {
          return { ...getTextSlotIssue(slot, issue), availableWidth };
        }),
      }
    : {
        ok: true,
        value: { profile: "classic", slot, style, lines, width, height },
      };
}

/**
 * Resolves frozen classic admission for stock preflight and drawing, including
 * target-only counter budgets and numbers without an authored width gate.
 */
export function getClassicStockTextLayout(
  slot: TextSlot,
  style: Readonly<ClassicThemeTextStyle>,
): StockTextLayoutResult {
  if (slot.policy !== "single-line" && slot.preserveTokens) {
    return _getPreservedLayout({ slot, style });
  }
  if (slot.policy !== "single-line") {
    try {
      const lines = ClassicTextMetrics.wrapStockText(slot);
      const width = Math.max(
        0,
        ...lines.map((text) => {
          return ClassicTextMetrics.stockWidth({
            text,
            fontSize: slot.fontSize,
          });
        }),
      );
      return _getLayout({ slot, style, lines, width });
    } catch (error) {
      return getClassicStockTextFailure(slot, error);
    }
  }
  const displayText =
    slot.displayPolicy === "literal-data"
      ? getLiteralSegmentsFromText(slot.text).map(prop("text")).join("")
      : slot.text;
  const width = ClassicTextMetrics.width({
    text:
      slot.classicValidation?.policy === "target"
        ? slot.classicValidation.text
        : displayText,
    fontSize: slot.classicReference?.fontSize ?? slot.fontSize,
    mono: (slot.classicReference?.fontId ?? slot.role.fontId) === "courier",
  });
  return _getLayout({
    slot,
    style,
    lines: displayText ? [displayText] : [],
    width,
  });
}
