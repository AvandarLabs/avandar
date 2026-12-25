import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLineRole } from "./getLineRole";
import { SPINE_ROWS } from "./spineLayout.constants";
import { SpineLine } from "./SpineLine";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./EntitySpineAssembly.schema";
import type { ReactNode } from "react";

type Props = { field: Input["field"] };

const COLUMN = { x: SPINE_ROWS.valueX, width: 250 };
/** The name of the values. */
const NAME = { ...COLUMN, y: 36, bottom: 84, maxLines: 3 };
/** The last baseline of the name, however many lines it has. */
const NAME_LAST = 78;
/** The unit, right above the first row. */
const UNIT = { ...COLUMN, y: 98, bottom: 116, maxLines: 1 };
/** The widest unit, which then starts to the left of the values. */
const UNIT_WIDTH = 440;

/** Where the unit starts, so that a long one still ends in the frame. */
function useUnitX({
  text,
  fontSize,
}: Readonly<{ text: string; fontSize: RoomyType["fontSize"] }>): number {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const line = { text, fontSize, width: UNIT_WIDTH };
  const role = getLineRole({ ...line, role: data, room: UNIT_WIDTH });
  const layout = getRoomyLabelLayout({ ...line, role, maxLines: 1 });
  const painted = layout ? getPaintedWidthFromLayout(layout) : UNIT_WIDTH;
  return Math.min(COLUMN.x, COLUMN.x + COLUMN.width - painted);
}

/** What the values of the rows mean, over their column. */
export function SpineFieldHeading({ field }: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const name = { ...NAME, text: field.label };
  const unit = { ...UNIT, text: field.unit };
  const { fontSize } = useRoomyType({ step: "md", rooms: [name] });
  const unitType = useRoomyType({ step: "3xs", rooms: [unit] });
  const unitX = useUnitX({ text: unit.text, fontSize: unitType.fontSize });
  const layout = getRoomyLabelLayout({ ...name, role, fontSize });
  return (
    <>
      <RoomyLabel
        {...name}
        y={NAME_LAST - (layout ? getLastBaselineRise(layout) : 0)}
        type={{ fontSize, drop: 0 }}
        fit={{ slotId: "field.label", fieldPath: ["field", "label"] }}
      />
      <SpineLine
        text={unit.text}
        x={unitX}
        y={UNIT.y + unitType.drop}
        width={UNIT_WIDTH}
        room={UNIT_WIDTH}
        fontSize={unitType.fontSize}
        fit={{ slotId: "field.unit", fieldPath: ["field", "unit"] }}
      />
    </>
  );
}
