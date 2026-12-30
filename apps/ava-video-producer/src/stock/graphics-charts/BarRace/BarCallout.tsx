import { BarGlyph } from "./BarGlyph";
import { CALLOUT } from "./BarRace.constants";
import { CalloutName } from "./CalloutName";
import { CalloutValue } from "./CalloutValue";
import type { BarColors, RaceBar } from "./BarRace.types";
import type { CalloutType } from "./useCalloutType";
import type { ReactNode } from "react";

type Props = {
  bar: RaceBar;
  barIndex: number;
  value: number;
  /** The middle of the callout's row. */
  y: number;
  colors: BarColors;
  type: CalloutType;
};

/** A bar's mark, name and value, in a place that stays still in the race. */
export function BarCallout({
  bar,
  barIndex,
  value,
  y,
  colors,
  type,
}: Readonly<Props>): ReactNode {
  return (
    <g data-bar-callout={barIndex}>
      <BarGlyph
        place="callout"
        x={CALLOUT.glyphX}
        color={colors.mark}
        {...{ barIndex, y }}
      />
      <CalloutName
        label={bar.label}
        y={y - CALLOUT.labelRise}
        size={type.nameSize}
        {...{ barIndex }}
      />
      <CalloutValue
        y={y + type.valueDrop}
        size={type.valueSize}
        color={colors.value}
        {...{ barIndex, value }}
      />
    </g>
  );
}
