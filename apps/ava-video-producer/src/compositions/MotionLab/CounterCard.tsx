// Registers the bundled faces the theme's text roles name.
import "../../fonts";
import { Motion } from "../../motion";
import { TextLayout } from "../../scenes/layout/TextLayout";
import { StageTheme } from "../../scenes/StageTheme/StageTheme";
import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import { useVideoTheme } from "../../videoTheme/videoThemeHelpers";
import { CounterProgressBar } from "./CounterProgressBar";
import { MotionLabShared } from "./MotionLabShared";
import { SectionLabel } from "./SectionLabel";
import type { ResolvedVideoTheme } from "../../videoTheme/videoTheme.types";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  frame: number;
};

function _getCounterStyle(theme: Readonly<ResolvedVideoTheme>): {
  fontSize: number | string;
  stageStyle: CSSProperties;
} {
  const { atomic, mantine, semantic } = theme;
  const targetSize = Number.parseFloat(mantine.fontSizes["108"]);
  const counterRole = {
    ...semantic.text.stage.appBody,
    fontWeight: atomic.fontWeight.semibold,
    letterSpacing: atomic.letterSpacing.largeCounter,
    fontVariantNumeric: "tabular-nums" as const,
  };
  const isCurated = Boolean(
    TextLayout.measureTextRun({
      text: "0",
      fontSize: targetSize,
      role: counterRole,
    }),
  );
  if (!isCurated) {
    return { fontSize: mantine.fontSizes["108"], stageStyle: {} };
  }
  const fittedSize =
    TextLayout.fitCounterRange({
      from: 0,
      to: MotionLabShared.COUNT_TO,
      precision: 0,
      width: 736 - Number.parseFloat(mantine.spacing.sm) * 2,
      maxFontSize: targetSize,
      minFontSize: 48,
      role: counterRole,
      defaultLineHeight: Number.parseFloat(mantine.lineHeights["115"]),
    })?.fontSize ?? targetSize;
  return {
    fontSize: fittedSize,
    stageStyle: StageTheme.getStageTextStyle({
      role: counterRole,
      fields: ["fontFamily"],
      sizePx: fittedSize,
    }),
  };
}

/** Demonstrates a rising total and matching progress bar in `MotionLab`. */
export function CounterCard({ frame }: Readonly<Props>): ReactNode {
  const theme = useVideoTheme();
  const { atomic, mantine } = theme;
  const motion = useVideoMotion();
  const panel = MotionLabShared.usePanelStyle();
  const progress = motion.ramp(
    frame,
    MotionLabShared.COUNT_AT,
    motion.scale(MotionLabShared.FRAMES.count),
    motion.reveal.easing,
  );
  const { fontSize, stageStyle } = _getCounterStyle(theme);
  return (
    <div
      style={{
        ...panel,
        left: 804,
        top: 444,
        width: 736,
        height: 300,
        padding: mantine.spacing.sm,
      }}
    >
      <SectionLabel>COUNT TOWARD A RESULT</SectionLabel>
      <div
        style={{
          marginTop: mantine.spacing["18"],
          ...stageStyle,
          fontSize,
          lineHeight: mantine.lineHeights["115"],
          fontWeight: atomic.fontWeight.semibold,
          fontVariantNumeric: "tabular-nums",
          letterSpacing: `${atomic.letterSpacing.largeCounter}em`,
        }}
      >
        {Math.round(
          Motion.mix({ t: progress, from: 0, to: MotionLabShared.COUNT_TO }),
        ).toLocaleString("en-US")}
      </div>
      <CounterProgressBar progress={progress} />
    </div>
  );
}
