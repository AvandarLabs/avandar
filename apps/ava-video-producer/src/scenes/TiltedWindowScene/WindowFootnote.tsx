import { useVideoTheme } from "../../videoTheme/videoThemeHelpers";
import { StageTheme } from "../StageTheme/StageTheme";
import { useWindowStage } from "./useWindowStage";
import { HEADLINE_BOX } from "./windowTilt";
import type { TiltedWindowSceneProps } from "../scenes.types";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  text: string;
  exit: TiltedWindowSceneProps["exit"];
};

/** A small muted note at the bottom left that fades out with the exit. */
export function WindowFootnote({
  frame,
  text,
  exit,
}: Readonly<Props>): ReactNode {
  const theme = useVideoTheme();
  const { motion } = useWindowStage();
  const fade = exit
    ? 1 -
      motion.ramp(frame, exit.atFrame + 1, motion.chip, motion.dissolve.easing)
    : 1;
  const arrive = motion.ramp(frame, 1, motion.panel, motion.entrance.easing);
  const fontSizePx = Number.parseFloat(theme.mantine.fontSizes.xl);
  return (
    <p
      style={{
        position: "absolute",
        left: `${HEADLINE_BOX.x * 100}%`,
        bottom: 40,
        margin: 0,
        ...StageTheme.getStageTextStyle({
          role: theme.semantic.text.stage.sceneBody,
          fields: [],
          sizePx: fontSizePx,
        }),
        fontSize: theme.mantine.fontSizes.xl,
        color: theme.semantic.color.scene.mutedForeground,
        opacity: arrive * fade,
      }}
    >
      {text}
    </p>
  );
}
