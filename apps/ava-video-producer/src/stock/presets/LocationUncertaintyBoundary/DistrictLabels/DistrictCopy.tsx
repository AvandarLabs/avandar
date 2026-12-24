import { DistrictLabel } from "../DistrictLabel";
import type { Input } from "../LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

const DISTRICT_NUMBER_SIZE = 12;
const DISTRICT_LABEL_SIZE = 14;

/** Paints district copy at its authored placement. */
export function DistrictCopy({
  district,
  index,
  rise,
}: Readonly<{
  district: Input["districts"][number];
  index: number;
  rise: number;
}>): ReactNode {
  const y = 132 + index * 40;
  return (
    <g>
      <DistrictLabel
        text={String(index + 1)}
        x={480}
        y={y}
        width={24}
        fontSize={DISTRICT_NUMBER_SIZE}
        maxLines={1}
        canvasOffset={{ x: 0, y: rise }}
        slotId={`districts.${index}.index`}
        fieldPath={["districts", index]}
      />
      <DistrictLabel
        text={district.label}
        x={520}
        y={y}
        width={380}
        fontSize={DISTRICT_LABEL_SIZE}
        maxLines={2}
        canvasOffset={{ x: 0, y: rise }}
        slotId={`districts.${index}.label`}
        fieldPath={["districts", index, "label"]}
      />
    </g>
  );
}
