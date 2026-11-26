import { CarbonCheckedFitText } from "../CarbonCheckedFitText";
import { EmissionRibbon } from "./EmissionRibbon";
import { type Props } from "./OperatingEmissionRowShared/OperatingEmissionRowShared.types";
import type { ReactNode } from "react";

/** One CO2e source enters its own accounting ribbon without invented mass. */
export function OperatingEmissionRow({
  row,
  index,
  frame,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <CarbonCheckedFitText slotId={`operatingEmissions.${index}.label`} />
      <CarbonCheckedFitText slotId={`operatingEmissions.${index}.tonnesCO2e`} />
      <CarbonCheckedFitText slotId={`operatingEmissions.${index}.unit`} />
      <EmissionRibbon row={row} index={index} frame={frame} />
    </g>
  );
}
