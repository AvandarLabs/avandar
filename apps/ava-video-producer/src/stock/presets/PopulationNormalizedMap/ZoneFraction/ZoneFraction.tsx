import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useZoneFractionPresentation } from "./useZoneFractionPresentation";
import { ZoneFractionValues } from "./ZoneFractionValues";
import { ZoneRate } from "./ZoneRate";
import type { Input } from "../PopulationNormalizedMap.schema.ts";
import type { ReactNode } from "react";

type Props = {
  zone: Input["zones"][number];
  index: number;
  input: Input;
  frame: number;
  accent: string;
};
/** Every denominator stays present even when the numerator hold is disabled. */
export function ZoneFraction(props: Readonly<Props>): ReactNode {
  const { index } = props;
  const presentation = useZoneFractionPresentation(props);

  return (
    <g data-fraction-zone={props.zone.id}>
      <LabelSlots
        fits={[
          {
            slotId: `zones.${index}.label`,
            fieldPath: ["zones", index, "label"],
          },
        ]}
        labels={[[props.zone.label, 600, presentation.y, 340, 12, 1]]}
      />
      <ZoneFractionValues {...presentation} index={index} />
      <ZoneRate
        index={index}
        count={props.zone.records}
        rate={presentation.rate}
        color={props.accent}
        y={presentation.y + 42}
        isNormalized={props.frame >= 72}
      />
    </g>
  );
}
