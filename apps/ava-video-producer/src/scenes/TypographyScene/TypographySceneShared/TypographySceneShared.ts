import {
  getReadableColor,
  LEAST_CONTRAST,
} from "../../../stock/graphics-charts/BarRace/getReadableColor";
import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { StageTheme } from "../../StageTheme/StageTheme";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";
import type { CSSProperties } from "react";

/**
 * The colour `useWordStyle` paints an emphasised word in: the strong brand
 * colour, or the text colour where the scene's ground hides the brand one.
 */
function _getEmphasisColor(
  scene: ResolvedVideoSemantic["color"]["scene"],
): string {
  return getReadableColor({
    color: scene.brandStrong,
    textColor: scene.foreground,
    ground: scene.ground,
    least: LEAST_CONTRAST.mark,
  });
}

/**
 * Each word's type: the caption body or the scene heading role, with
 * emphasised words in the strong brand colour where it can be read.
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
        ? _getEmphasisColor(tokens.color.scene)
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
   * emphasised words in the strong brand colour where it can be read.
   */
  useWordStyle,
} as const;
