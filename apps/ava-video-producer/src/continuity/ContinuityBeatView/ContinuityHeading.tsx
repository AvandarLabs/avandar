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
/** The frames of an entrance that is already over, in place of its own. */
const FINISHED_ENTRANCE = { frame: 1, at: 0, duration: 1 };

/** The heading's entrance, and its exit when a clear frame is authored. */
function useHeadingStyle({
  frame,
  appearAt,
  isHeld,
  titleClearAt,
}: Readonly<{
  frame: number;
  appearAt: number;
  /** The title already stood there before this beat. */
  isHeld: boolean;
  titleClearAt?: number;
}>): CSSProperties {
  const heading = useVideoProps({ name: "Heading", props: {} });
  const motion = useVideoMotion();
  const timing = isHeld
    ? FINISHED_ENTRANCE
    : {
        frame,
        at: appearAt,
        duration: motion.scale(heading.entranceDuration),
      };
  const entrance = Motion.enter({
    frame: timing.frame,
    at: timing.at,
    opts: {
      y: heading.entranceDistance,
      dur: timing.duration,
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
    isHeld: beat.transition.title === "held",
    titleClearAt,
  });
  return (
    <header className={css.continuityBeatViewHeading} style={style}>
      <h1 style={_getOptionalStageStyle(stage.heading)}>{beat.title}</h1>
      <p style={_getOptionalStageStyle(stage.subtitle)}>{beat.subtitle}</p>
    </header>
  );
}
