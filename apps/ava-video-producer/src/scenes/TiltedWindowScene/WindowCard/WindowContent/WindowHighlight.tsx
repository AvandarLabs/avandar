import {
  getReadableColor,
  LEAST_CONTRAST,
} from "../../../../stock/graphics-charts/BarRace/getReadableColor";
import { useVideoShapeScales } from "../../../../videoTheme/useVideoShapeScales";
import { useVideoTokens } from "../../../../videoTheme/videoThemeHelpers";
import { positioned } from "../../../positioned";
import { getOpacityFromCue } from "../../getOpacityFromCue/getOpacityFromCue";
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
 * that part, so it never covers what it points at. A thinner line around it
 * in the field's color, or in the text's color where the field's is too close
 * to the accent, keeps it in sight on a picture the accent is lost on. Nothing
 * is drawn before its frame, it already shows on that frame, and it stays.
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
        outline: `${scales.stroke(stroke.outline)}px solid ${getReadableColor({
          color: color.scene.ground,
          textColor: color.scene.foreground,
          ground: color.scene.brand,
          least: LEAST_CONTRAST.mark,
        })}`,
        borderRadius: scales.corner(corner.cell),
        opacity: getOpacityFromCue({
          frame,
          at: highlight.atFrame,
          durationInFrames: motion.press.duration,
          easing: motion.entrance.easing,
        }),
      }}
    />
  );
}
