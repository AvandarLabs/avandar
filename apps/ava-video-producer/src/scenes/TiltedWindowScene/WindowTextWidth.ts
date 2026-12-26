import { TextLayout } from "../layout/TextLayout";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";

type LineOptions = {
  line: string;
  fontSize: number;
  role: Readonly<ResolvedTypeStyle>;
};

function _getPaintedWidth({
  line,
  fontSize,
  role,
}: Readonly<LineOptions>): number {
  const measured = TextLayout.measureTextRun({ text: line, fontSize, role });
  return measured
    ? measured.bounds.width
    : (TextLayout.textUnits(line) +
        Math.max(0, role.letterSpacing ?? 0) * Array.from(line).length) *
        fontSize;
}

function _getLabelWidth({ role, ...options }: Readonly<LineOptions>): number {
  try {
    return _getPaintedWidth({
      ...options,
      role: { ...role, letterSpacing: undefined },
    });
  } catch {
    return TextLayout.textUnits(options.line) * options.fontSize;
  }
}

/** Widths of single lines around a tilted window, for placing them. */
export const WindowTextWidth = {
  /**
   * How wide a line is painted, letter spacing included. Curated faces measure
   * it; Classic's estimate leaves added spacing out.
   */
  getPaintedWidth: _getPaintedWidth,
  /**
   * The same for a label, which is painted without its role's letter spacing.
   * One a curated face cannot measure is estimated.
   */
  getLabelWidth: _getLabelWidth,
};
