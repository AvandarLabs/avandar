import { TextLayout } from "../../layout/TextLayout";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type { RingedLabel } from "./ringedGraph.types";

/** The least height of a label's pill, in pixels. */
const LEAST_HEIGHT = 34;
/** Air between the words and the ends of their pill, both together. */
const AIR_ACROSS = 24;
/** Air above and below the words, both together. */
const AIR_ABOVE = 12;

/** How wide a label's words are painted, their letter spacing included. */
function _getWordsWidth(
  options: Readonly<{
    text: string;
    fontSize: number;
    role: Readonly<ResolvedTypeStyle>;
  }>,
): number {
  const { text, fontSize, role } = options;
  const isSpacingMeasured = TextLayout.measureTextRun(options) !== undefined;
  const spacing = isSpacingMeasured ? 0 : (role.letterSpacing ?? 0);
  return (
    TextLayout.measureTextWidth(options) +
    Math.max(0, spacing) * fontSize * Array.from(text).length
  );
}

/**
 * The size of the pill that holds an edge's label beside its line. The words
 * take the theme's size times `scale`, and shrink further only where they are
 * wider than the graph.
 */
export function getEdgeLabelSize({
  text,
  theme,
  mostWidth,
  scale,
}: Readonly<{
  text: string;
  theme: Readonly<{
    fontSizes: Readonly<{ xl: string }>;
    role: Readonly<
      ResolvedVideoTheme["semantic"]["text"]["stage"]["sceneBody"]
    >;
  }>;
  mostWidth: number;
  scale: number;
}>): Omit<RingedLabel, "center"> {
  const { role } = theme;
  const requested = scale * Number.parseFloat(theme.fontSizes.xl);
  const requestedWidth = _getWordsWidth({ text, fontSize: requested, role });
  const fontSize =
    requested * Math.min(1, (mostWidth - AIR_ACROSS) / requestedWidth);
  const run = TextLayout.measureTextRun({ text, fontSize, role });
  const wordsHeight = run ? run.bounds.height : fontSize * 1.22;
  return {
    fontSize,
    width: _getWordsWidth({ text, fontSize, role }) + AIR_ACROSS,
    height: Math.max(LEAST_HEIGHT, Math.ceil(wordsHeight + AIR_ABOVE)),
  };
}
