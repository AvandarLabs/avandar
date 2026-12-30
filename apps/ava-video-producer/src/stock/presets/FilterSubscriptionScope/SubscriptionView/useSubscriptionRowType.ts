import {
  getRoomyTypeFromRooms,
  type LabelRoom,
  type RoomyType,
} from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  SUBSCRIPTION_PANEL,
  type SubscriptionPlace,
} from "../subscriptionLayoutHelpers";
import type { Input } from "../FilterSubscriptionScope.schema";

/** How the two lines of every row are set, from its first baseline down. */
export type SubscriptionRowType = {
  type: RoomyType;
  /** The room of a row's number, beside the category. */
  number: Omit<LabelRoom, "text">;
  /** The room of a category, and of the value under it. */
  category: Omit<LabelRoom, "text">;
  value: Omit<LabelRoom, "text">;
};

const USUAL_SIZE = 12;
/** The value's baseline under the category's, as a share of a row. */
const SECOND_LINE = { share: 0.42, most: 24 };
/** The largest letters two lines of a row have room for, as a share of it. */
const LARGEST = 0.32;
/** The room of a row's number, up to the words beside it. */
const NUMBER_ROOM = 18;
/** What a line keeps free under itself, and the letters over the next. */
const LETTERS = 11;

/** One type size for the categories and values of every view. */
export function useSubscriptionRowType({
  input: { records },
  place: { width, pitch },
}: Readonly<{ input: Input; place: SubscriptionPlace }>): SubscriptionRowType {
  const { inset, words, mark } = SUBSCRIPTION_PANEL;
  const second = Math.min(SECOND_LINE.most, pitch * SECOND_LINE.share);
  const room = width - words - inset;
  const category = { width: room, maxLines: 1, y: 0, bottom: second };
  const value = {
    width: room - mark.size - mark.room,
    maxLines: 1,
    y: second,
    bottom: pitch - LETTERS,
  };
  const number = { width: NUMBER_ROOM, maxLines: 1, y: 0, bottom: second };
  const themeSize = GraphicThemeHooks.useGraphicFontSize("md");
  const rooms = records.flatMap((record, index) => {
    return [
      { ...number, text: String(index + 1) },
      { ...category, text: record.category },
      { ...value, text: String(record.value) },
    ];
  });
  const type = getRoomyTypeFromRooms({
    role: GraphicThemeHooks.useGraphicTokens().text.graphic.data,
    themeSize: Math.min(themeSize, pitch * LARGEST),
    usualSize: USUAL_SIZE,
    rooms,
  });
  return { type, number, category, value };
}
