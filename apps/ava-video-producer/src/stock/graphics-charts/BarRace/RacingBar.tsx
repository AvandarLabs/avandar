import { Text } from "../../graphics-common/Text";
import { BAR_LABEL_SIZE } from "./BarRace.constants";
import { BarShape } from "./BarShape";
import { getBarLayoutFromPhase } from "./getBarLayoutFromPhase";
import { useRacingBarValueFit } from "./useRacingBarValueFit";
import type { RacingBarData } from "./BarRace.types";
import type { ReactNode } from "react";

type Props = RacingBarData;
/** Renders BarRace's bar, its label and its interpolated value. */
export function RacingBar(props: Readonly<Props>): ReactNode {
  const { bar, i } = props;
  const { value, y, barColor } = getBarLayoutFromPhase(props);
  const valueFit = useRacingBarValueFit({
    bar,
    i,
    x: 220 + value * 6,
    y: y + 29,
    value,
  });
  return (
    <g key={props.bar.label}>
      <g opacity={props.labelOpacity}>
        <Text
          x={177}
          y={y + 29}
          size={BAR_LABEL_SIZE}
          anchor="end"
          fit={{
            slotId: `bars.${i}.label`,
            fieldPath: ["bars", i, "label"],
            width: 113,
            classicReference: { fontId: "arial", fontSize: 23 },
          }}
        >
          {props.bar.label}
        </Text>
      </g>
      <BarShape {...props} value={value} y={y} barColor={barColor} />
      <g opacity={props.labelOpacity}>
        {valueFit ? (
          <Text
            role="code"
            x={220 + value * 6}
            y={y + 29}
            fill={barColor}
            fit={valueFit}
          >
            {Math.round(value)}
          </Text>
        ) : null}
      </g>
    </g>
  );
}
