import { StageTheme } from "../../StageTheme/StageTheme";
import css from "./MetricFigure.module.css";
import { MetricNumber } from "./MetricNumber/MetricNumber";
import type { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import type {
  useVideoTheme,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import type { TextLayout } from "../../layout/TextLayout";
import type { MetricInks } from "../getMetricInksFromScene";
import type { ReactNode } from "react";
/** Figure entry rise in pixels. */
const FIGURE_RISE = 10;
type Props = {
  frame: number;
  tokens: ReturnType<typeof useVideoTokens>;
  motion: ReturnType<typeof useVideoMotion>;
  lineHeights: ReturnType<typeof useVideoTheme>["mantine"]["lineHeights"];
  inks: MetricInks;
  unit: string | undefined;
  layout: ReturnType<typeof TextLayout.fitMetricContent>;
  display: string;
  widestDisplay: string | undefined;
  settled: boolean;
};
/** Renders metric figure. */
export function MetricFigure({
  frame,
  tokens,
  motion,
  lineHeights,
  inks,
  unit,
  layout,
  display,
  widestDisplay,
  settled,
}: Readonly<Props>): ReactNode {
  return (
    <div
      className={css.metricFigurediv1}
      style={{
        height: layout.numberHeight,
        gap: layout.unitGap,
        margin: `${layout.numberGap}px 0`,
        ...(settled ? {} : motion.enter(frame, 12, { y: FIGURE_RISE })),
      }}
    >
      <MetricNumber
        {...{ tokens, inks, layout, display, widestDisplay }}
        hasUnit={Boolean(unit)}
      />
      {unit ? (
        <span
          style={{
            ...StageTheme.getStageTextStyle({
              role: tokens.text.stage.sceneBody,
              fields: [],
              sizePx: layout.unitSize,
            }),
            fontSize: layout.unitSize,
            lineHeight: lineHeights["120"],
            color: inks.unit,
          }}
        >
          {unit}
        </span>
      ) : null}
    </div>
  );
}
