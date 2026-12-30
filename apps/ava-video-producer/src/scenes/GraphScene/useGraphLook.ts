import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import { useVideoShapeScales } from "../../videoTheme/useVideoShapeScales";
import {
  useVideoTheme,
  useVideoTokens,
} from "../../videoTheme/videoThemeHelpers";
import type { GraphCanvas } from "./GraphCanvas/GraphCanvas";
import type { ComponentProps } from "react";

type GraphLook = Pick<
  ComponentProps<typeof GraphCanvas>,
  | "tokens"
  | "motion"
  | "scales"
  | "fontSizes"
  | "spacing"
  | "scene"
  | "cardTitle"
  | "edgeWidth"
  | "nodeBorderWidth"
  | "staggerFrames"
>;

/** The theme values that `useGraphSceneState` draws a graph with. */
export function useGraphLook(): GraphLook {
  const tokens = useVideoTokens();
  const motion = useVideoMotion();
  const scales = useVideoShapeScales();
  const { fontSizes, spacing } = useVideoTheme().mantine;
  return {
    tokens,
    motion,
    scales,
    fontSizes,
    spacing,
    scene: tokens.color.scene,
    cardTitle: tokens.text.stage.cardTitle,
    edgeWidth: scales.stroke(tokens.stroke.emphasis),
    nodeBorderWidth: scales.stroke(tokens.stroke.default),
    // A theme without tempo and stagger divides 0 by 0.
    staggerFrames: motion.stagger.list || 0,
  };
}
