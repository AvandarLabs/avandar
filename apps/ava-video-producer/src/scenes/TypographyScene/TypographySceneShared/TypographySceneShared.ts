import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { StageTheme } from "../../StageTheme/StageTheme";
import type { CSSProperties } from "react";

/**
 * Each word's type: the caption body or the scene heading role, with
 * emphasised words in the strong brand colour.
 */
function useWordStyle({
  fontSize,
  isCaption,
  emphasis,
}: Readonly<{
  fontSize: number;
  isCaption: boolean;
  emphasis: readonly string[];
}>): (word: string) => CSSProperties {
  const tokens = useVideoTokens();
  const heading = tokens.text.stage.sceneHeading;
  const role = isCaption ? tokens.text.stage.sceneBody : heading;
  return (word: string) => {
    return {
      display: "inline-block",
      fontSize,
      ...StageTheme.getStageTextStyle({
        role,
        fields: isCaption ? ["fontWeight"] : ["fontWeight", "letterSpacing"],
        sizePx: fontSize,
      }),
      color: emphasis.includes(word)
        ? tokens.color.scene.brandStrong
        : tokens.color.scene.foreground,
    };
  };
}

/**
 * Word styles used by TypographyWords to distinguish headings, captions, and
 * emphasized terms.
 */
export const TypographySceneShared = {
  /**
   * Each word's type: the caption body or the scene heading role, with
   * emphasised words in the strong brand colour.
   */
  useWordStyle,
} as const;
