import { Text } from "../../../graphics-common/Text";
import { getGeospatialRawTextSlot } from "../../geospatial/geospatialTextSlots";
import { getGridTokenSlotAtPoint } from "../getGridTextSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { makeGridSceneFromInputAndFrame } from "../makeGridSceneFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  slots: readonly TextSlot[];
  point: ReturnType<typeof makeGridSceneFromInputAndFrame>["points"][number];
};
/** Applies the current circle pose to its checked intrinsic token text. */
export function GridTokenText({ slots, point }: Readonly<Props>): ReactNode {
  const slot = getGridTokenSlotAtPoint(
    getGeospatialRawTextSlot(slots, `points.${point.index}.token`),
    point,
  );
  return (
    <Text role="data" x={slot.x} y={slot.y} anchor="middle" slotContext={slot}>
      {point.index + 1}
    </Text>
  );
}
