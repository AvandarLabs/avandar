import { getSteadyProgress } from "../../../../stock/primitives/getSteadyProgress/getSteadyProgress";
import { useVideoShapeScales } from "../../../../videoTheme/useVideoShapeScales";
import { useVideoTokens } from "../../../../videoTheme/videoThemeHelpers";
import { positioned } from "../../../positioned";
import type { Rect } from "../../../layout/SceneGeometry";
import type { WindowSource } from "../../../scenes.types";
import type { WindowStage } from "../../WindowMotion/WindowMotion.types";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  highlight: NonNullable<WindowSource["highlight"]>;
  /** The whole picture's place, which the highlight's fractions refer to. */
  picture: Rect;
  motion: WindowStage["motion"];
};

/**
 * An outline around a part of the window's picture. Its line runs outside
 * that part, so it never covers what it points at. Nothing is drawn before
 * its frame, it already shows on that frame, and it stays.
 */
export function WindowHighlight({
  frame,
  highlight,
  picture,
  motion,
}: Readonly<Props>): ReactNode {
  const { color, corner, stroke } = useVideoTokens();
  const scales = useVideoShapeScales();
  if (frame < highlight.atFrame) {
    return null;
  }
  const line = scales.stroke(stroke.emphasis);
  return (
    <div
      style={{
        ...positioned({
          x: picture.x + highlight.x * picture.width - line,
          y: picture.y + highlight.y * picture.height - line,
          width: highlight.width * picture.width + 2 * line,
          height: highlight.height * picture.height + 2 * line,
        }),
        border: `${line}px solid ${color.scene.brand}`,
        borderRadius: scales.corner(corner.cell),
        opacity: getSteadyProgress({
          frame,
          from: highlight.atFrame - 1,
          to: highlight.atFrame - 1 + motion.press.duration,
          easing: motion.entrance.easing,
        }),
      }}
    />
  );
}
