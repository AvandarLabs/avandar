import {
  getReadableColor,
  LEAST_CONTRAST,
} from "../../../stock/graphics-charts/BarRace/getReadableColor";
import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { StageTheme } from "../../StageTheme/StageTheme";
import { PAIR_BOXES } from "../windowTilt";
import { type StatLineProps } from "./RaceStatsShared/RaceStatsShared.types";
import type { ReactNode } from "react";

type Props = StatLineProps & Readonly<{ stat: string }>;
/** The stat under the window, right-aligned to its edge. */
export function RaceStat({ stat, ...line }: Readonly<Props>): ReactNode {
  const tokens = useVideoTokens();
  const { scene } = tokens.color;
  const box = PAIR_BOXES[line.side];
  const fontSize = line.height * 0.026;
  return (
    <div
      style={{
        position: "absolute",
        right: line.width * (1 - box.x - box.width) + line.width * 0.01,
        top: line.height * 0.885,
        ...StageTheme.getStageTextStyle({
          role: tokens.text.stage.sceneBody,
          fields: [],
          sizePx: fontSize,
        }),
        fontSize,
        color: getReadableColor({
          color: scene.mutedForeground,
          textColor: scene.foreground,
          ground: scene.ground,
          least: LEAST_CONTRAST.text,
        }),
        ...line.arrive,
      }}
    >
      {stat}
    </div>
  );
}
