import {
  useVideoProps,
  useVideoTokens,
} from "../../videoTheme/videoThemeHelpers";
import { VideoThemeScope } from "../../videoTheme/VideoThemeScope/VideoThemeScope";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

/** The line height of a type role that sets none, which fonts keep below. */
const LARGEST_FONT_LINE_HEIGHT = 1.5;

function _getLineHeight({
  fontSize,
  lineHeight = LARGEST_FONT_LINE_HEIGHT,
}: ResolvedVideoSemantic["text"]["stage"]["heading"]): number {
  return fontSize * lineHeight;
}
/**
 * Has the diagrams inside start below one line of title and one of subtitle, or
 * where the theme places them if that is lower.
 */
export function ReservedTitleLane({
  children,
}: Readonly<{ children: ReactNode }>): ReactNode {
  const { layout, text } = useVideoTokens();
  const { gap } = useVideoProps({ name: "Subtitle", props: {} });
  const { headingInset, graphicInset } = layout.stage;
  const top = Math.ceil(
    (headingInset.top ?? 0) +
      _getLineHeight(text.stage.heading) +
      gap +
      _getLineHeight(text.stage.subtitle),
  );
  if ((graphicInset.top ?? 0) >= top) {
    return children;
  }
  const stage = { graphicInset: { top } };
  return (
    <VideoThemeScope
      element="div"
      patches={[{ other: { video: { semantic: { layout: { stage } } } } }]}
    >
      {children}
    </VideoThemeScope>
  );
}
