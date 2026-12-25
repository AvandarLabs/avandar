import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePanelContainer } from "./usePanelContainer";
import type { ReactNode } from "react";

type Props = { text: string };

const ROOM = { x: 360, width: 190, maxLines: 4 };
/** The first baseline of the longest label, and the last one of all. */
const FIRST = 172;
const LAST = 232;
/** The deepest that letters of the last line reach. */
const BOTTOM = 239;

/** The name of the sum. It ends right above it and grows upward. */
export function LocalResultLabel({ text }: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const container = usePanelContainer("local");
  const type = useRoomyType({
    step: "xs",
    rooms: [{ ...ROOM, text, y: FIRST, bottom: BOTTOM }],
  });
  const layout = getRoomyLabelLayout({
    ...ROOM,
    text,
    role,
    fontSize: type.fontSize,
  });
  const rise = layout ? getLastBaselineRise(layout) : 0;
  return (
    <RoomyLabel
      {...ROOM}
      text={text}
      y={LAST - rise - type.drop}
      bottom={BOTTOM}
      type={type}
      card="surface"
      fit={{
        slotId: "boundaryLabels.result",
        fieldPath: ["boundaryLabels", "result"],
        container,
      }}
    />
  );
}
