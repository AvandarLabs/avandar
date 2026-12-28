import { useMemo } from "react";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import { getThesisLayoutFromContent } from "./getThesisLayoutFromContent";
import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";
import type { ThesisLayout } from "./getThesisLayoutFromContent";

/**
 * Where a statement stands in the theme around it. It is measured again only
 * when it or the theme changes. The statement is drawn there, and the title
 * above it keeps clear of it.
 */
export function useThesisLayout(
  content: Extract<ContinuityBeat["content"], { kind: "thesis" }> | undefined,
): ThesisLayout | undefined {
  const thesis = useVideoProps({ name: "Thesis", props: {} });
  const { gap } = useVideoProps({ name: "Subtitle", props: {} });
  const { text, sketch, layout } = useVideoTokens();
  const { roughness } = sketch.annotation;
  const inset = layout.stage.headingInset;
  return useMemo(() => {
    return content
      ? getThesisLayoutFromContent({
          content,
          thesis,
          stage: text.stage,
          heading: { inset, gap },
          roughness,
        })
      : undefined;
  }, [content, thesis, text, inset, gap, roughness]);
}
