import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLabelRise } from "./getLabelRise";
import { getMovableLabelLayout } from "./getMovableLabelLayout";

/** Labels that stand on one line or take turns there, in one size. */
export type LabelRow = {
  /** The size of all of them. */
  fontSize: ReturnType<typeof useRoomyType>["fontSize"];
  /** Their first baseline. */
  y: number;
  /** The end of the longest one, so that nothing moves when it comes. */
  bottom: number;
};

type Room = {
  width: number;
  maxLines: number;
  /** Where the room of the row ends. */
  bottom: number;
};

/** The room under a baseline, as a share of the type size. */
const DEPTH = 0.3;

type UseLabelRowOptions = {
  step: Parameters<typeof useRoomyType>[0]["step"];
  texts: readonly string[];
  /** The first baseline of letters in their usual size. */
  y: number;
  room: Room;
  linesForLarger: number;
};

/**
 * The size of a row of labels, its first baseline and its end. A larger type
 * step of the theme is followed as long as every label fits `linesForLarger`
 * lines, with the letters as far apart as they are painted. Start the next row
 * at `bottom`, however many lines this one takes.
 */
export function useLabelRow({
  step,
  texts,
  y,
  room: { bottom, ...column },
  linesForLarger,
}: Readonly<UseLabelRowOptions>): LabelRow {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const rooms = texts.map((text) => {
    return { ...column, text, y, bottom, maxLines: linesForLarger };
  });
  const larger = useRoomyType({ step, rooms });
  const usual = useRoomyType({
    step,
    rooms: rooms.map((room) => {
      return { ...room, bottom: -Infinity };
    }),
  });
  const isLargerWrapped = texts.some((text) => {
    const room = { ...column, height: Infinity };
    const layout = getMovableLabelLayout({ text, room, type: larger, role });
    return !layout || getTextLinesFromLayout(layout).length > linesForLarger;
  });
  const type = isLargerWrapped ? usual : larger;
  const { drop, fontSize } = type;
  const height = bottom - y - drop;
  const rise = getLabelRise({ texts, room: { ...column, height }, type, role });
  return {
    fontSize,
    y: y + drop,
    bottom: y + drop + rise + DEPTH * fontSize,
  };
}
