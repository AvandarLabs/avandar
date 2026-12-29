import {
  FIT_TEXT_SIZES,
  getTextLinesFromLayout,
} from "../../primitives/FitText/wrapTextToLines";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import { isPickerRecordLeftOut } from "./isPickerRecordLeftOut";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { LabelRoom } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "./GroupedValuePicker.schema";

/** The words for a value in its record's tile. */
const VALUE_ROOM = { y: 224, bottom: 288, width: 128, maxLines: 5 };

/** The same above the words of a record that does not count. */
const SHORT_VALUE_ROOM = { ...VALUE_ROOM, bottom: 275 };

/** Where a word for a missing value starts that takes every line there is. */
const HIGH_VALUE_Y = 211;

/** The size long words are set in, whatever the theme asks for. */
const LEAST_SIZE = FIT_TEXT_SIZES[0];

/** The room for the value of a record, above its status if it has one. */
export function getPickerValueRoom({
  input,
  value,
  role,
}: Readonly<{
  input: Input;
  value: number | null;
  role: ResolvedTypeStyle;
}>): LabelRoom {
  const text = value === null ? input.labels.missing : String(value);
  if (!isPickerRecordLeftOut({ input, value })) {
    return { ...VALUE_ROOM, text };
  }
  const { width, maxLines } = SHORT_VALUE_ROOM;
  const layout = getRoomyLabelLayout({
    role: { ...role, letterSpacing: undefined },
    text,
    width,
    fontSize: LEAST_SIZE,
  });
  const isFull = !layout || getTextLinesFromLayout(layout).length >= maxLines;
  return {
    ...SHORT_VALUE_ROOM,
    text,
    ...(isFull ? { y: HIGH_VALUE_Y } : {}),
  };
}
