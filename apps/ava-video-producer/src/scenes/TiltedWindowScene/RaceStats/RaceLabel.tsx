import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { StageTheme } from "../../StageTheme/StageTheme";
import { TiltedWindowLayout } from "../TiltedWindowLayout";
import { RaceStatsShared } from "./RaceStatsShared/RaceStatsShared";
import { type StatLineProps } from "./RaceStatsShared/RaceStatsShared.types";
import type { ReactNode } from "react";

type Props = StatLineProps &
  Readonly<{ label: string; badge: string | undefined }>;
/** Labels a comparison column as its statistics arrive in `RaceStats`. */
export function RaceLabel({
  label,
  badge,
  ...line
}: Readonly<Props>): ReactNode {
  const tokens = useVideoTokens();
  const fontSize = TiltedWindowLayout.fitLabel({
    label,
    badge,
    side: line.side,
    width: line.width,
    height: line.height,
    text: tokens.text,
  });
  return (
    <div
      style={{
        position: "absolute",
        left: RaceStatsShared.getStatLeft(line),
        top: line.height * 0.085,
        ...StageTheme.getStageTextStyle({
          role: tokens.text.stage.windowHeadline,
          fields: [],
          sizePx: fontSize,
        }),
        fontSize,
        fontWeight: line.fontWeight,
        ...line.arrive,
      }}
    >
      {label}
    </div>
  );
}
