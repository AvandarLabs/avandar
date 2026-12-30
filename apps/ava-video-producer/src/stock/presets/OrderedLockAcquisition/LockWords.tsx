import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getClassicSlotWithRoom } from "../../primitives/LabelInRoom/getClassicSlotWithRoom";
import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LOCK_CUES } from "./lockCues.constants";
import { LOCK_GRID } from "./lockLayout.constants";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "copy"> & { frame: number };

const HEADING = { y: 30, bottom: 48, width: 850, maxLines: 1 };
const CONTEXT = { y: 580, bottom: 597, width: 850, maxLines: 1 };

/**
 * The state above the keys and the example below them. Both states are always
 * measured, so that one that does not fit is reported before its frame.
 */
export function LockWords({ copy, frame }: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const rooms = {
    before: { ...HEADING, text: copy.before },
    after: { ...HEADING, text: copy.after },
    context: { ...CONTEXT, text: copy.context },
  };
  const { fontSize, drop } = useRoomyType({
    step: "xs",
    rooms: Object.values(rooms),
  });
  const measure = (field: keyof typeof rooms) => {
    const { y, ...room } = rooms[field];
    const slot = getRoomyLabelSlot({
      ...room,
      item: collector?.item ?? "stock-graphic",
      role,
      x: LOCK_GRID.names,
      y: y + drop,
      fontSize,
      fit: { slotId: `copy.${field}`, fieldPath: ["copy", field] },
    });
    // Letters that a theme sets too far apart for the line move closer.
    return measureSlotForPaint({
      collector,
      slot: getClassicSlotWithRoom({
        slot,
        hasRoom: () => {
          return true;
        },
      }),
    });
  };
  const [before, after, context] = [
    measure("before"),
    measure("after"),
    measure("context"),
  ];
  return (
    <>
      <PaintedFitText fitted={frame >= LOCK_CUES.after ? after : before} />
      <PaintedFitText fitted={context} />
    </>
  );
}
