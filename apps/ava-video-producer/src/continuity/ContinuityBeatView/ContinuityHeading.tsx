import { Motion } from "../../motion";
import { StageTheme } from "../../scenes/StageTheme/StageTheme";
import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import {
  useVideoProps,
  useVideoTokens,
} from "../../videoTheme/videoThemeHelpers";
import css from "./ContinuityBeatView.module.css";
import { getTitleAppearFrame } from "./getTitleAppearFrame";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  beat: ContinuityBeat;
  /** The beat's own frame. */
  frame: number;
  /** Beat frame from which the title is gone. It stays when omitted. */
  titleClearAt?: number;
};

/** The heading's entrance, and its exit when a clear frame is authored. */
function useHeadingStyle({
  frame,
  appearAt,
  titleClearAt,
}: Readonly<{
  frame: number;
  appearAt: number;
  titleClearAt?: number;
}>): CSSProperties {
  const heading = useVideoProps({ name: "Heading", props: {} });
  const motion = useVideoMotion();
  const entrance = Motion.enter({
    frame,
    at: appearAt,
    opts: {
      y: heading.entranceDistance,
      dur: motion.scale(heading.entranceDuration),
      easing: motion.curve(heading.entranceEasing),
    },
  });
  if (titleClearAt === undefined) {
    return entrance;
  }
  const { duration, easing } = motion.depart;
  const cleared = motion.ramp(frame, titleClearAt - duration, duration, easing);
  return { ...entrance, opacity: Number(entrance.opacity) * (1 - cleared) };
}

function _getOptionalStageStyle(
  role: ReturnType<typeof useVideoTokens>["text"]["stage"]["heading"],
): CSSProperties | undefined {
  const style = StageTheme.getStageTextStyle({ role, fields: [] });
  return Object.keys(style).length ? style : undefined;
}

/** A beat's title and subtitle, wherever the scene places them in depth. */
export function ContinuityHeading({
  beat,
  frame,
  titleClearAt,
}: Readonly<Props>): ReactNode {
  const { stage } = useVideoTokens().text;
  const style = useHeadingStyle({
    frame,
    appearAt: getTitleAppearFrame(beat),
    titleClearAt,
  });
  return (
    <header className={css.continuityBeatViewHeading} style={style}>
      <h1 style={_getOptionalStageStyle(stage.heading)}>{beat.title}</h1>
      <p style={_getOptionalStageStyle(stage.subtitle)}>{beat.subtitle}</p>
    </header>
  );
}
