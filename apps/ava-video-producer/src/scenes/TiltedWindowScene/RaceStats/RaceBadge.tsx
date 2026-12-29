import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { StageTheme } from "../../StageTheme/StageTheme";
import { type StatLineProps } from "./RaceStatsShared/RaceStatsShared.types";
import type { ReactNode } from "react";

type Props = StatLineProps & Readonly<{ badge: string }>;
/**
 * Places the comparison badge beside the arriving statistics in `RaceStats`.
 */
export function RaceBadge({ badge, ...line }: Readonly<Props>): ReactNode {
  const tokens = useVideoTokens();
  const fontSize = line.height * 0.026;
  return (
    <div
      style={{
        position: "absolute",
        right: line.width * 0.04,
        top: line.height * 0.095,
        ...StageTheme.getStageTextStyle({
          role: tokens.text.stage.windowHeadline,
          fields: [],
          sizePx: fontSize,
        }),
        fontSize,
        fontWeight: line.fontWeight,
        color: tokens.color.scene.brand,
        ...line.arrive,
      }}
    >
      {badge}
    </div>
  );
}
