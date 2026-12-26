import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerValueRoom } from "./getPickerValueRoom";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "./GroupedValuePicker.schema";

/** The line of a value in the shortest copy there is. */
const COPY_ROOM = { y: 14, bottom: 23, width: 128, maxLines: 2 };

/** One size for the values in their tiles and on their copies. */
export function usePickerRecordType(input: Readonly<Input>): RoomyType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  return useRoomyType({
    step: "3xs",
    rooms: input.observations.flatMap(({ value }) => {
      return [
        getPickerValueRoom({ input, value, role }),
        ...(value === null ? [] : [{ ...COPY_ROOM, text: String(value) }]),
      ];
    }),
  });
}
