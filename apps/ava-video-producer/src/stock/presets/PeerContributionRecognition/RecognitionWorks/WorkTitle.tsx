import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../PeerContributionRecognition.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "contributions"> & {
  index: number;
  x: number;
  /** The top of what the title stands on: the card or its tab. */
  floor: number;
  color: string;
};

const TITLE = { y: 142, width: 180, maxLines: 4 };
/** From the last baseline down to what the title stands on. */
const DEPTH = 10;

/**
 * The name of a piece of work. It grows upward from its card, so a short title
 * stays by it.
 */
export function WorkTitle({
  contributions,
  index,
  x,
  floor,
  color,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const room = { ...TITLE, bottom: floor - 4 };
  const { fontSize, drop } = useRoomyType({
    step: "md",
    rooms: contributions.map(({ label }) => {
      return { ...room, text: label };
    }),
  });
  const { label } = contributions[index];
  const layout = getRoomyLabelLayout({ ...room, text: label, role, fontSize });
  const rise = layout ? getLastBaselineRise(layout) : 0;
  return (
    <LabelInRoom
      {...room}
      text={label}
      x={x}
      y={Math.max(TITLE.y + drop, floor - DEPTH - rise)}
      fontSize={fontSize}
      color={color}
      fit={{
        slotId: `contributions.${index}.label`,
        fieldPath: ["contributions", index, "label"],
      }}
    />
  );
}
