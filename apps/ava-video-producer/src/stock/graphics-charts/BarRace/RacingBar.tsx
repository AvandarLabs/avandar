import { ChartText } from "../ChartText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBarRaceRowSlots } from "../../presets/BarRace/getBarRaceTextSlots";
import { getPosedChartTextSlot } from "../../presets/legacy/getChartTextSlot";
import { BarShape } from "./BarShape";
import { getBarLayoutFromPhase } from "./getBarLayoutFromPhase";
import type { RacingBarData } from "./BarRace.types";
import type { ReactNode } from "react";

type Props = RacingBarData;
/** Renders BarRace's bar, its label and its interpolated value. */
export function RacingBar(props: Readonly<Props>): ReactNode {
  const { value, y, barColor } = getBarLayoutFromPhase(props);
  const theme = GraphicThemeHooks.useGraphicTheme();
  const [labelSlot, valueSlot] = getBarRaceRowSlots({
    bar: props.bar,
    index: props.i,
    theme,
    value,
  });
  return (
    <g key={props.bar.label}>
      <g opacity={props.labelOpacity}>
        <ChartText slot={getPosedChartTextSlot(labelSlot, 0, y)}>
          {props.bar.label}
        </ChartText>
      </g>
      <BarShape {...props} value={value} y={y} barColor={barColor} />
      <g opacity={props.labelOpacity}>
        <ChartText
          role="code"
          slot={getPosedChartTextSlot(valueSlot, 220 + value * 6, y)}
          fill={barColor}
        >
          {Math.round(value)}
        </ChartText>
      </g>
    </g>
  );
}
