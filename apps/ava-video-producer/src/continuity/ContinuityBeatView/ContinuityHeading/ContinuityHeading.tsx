import { useMemo } from "react";
import { Motion } from "../../../motion";
import { StageTheme } from "../../../scenes/StageTheme/StageTheme";
import { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import { getSettledHeadingScale } from "../../ContinuityThesis/thesisLayout/getSettledHeadingScale";
import { useThesisLayout } from "../../ContinuityThesis/thesisLayout/useThesisLayout";
import { getTitleAppearFrame } from "../getTitleAppearFrame";
import css from "./ContinuityHeading.module.css";
import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";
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
  /** The title stands there from the first frame on. */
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

/**
 * The share of its size a title is drawn at. The title of a settled statement
 * gets smaller when it would run into the statement. Every other title keeps
 * its size.
 */
function useHeadingScale({ content, title, subtitle }: ContinuityBeat): number {
  const { text, layout } = useVideoTokens();
  const { gap } = useVideoProps({ name: "Subtitle", props: {} });
  const inset = layout.stage.headingInset;
  const statement = useThesisLayout(
    content.kind === "thesis" && content.settled ? content : undefined,
  );
  return useMemo(() => {
    return statement
      ? getSettledHeadingScale({
          beat: { title, subtitle },
          stage: text.stage,
          place: { inset, gap },
          statement,
        })
      : 1;
  }, [statement, title, subtitle, text, inset, gap]);
}

/** A role in a smaller size, with words that may break to stay on the stage. */
function _getShrunkStageStyle({
  role,
  scale,
}: Readonly<{
  role: ReturnType<typeof useVideoTokens>["text"]["stage"]["heading"];
  scale: number;
}>): CSSProperties {
  const fontSize = role.fontSize * scale;
  return {
    ...StageTheme.getStageTextStyle({ role, sizePx: fontSize }),
    fontSize,
    overflowWrap: "anywhere",
  };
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
  const scale = useHeadingScale(beat);
  const style = useHeadingStyle({
    frame,
    appearAt: getTitleAppearFrame(beat),
    isHeld:
      beat.transition.title === "held" ||
      (beat.content.kind === "thesis" && Boolean(beat.content.settled)),
    titleClearAt,
  });
  const getStyle = (role: typeof stage.heading) => {
    return scale === 1
      ? _getOptionalStageStyle(role)
      : _getShrunkStageStyle({ role, scale });
  };
  return (
    <header className={css.continuityHeading} style={style}>
      <h1 style={getStyle(stage.heading)}>{beat.title}</h1>
      <p style={getStyle(stage.subtitle)}>{beat.subtitle}</p>
    </header>
  );
}
