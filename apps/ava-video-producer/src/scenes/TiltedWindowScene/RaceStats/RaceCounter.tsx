import { Motion } from "../../../motion";
import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { TextLayout } from "../../layout/TextLayout";
import { StageTheme } from "../../StageTheme/StageTheme";
import { TiltedWindowLayout } from "../TiltedWindowLayout";
import { type WindowStage } from "../WindowMotion/WindowMotion.types";
import { RaceStatsShared } from "./RaceStatsShared/RaceStatsShared";
import { type StatLineProps } from "./RaceStatsShared/RaceStatsShared.types";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";
import type { RaceColumn } from "../../scenes.types";
import type { CSSProperties, ReactNode } from "react";

type Props = StatLineProps &
  Readonly<{
    frame: number;
    counter: RaceColumn["counter"];
    motion: WindowStage["motion"];
  }>;

function _getCounterSizing({
  counter,
  line,
  text,
}: Readonly<{
  counter: RaceColumn["counter"];
  line: StatLineProps;
  text: ResolvedVideoSemantic["text"];
}>): { fontSize: number; stageStyle: CSSProperties } {
  const { fontSize, isCurated } = TiltedWindowLayout.fitCounter({
    counter,
    side: line.side,
    width: line.width,
    height: line.height,
    text,
  });
  if (!isCurated) {
    return { fontSize, stageStyle: {} };
  }
  return {
    fontSize,
    stageStyle: StageTheme.getStageTextStyle({
      role: text.stage.windowHeadline,
      fields: ["fontFamily"],
      sizePx: fontSize,
    }),
  };
}

function _getCounterStyle({
  line,
  fontSize,
  stageStyle,
  color,
}: Readonly<{
  line: StatLineProps;
  fontSize: number;
  stageStyle: CSSProperties;
  color: string;
}>): CSSProperties {
  return {
    position: "absolute",
    left: RaceStatsShared.getStatLeft(line),
    top: line.height * 0.825,
    ...stageStyle,
    fontSize,
    fontWeight: line.fontWeight,
    fontVariantNumeric: stageStyle.fontVariantNumeric ?? "tabular-nums",
    color,
    ...line.arrive,
  };
}

/** The live counter, sized over its full range and turning to brand at end. */
export function RaceCounter({
  frame,
  counter,
  motion,
  ...line
}: Readonly<Props>): ReactNode {
  const tokens = useVideoTokens();
  const { scene } = tokens.color;
  const { fontSize, stageStyle } = _getCounterSizing({
    counter,
    line,
    text: tokens.text,
  });
  const { elapsed, done } = RaceStatsShared.getCounterProgress({
    frame,
    counter,
    motion,
  });
  const color = Motion.mixToken({
    t: done,
    from: scene.foreground,
    to: scene.brand,
  });
  const value = Motion.mix({
    t: elapsed,
    from: counter.from ?? 0,
    to: counter.to,
  });
  return (
    <div style={_getCounterStyle({ line, fontSize, stageStyle, color })}>
      {TextLayout.formatMetric({ value, precision: counter.precision ?? 1 })}
      {counter.unit ?? ""}
    </div>
  );
}
