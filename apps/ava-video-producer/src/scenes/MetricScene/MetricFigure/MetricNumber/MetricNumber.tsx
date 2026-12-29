import { StageTheme } from "../../../StageTheme/StageTheme";
import css from "./MetricNumber.module.css";
import type { useVideoTokens } from "../../../../videoTheme/videoThemeHelpers";
import type { TextLayout } from "../../../layout/TextLayout";
import type { MetricInks } from "../../getMetricInksFromScene";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof useVideoTokens>;
  inks: MetricInks;
  layout: ReturnType<typeof TextLayout.fitMetricContent>;
  display: string;
  /** The widest value of the count, to keep room for it from the start. */
  widestDisplay: string | undefined;
  hasUnit: boolean;
};
/**
 * Renders metric number. With a widest value it fills one steady slot, in
 * which a shorter number stands next to its unit, or centered without one.
 */
export function MetricNumber({
  tokens,
  inks,
  layout,
  display,
  widestDisplay,
  hasUnit,
}: Readonly<Props>): ReactNode {
  const style = {
    fontSize: layout.numberSize,
    ...StageTheme.getStageTextStyle({
      role: tokens.text.stage.figure,
      fields: ["lineHeight", "fontWeight", "letterSpacing"],
      sizePx: layout.numberSize,
    }),
    color: inks.figure,
  };
  if (widestDisplay === undefined) {
    return <span style={style}>{display}</span>;
  }
  return (
    <span
      className={css.metricNumberSlot}
      data-widest={widestDisplay}
      // As high as the room the stack keeps for the number, whatever line
      // height the theme sets, so the number stays between label and detail.
      style={{ ...style, lineHeight: `${layout.numberHeight}px` }}
    >
      <span style={{ justifySelf: hasUnit ? "end" : "center" }}>{display}</span>
    </span>
  );
}
