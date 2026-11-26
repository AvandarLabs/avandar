import { PopulationCheckedLabel } from "../PopulationCheckedLabel";
import { useZoneFractionPresentation } from "./useZoneFractionPresentation";
import { ZoneFractionValues } from "./ZoneFractionValues";
import type { Input } from "../PopulationNormalizedMap.schema";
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
  const presentation = useZoneFractionPresentation(props);

  return (
    <g data-fraction-zone={props.zone.id}>
      <g>
        <PopulationCheckedLabel
          slotId={`zones.${props.index}.label`}
          text={props.zone.label}
        />
      </g>
      <ZoneFractionValues {...presentation} index={props.index} />
      <PopulationCheckedLabel
        slotId={`zones.${props.index}.value`}
        text={String(props.frame < 72 ? props.zone.records : presentation.rate)}
        color={props.accent}
      />
    </g>
  );
}
