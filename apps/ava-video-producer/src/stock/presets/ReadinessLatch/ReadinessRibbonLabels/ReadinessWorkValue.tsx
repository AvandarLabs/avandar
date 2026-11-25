import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GeospatialRawText } from "../../geospatial/GeospatialRawText";
import type { ReactNode } from "react";

type Props = {
  index: number;
  workUnits: number;
  value: {
    x: number;
    y: number;
    fill: string;
    fontSize: number;
    fontFamily: string;
  };
};

/** Paints one raw participant work quantity through a checked slot. */
export function ReadinessWorkValue({
  index,
  workUnits,
  value,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(`participants.${index}.workUnits`);
  return (
    <GeospatialRawText slot={slot} fill={value.fill}>
      <text {...value}>{workUnits}</text>
    </GeospatialRawText>
  );
}
