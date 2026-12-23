import { VideoThemeScope } from "../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { ObjectGlyph } from "../../primitives/ObjectGlyph/ObjectGlyph";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useCustodyLine } from "./useCustodyLine";
import type { ComponentProps, ReactNode } from "react";

/**
 * A shared object glyph for `MovingContainer` and `CustodyStopGlyph`, in a
 * line no wider than a row has room for. The glyph takes its line straight
 * from the theme, so only a theme with heavier ones is narrowed around it.
 */
export function CustodyObjectGlyph(
  props: Readonly<ComponentProps<typeof ObjectGlyph>>,
): ReactNode {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line = useCustodyLine("glyph");
  const glyph = <ObjectGlyph {...props} />;
  return scales.stroke(stroke.default) <= line ? (
    glyph
  ) : (
    <VideoThemeScope
      patches={[
        {
          other: {
            video: {
              semantic: { stroke: { default: line / stroke.scale } },
            },
          },
        },
      ]}
    >
      {glyph}
    </VideoThemeScope>
  );
}
