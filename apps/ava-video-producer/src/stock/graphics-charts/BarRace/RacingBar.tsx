import { Text } from "../../graphics-common/Text";
import { BAR_LABEL_SIZE } from "./BarRace.constants";
import { BarShape } from "./BarShape";
import { getBarLayoutFromPhase } from "./getBarLayoutFromPhase";
import {
  getRacingBarValuePose,
  useRacingBarValueFit,
} from "./useRacingBarValueFit";
import type { RacingBarData } from "./BarRace.types";
import type { ReactNode } from "react";

type Props = RacingBarData;
/** Renders BarRace's bar, its label and its interpolated value. */
export function RacingBar(props: Readonly<Props>): ReactNode {
  const { bar, i } = props;
  const { value, y, barColor } = getBarLayoutFromPhase(props);
  const valuePose = getRacingBarValuePose({ value, y });
  const valueFit = useRacingBarValueFit({ bar, barIndex: i, pose: valuePose });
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
            x={valuePose.x}
            y={valuePose.y}
            fill={barColor}
            fit={valueFit}
          >
            {valuePose.text}
          </Text>
        ) : null}
      </g>
    </g>
  );
}
