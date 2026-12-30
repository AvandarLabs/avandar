import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { LABEL_ROOMS } from "../labelRooms.constants";
import { GRID } from "../registrationPlaces.constants";
import { getRestingEdgeTexts, type AxisTransform } from "./overlayAxisHelpers";
import { useNumberWidth } from "./useNumberWidth";
import type { RegistrationType } from "../useRegistrationType";
import type { ReactNode } from "react";

type Props = {
  text: string;
  color: string;
  types: Readonly<Pick<RegistrationType, "overlayName" | "numbers">>;
  /** Of the axis whose numbers are on its left, under the first grid. */
  transform: AxisTransform;
};

/** The least way from the first grid to the name of the second one. */
const NAME_GAP = 28;
/** The least way from the last number to the name. */
const NUMBER_GAP = 8;

/** Whose numbers they are that stand along the first grid. */
export function OverlayName({
  text,
  color,
  types: {
    overlayName: { fontSize, drop },
    numbers,
  },
  transform,
}: Readonly<Props>): ReactNode {
  const room = LABEL_ROOMS.overlayName;
  const getWidth = useNumberWidth(numbers);
  // The last number is centered on the corner of the first grid. The name is
  // clear of it from the start, so it stays where it is when decimals appear.
  const reach = Math.max(
    0,
    ...getRestingEdgeTexts(transform).map((edge) => {
      return getWidth(edge) / 2 + NUMBER_GAP;
    }),
  );
  return (
    <LabelInRoom
      {...{ ...room, text, color, fontSize }}
      x={GRID.left.source + GRID.size + Math.max(NAME_GAP, reach)}
      y={room.y + drop}
      fit={{ slotId: "overlay.name", fieldPath: ["frames", "target"] }}
    />
  );
}
