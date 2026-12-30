import { useVideoTheme } from "../../../videoTheme/videoThemeHelpers";
import { getColumnRoomFromCamera } from "../getColumnRoomFromCamera";
import { TiltedWindowLayout } from "../TiltedWindowLayout";
import { useWindowStage } from "../useWindowStage";
import { WindowMotion } from "../WindowMotion/WindowMotion";
import { HEADLINE_BOX } from "../windowTilt";
import { WindowHeadlineColumn } from "./WindowHeadlineColumn/WindowHeadlineColumn";
import type { TextLayout } from "../../layout/TextLayout";
import type {
  TiltedWindowSceneProps,
  WindowHeadline,
} from "../../scenes.types";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  headlines: WindowHeadline[];
  width: number;
  height: number;
  /** The frame the window starts whipping out; the headline fades in place. */
  exitAtFrame?: number;
} & Pick<TiltedWindowSceneProps, "camera" | "windowBox">;
/** Fits headline copy and samples its independently staged exit. */
function _getHeadlineLayoutFromStage({
  frame,
  width,
  height,
  headline,
  exitAtFrame,
  camera,
  windowBox,
  stage,
  text,
}: Readonly<HeadlineLayoutOptions>): {
  columnWidth: number;
  fitted: ReturnType<typeof TextLayout.fitTextLines>;
  exitOpacity: number;
} {
  const { motion } = stage;
  const columnWidth = width * HEADLINE_BOX.width;
  const fitted = TiltedWindowLayout.fitHeadline({
    lines: headline.lines,
    width,
    height,
    text,
    room: getColumnRoomFromCamera({
      camera,
      windowBox,
      width,
      height,
      tilt: stage.tilt,
    }),
  });
  const exitOpacity =
    exitAtFrame === undefined
      ? 1
      : 1 -
        motion.ramp(
          frame,
          exitAtFrame + 1,
          motion.chip,
          motion.dissolve.easing,
        );
  return { columnWidth, fitted, exitOpacity };
}

/**
 * The headline column beside a tilted window: lines fade in a rise stagger
 * apart, or stand complete at once when the headline is settled. A later
 * headline replaces the earlier one, which may leave sooner, and on exit the
 * copy fades where it stands while the window leaves. Lines are
 * `text.stage.windowHeadline` at their fitted size; the subtitle is
 * `text.stage.windowSubtitle` at its fitted size.
 */
export function WindowHeadlines({
  headlines,
  ...place
}: Readonly<Props>): ReactNode {
  const { frame, width, height } = place;
  const theme = useVideoTheme();
  const stage = useWindowStage();
  const { motion } = stage;
  const { index, opacity } = WindowMotion.getActiveHeadline({
    frame,
    headlines,
    stage,
  });
  const headline = headlines[index];
  const layout = _getHeadlineLayoutFromStage({
    ...place,
    headline,
    stage,
    text: theme.semantic.text,
  });
  const isGone = headline.until !== undefined && frame >= headline.until;
  if (isGone || (headline.settled && frame < headline.atFrame)) {
    return null;
  }
  return (
    <WindowHeadlineColumn
      {...layout}
      frame={frame}
      width={width}
      height={height}
      theme={theme}
      motion={motion}
      scene={theme.semantic.color.scene}
      // A theme that stops the tempo and the stagger divides zero by zero.
      lineStagger={
        Number.isFinite(motion.rise.stagger) ? motion.rise.stagger : 0
      }
      headline={headline}
      opacity={opacity}
    />
  );
}

type HeadlineLayoutOptions = {
  frame: number;
  width: number;
  height: number;
  headline: WindowHeadline;
  exitAtFrame?: number;
  camera?: Props["camera"];
  windowBox?: Props["windowBox"];
  stage: ReturnType<typeof useWindowStage>;
  text: ReturnType<typeof useVideoTheme>["semantic"]["text"];
};
