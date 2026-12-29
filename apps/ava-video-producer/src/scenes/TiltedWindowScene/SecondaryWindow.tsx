import { getWindowEntranceStage } from "./getWindowEntranceStage";
import { TiltedWindowSceneShared } from "./TiltedWindowSceneShared/TiltedWindowSceneShared";
import { type SizedProps } from "./TiltedWindowSceneShared/TiltedWindowSceneShared.types";
import { useWindowStage } from "./useWindowStage";
import { WindowCard } from "./WindowCard/WindowCard";
import { WindowMotion } from "./WindowMotion/WindowMotion";
import type { Rect } from "../layout/SceneGeometry";
import type { TiltedWindowSceneProps } from "../scenes.types";
import type {
  WindowPose,
  WindowStage,
} from "./WindowMotion/WindowMotion.types";
import type { ReactNode } from "react";

type Props = SizedProps & {
  secondary: NonNullable<TiltedWindowSceneProps["secondary"]>;
};
/** Where the window is on its way in, at rest, or on its way out. */
function _getSecondaryPose({
  frame,
  width,
  exit,
  secondary,
  rect,
  stage,
}: Readonly<
  Pick<Props, "frame" | "width" | "exit" | "secondary"> & {
    rect: Rect;
    stage: WindowStage;
  }
>): WindowPose {
  return exit && frame >= exit.atFrame
    ? WindowMotion.getWhipExit({
        frame,
        at: exit.atFrame,
        box: rect,
        durationInFrames: exit.durationInFrames,
        stage,
      })
    : WindowMotion.getWhipEntrance({
        frame,
        at: secondary.atFrame,
        canvas: { width },
        box: rect,
        durationInFrames: undefined,
        stage: getWindowEntranceStage({
          stage,
          durationInFrames: stage.motion.sheet,
          bounded: secondary.bounded,
        }),
      });
}

/** The small second window, whipping in on its cue and out on the exit. */
export function SecondaryWindow({
  secondary,
  chrome,
  ...place
}: Readonly<Props>): ReactNode {
  const { frame, width, height } = place;
  const stage = useWindowStage();
  const rect = TiltedWindowSceneShared.toPixels({
    box: secondary.box,
    canvas: { width, height },
  });
  return (
    <WindowCard
      frame={frame}
      rect={rect}
      pose={_getSecondaryPose({ ...place, secondary, rect, stage })}
      source={secondary}
      canvasHeight={height}
      chrome={chrome}
    />
  );
}
