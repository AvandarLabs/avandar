import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MARK_PLACE } from "./conflictLayout.constants";
import { QuestionMarkText } from "./QuestionMarkText";
import type { ReactNode } from "react";

type Props = {
  opacity: number;
  /** 1 at the theme's own size, less where the mark has less room. */
  scale: number;
};

/** Shrinks the mark towards its place, or leaves the theme's size alone. */
function _getTransform(scale: number): string | undefined {
  if (scale >= 1) {
    return undefined;
  }
  const { x, y } = MARK_PLACE;
  return `translate(${x * (1 - scale)} ${y * (1 - scale)}) scale(${scale})`;
}

/** The decorative mark of `ContextQuestion`, between the panels. */
export function QuestionMark({ opacity, scale }: Readonly<Props>): ReactNode {
  const { fontId } = GraphicThemeHooks.useGraphicTokens().text.graphic.mark;
  // Apply the native effects to a parent of the curated SVG text.
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Curated text draws outlines, so its opacity and label sit on a group. */
  const isCurated = VIDEO_FONT_REGISTRY[fontId].source === "curated";
  return (
    <g data-question-mark="true" transform={_getTransform(scale)}>
      {isCurated ? (
        <g opacity={opacity} aria-hidden="true">
          <QuestionMarkText opacity={opacity} />
        </g>
      ) : (
        <QuestionMarkText opacity={opacity} />
      )}
    </g>
  );
}
