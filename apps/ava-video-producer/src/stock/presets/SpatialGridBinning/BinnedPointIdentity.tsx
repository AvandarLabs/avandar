import { Text } from "../../graphics-common/Text";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import { useGridTextSlots } from "./GridTextSlotsContext";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SpatialGridBinning.schema";
import type { ReactNode } from "react";

type ParentProps = GraphicProps & { input: Input };

type Props = {
  point: Readonly<ParentProps>["input"]["points"][number];
  index: number;
};

/** Renders the binned point identity in authored paint order. */
export function BinnedPointIdentity(options: Readonly<Props>): ReactNode {
  const slots = useGridTextSlots();
  const slot = getGeospatialRawTextSlot(
    slots,
    `points.${options.index}.number`,
  );
  return (
    <g key={options.point.id}>
      <Text x={slot.x} y={slot.y} role="data" slotContext={slot}>
        {options.index + 1}·
      </Text>
      <GeospatialLabels slots={slots} ids={[`points.${options.index}.id`]} />
    </g>
  );
}
