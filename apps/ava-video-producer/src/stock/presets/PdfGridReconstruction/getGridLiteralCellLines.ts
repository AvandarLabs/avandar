import { prop } from "@avandar/utils";
import { getLiteralTextRunFromText } from "../../../textMetrics/literalDataText/getLiteralTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import type { TextStyle } from "../../../textMetrics/textMetrics.types";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";

/** Authored 84 px interior wrap width of a smallest 4-column literal cell. */
export const LITERAL_CELL_WRAP_WIDTH = 84;

const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

function _getClassicGraphemeWidth({
  value,
  fontSize,
}: Readonly<{ value: string; fontSize: number }>): number {
  const bases = value
    .replace(
      /[\p{Nonspacing_Mark}\p{Enclosing_Mark}\p{Default_Ignorable_Code_Point}\p{Emoji_Modifier}]/gu,
      "",
    )
    .replace(/\s/gu, "␣");
  return Math.max(14, getConservativeWidthFromText({ text: bases, fontSize }));
}

function _getClassicLiteralLines({
  value,
  fontSize,
  wrapWidth,
}: Readonly<{
  value: string;
  fontSize: number;
  wrapWidth: number;
}>): string[] {
  const lines = [{ value: "", width: 0 }];
  Array.from(GRAPHEMES.segment(value), prop("segment")).forEach((segment) => {
    const width = _getClassicGraphemeWidth({ value: segment, fontSize });
    const line = lines[lines.length - 1];
    if (line.width + width > wrapWidth) {
      lines.push({ value: segment, width });
    } else {
      line.value += segment;
      line.width += width;
    }
  });
  return lines.map(prop("value"));
}

function _getGenericLiteralLines({
  value,
  style,
  halfStroke,
  wrapWidth,
}: Readonly<{
  value: string;
  style: Readonly<TextStyle>;
  halfStroke: number;
  wrapWidth: number;
}>): string[] {
  const segments = Array.from(GRAPHEMES.segment(value), prop("segment"));
  if (segments.length === 0) {
    return [""];
  }
  const literalStyle = { ...style, textTransform: "none" as const };
  const lines = [segments[0]];
  segments.slice(1).forEach((segment) => {
    const lastIndex = lines.length - 1;
    const candidate = `${lines[lastIndex]}${segment}`;
    const measured = getLiteralTextRunFromText({
      text: candidate,
      style: literalStyle,
    });
    if (!measured.ok) {
      lines[lastIndex] = candidate;
      return;
    }
    const paintedRight =
      Math.max(measured.value.advance, measured.value.bounds.xMax) + halfStroke;
    if (paintedRight > wrapWidth) {
      lines.push(segment);
    } else {
      lines[lastIndex] = candidate;
    }
  });
  return lines;
}

/**
 * Splits a literal cell string into whole-grapheme lines inside the interior
 * of its cell for `GridLiteralCell`. Without a width, that is the 84 px of the
 * smallest cell.
 *
 * Classic roles retain their frozen conservative grapheme width check; generic
 * roles measure actual literal runs, markers, post-table underlines, and
 * role stroke.
 */
export function getGridLiteralCellLines({
  value,
  role,
  wrapWidth = LITERAL_CELL_WRAP_WIDTH,
}: Readonly<{
  value: string;
  role: Readonly<ResolvedTypeStyle>;
  wrapWidth?: number;
}>): string[] {
  const resolved = getTextStyleFromTypeStyle({
    role,
    sizePx: role.fontSize,
    defaultLineHeight: 1.3,
  });
  if (!resolved.ok) {
    return [value];
  }
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Classic wraps a cell at its frozen conservative width per character. */
  if (resolved.value.profile === "classic") {
    return _getClassicLiteralLines({
      value,
      fontSize: role.fontSize,
      wrapWidth,
    });
  }
  return _getGenericLiteralLines({
    value,
    style: resolved.value,
    halfStroke: (role.strokeWidth ?? 0) / 2,
    wrapWidth,
  });
}
