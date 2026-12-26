import { getBoundsFromEdges } from "./getBoundsFromEdges";
import { getTextBoundsFromRun } from "./getTextBoundsFromRun";
import { getUnionFromBounds } from "./getUnionFromBounds";
import { TEXT_METRICS_ALGORITHM_VERSION } from "./textMetrics.constants";
import type { WrappedTextLine } from "./getWrappedLinesFromParagraph";
import type {
  TextBounds,
  TextLayout,
  TextLayoutLine,
  TextStyle,
} from "./textMetrics.types";

function _getLine({
  line,
  index,
  style,
  baselineOrigin,
}: Readonly<{
  line: Readonly<WrappedTextLine>;
  index: number;
  style: Readonly<TextStyle>;
  baselineOrigin?: number;
}>): TextLayoutLine {
  const { run, start, end } = line;
  const scale = style.fontSize / style.font.unitsPerEm;
  const ascender = run.graphemes.length
    ? run.ascender
    : style.font.ascender * scale;
  const descender = run.graphemes.length
    ? run.descender
    : style.font.descender * scale;
  const baseline =
    index * style.lineHeight +
    (baselineOrigin ??
      (style.lineHeight - ascender - descender) / 2 + ascender);
  return {
    text: run.text,
    start,
    end,
    run,
    baseline,
    bounds: getTextBoundsFromRun({ run, anchor: "start", baseline }),
  };
}

function _getInkBounds(
  lines: readonly TextLayoutLine[],
): TextBounds | undefined {
  return (
    getUnionFromBounds(
      lines.flatMap(({ run, baseline }) => {
        return run.inkBounds
          ? [
              getBoundsFromEdges({
                xMin: run.inkBounds.xMin,
                xMax: run.inkBounds.xMax,
                yMin: run.inkBounds.yMin + baseline,
                yMax: run.inkBounds.yMax + baseline,
              }),
            ]
          : [];
      }),
    ) ?? undefined
  );
}

function _getBlockBounds({
  lines,
  inkBounds,
  lineHeight,
}: Readonly<{
  lines: readonly TextLayoutLine[];
  inkBounds?: TextBounds;
  lineHeight: number;
}>): TextBounds {
  return getBoundsFromEdges({
    xMin: Math.min(
      0,
      inkBounds?.xMin ?? 0,
      ...lines.map(({ run }) => {
        return Math.min(0, run.advance);
      }),
    ),
    xMax: Math.max(
      0,
      inkBounds?.xMax ?? 0,
      ...lines.map(({ run }) => {
        return run.advance;
      }),
    ),
    yMin: Math.min(0, inkBounds?.yMin ?? 0),
    yMax: Math.max(lines.length * lineHeight, inkBounds?.yMax ?? 0),
    round: true,
  });
}

/** Positions measured lines in centered alphabetic line boxes for drawing. */
export function getTextLayoutFromLines({
  text,
  style,
  wrapped,
  fixedBaselines = false,
}: Readonly<{
  text: string;
  style: Readonly<TextStyle>;
  wrapped: readonly WrappedTextLine[];
  fixedBaselines?: boolean;
}>): TextLayout {
  const baselineOrigin =
    fixedBaselines && wrapped[0]
      ? _getLine({ line: wrapped[0], index: 0, style }).baseline
      : undefined;
  const lines = wrapped.map((line, index) => {
    return _getLine({ line, index, style, baselineOrigin });
  });
  const inkBounds = _getInkBounds(lines);
  const bounds = _getBlockBounds({
    lines,
    inkBounds,
    lineHeight: style.lineHeight,
  });
  return {
    originalText: text,
    fontSize: style.fontSize,
    lines,
    bounds,
    inkBounds,
    width: bounds.width,
    height: bounds.height,
    algorithmVersion: TEXT_METRICS_ALGORITHM_VERSION,
  };
}
