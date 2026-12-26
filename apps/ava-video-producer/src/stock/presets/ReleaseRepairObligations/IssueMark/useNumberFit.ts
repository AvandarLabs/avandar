import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReleaseIssueTabRect } from "./getReleaseIssueTabRect";
import type { TextFitHint } from "../../../textFit/textFit.types";

type Options = {
  ordinal: number;
  place: "artifact" | "register";
  /** The edge the mark hangs on. */
  x: number;
  y: number;
  hasTab: boolean;
  strokeWidth: number;
};

/** What the number of a point must stay inside: its tab or its notch. */
export function useNumberFit({
  ordinal,
  place,
  x,
  y,
  hasTab,
  strokeWidth,
}: Readonly<Options>): TextFitHint {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const index = ordinal - 1;
  const rect = getReleaseIssueTabRect({ artifactX: x, y });
  const profile = hasTab ? sketch.box : sketch.shape;
  return {
    slotId: `issues.${index}.${place}.ordinal`,
    fieldPath: ["issues", index],
    container: hasTab
      ? {
          left: rect.x,
          top: rect.y,
          width: rect.width,
          height: rect.height,
          radius: scales.corner(2),
          stroke: strokeWidth / 2,
        }
      : undefined,
    unsupportedGeometry: profile.roughness
      ? hasTab
        ? "rough-box"
        : "rough-shape"
      : undefined,
  };
}
