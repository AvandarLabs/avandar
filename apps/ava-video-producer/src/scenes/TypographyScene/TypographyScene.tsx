import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import {
  useVideoTheme,
  useVideoTokens,
} from "../../videoTheme/videoThemeHelpers";
import { SceneGeometry } from "../layout/SceneGeometry";
import { SceneShell } from "../SceneShell/SceneShell";
import { TextReveal } from "../TextReveal/TextReveal";
import { TypographyContent } from "./TypographyContent/TypographyContent";
import { TypographyLayout } from "./TypographyLayout";
import type { Rect } from "../layout/SceneGeometry";
import type { TextLayout } from "../layout/TextLayout";
import type { TypographySceneProps as Props } from "../scenes.types";
import type { ReactNode } from "react";
/** The index of each line's first word across all lines. */
function _countWordsBefore(lines: string[]): number[] {
  return lines.map((_, row) => {
    return lines.slice(0, row).reduce((numWords, line) => {
      return numWords + line.split(/\s+/).length;
    }, 0);
  });
}

function _validate({
  lines,
  revealAtFrame = 6,
  wordStaggerFrames = 3,
  size,
  fontSize,
}: Props): void {
  if (
    !lines.length ||
    lines.length > 6 ||
    lines.some((line) => {
      return !line.trim();
    })
  ) {
    throw new Error("TypographyScene needs 1 to 6 nonempty lines");
  }
  SceneGeometry.assertFrame({
    value: revealAtFrame,
    name: "revealAtFrame",
  });
  SceneGeometry.assertFrame({
    value: wordStaggerFrames,
    name: "wordStaggerFrames",
  });
  if (wordStaggerFrames < 2) {
    throw new Error("wordStaggerFrames must be at least 2");
  }
  if (size === "caption" && fontSize !== undefined) {
    throw new Error("A caption size sets its own font size");
  }
}

/** Fits statement copy, icon space and staged reveal offsets together. */
function _getTypographyLayoutFromScene({
  input,
  motion,
  tokens,
}: Readonly<{
  input: TypographyInput;
  motion: ReturnType<typeof useVideoMotion>;
  tokens: ReturnType<typeof useVideoTokens>;
}>): TypographySceneLayout {
  const bounds = SceneGeometry.sceneBounds({
    width: input.width,
    height: input.height,
    hasHeading: Boolean(input.title || input.kicker),
  });
  const { fitted, iconSize, isCaption } = TypographyLayout.fitLines({
    lines: input.lines,
    size: input.size,
    fontSize: input.fontSize,
    icon: input.icon,
    bounds,
    text: tokens.text,
  });
  const { iconAt = input.revealAtFrame, linesAt } =
    TextReveal.getTypographyRevealFrames({
      revealAtFrame: input.revealAtFrame,
      icon: input.icon,
      motion,
    });
  return {
    bounds,
    iconSize,
    isCaption,
    fitted,
    isCentered: input.align === "center",
    iconAt,
    linesAt,
    wordStarts: _countWordsBefore(fitted.lines),
  };
}

/**
 * Headline copy for a statement shot: lines revealed word by word through
 * masks, or line by line (fade, left-to-right wipe, or cut), optionally
 * under an icon and leaving in a staged exit. A `caption` size sets one
 * small line, for example a teaser on an empty field.
 */
export function TypographyScene({
  lines,
  ...scene
}: Readonly<Props>): ReactNode {
  const props = { lines, ...scene };
  const {
    frame,
    width = 1600,
    height = 1000,
    title,
    kicker,
    headingReveal,
    align = "center",
    revealAtFrame = 6,
    wordStaggerFrames = 3,
    icon,
    size = "display",
  } = props;
  _validate(props);
  const motion = useVideoMotion();
  const tokens = useVideoTokens();
  const { spacing } = useVideoTheme().mantine;
  const input = {
    ...props,
    width,
    height,
    align,
    revealAtFrame,
    wordStaggerFrames,
    size,
  };
  const layout = _getTypographyLayoutFromScene({ input, motion, tokens });
  return (
    <SceneShell {...{ frame, width, height, title, kicker, headingReveal }}>
      <TypographyContent
        {...layout}
        {...{ frame, props, lines, motion, spacing, icon, wordStaggerFrames }}
      />
    </SceneShell>
  );
}

type TypographyInput = Props &
  Required<
    Pick<
      Props,
      | "width"
      | "height"
      | "align"
      | "revealAtFrame"
      | "wordStaggerFrames"
      | "size"
    >
  >;
type TypographySceneLayout = {
  bounds: Rect;
  iconSize: number;
  isCaption: boolean;
  fitted: ReturnType<typeof TextLayout.fitTextLines>;
  isCentered: boolean;
  iconAt: number;
  linesAt: number;
  wordStarts: number[];
};
