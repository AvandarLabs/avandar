import { useVideoShapeScales } from "../../../videoTheme/useVideoShapeScales";
import { useVideoTheme } from "../../../videoTheme/videoThemeHelpers";
import { positioned } from "../../positioned";
import { StageTheme } from "../../StageTheme/StageTheme";
import { getColumnRoomFromCamera } from "../getColumnRoomFromCamera";
import { useWindowStage } from "../useWindowStage";
import { WindowChapterLayout } from "../WindowChapterLayout";
import css from "./WindowChapter.module.css";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";
import type { Rect } from "../../layout/SceneGeometry";
import type { SizedProps } from "../TiltedWindowSceneShared/TiltedWindowSceneShared.types";
import type { CSSProperties, ReactNode } from "react";

type Props = SizedProps & { chapter: string };

/** The line's place and type, in the headline's weight. */
function _getLineStyle({
  row,
  fontSize,
  text,
}: Readonly<{
  row: Rect;
  fontSize: number;
  text: ResolvedVideoSemantic["text"];
}>): CSSProperties {
  return {
    left: row.x,
    top: row.y,
    height: row.height,
    ...StageTheme.getStageTextStyle({
      role: text.stage.windowHeadline,
      fields: ["fontWeight", "letterSpacing"],
      sizePx: fontSize,
    }),
    fontSize,
    lineHeight: `${row.height}px`,
  };
}

/**
 * The line that names a shot, complete from its first frame and always in the
 * same place, so several shots in a row read as named parts of one film. It
 * fades out with the exit. In a pull-back it stands on the scene's own ground,
 * because the picture starts out under it.
 */
export function WindowChapter({
  frame,
  chapter,
  exit,
  ...props
}: Readonly<Props>): ReactNode {
  const theme = useVideoTheme();
  const scales = useVideoShapeScales();
  const { motion, tilt } = useWindowStage();
  const { color, corner, text } = theme.semantic;
  const { fontSize, row, plate } = WindowChapterLayout.getChapterLayout({
    ...props,
    chapter,
    room: getColumnRoomFromCamera({ ...props, tilt }),
    text,
    footnoteSize: Number.parseFloat(theme.mantine.fontSizes.xl),
  });
  const opacity = exit
    ? 1 -
      motion.ramp(frame, exit.atFrame + 1, motion.chip, motion.dissolve.easing)
    : undefined;
  return (
    <>
      {plate ? (
        <div
          style={{
            ...positioned(plate),
            background: color.scene.ground,
            borderTopRightRadius: scales.corner(corner.panel),
          }}
        />
      ) : null}
      <div
        className={css.windowChapter}
        style={{
          ..._getLineStyle({ row, fontSize, text }),
          color: color.scene.foreground,
          opacity,
        }}
      >
        {chapter}
      </div>
    </>
  );
}
