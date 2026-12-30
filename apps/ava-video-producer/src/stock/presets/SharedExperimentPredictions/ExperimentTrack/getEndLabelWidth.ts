import { ClassicTextMetrics } from "../../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

/** Large enough that whole pixels of a letter no longer matter. */
const MEASURED_SIZE = 1000;

/**
 * The width of the slot for the label at the end of the ruler. Arial is
 * wrapped at widths with much to spare, which breaks a unit such as
 * "centimeters" although its letters fit the room. Such a word gets the slot
 * it takes to stay whole, as long as every line is painted inside the room.
 * All other labels get the room itself.
 */
export function getEndLabelWidth({
  text,
  fontSize,
  role: { fontId, letterSpacing = 0 },
  room,
}: Readonly<{
  text: string;
  fontSize: number;
  role: ResolvedTypeStyle;
  /** From the start of the label to the edge that it must not cross. */
  room: number;
}>): number {
  if (fontId !== "arial" || letterSpacing > 0) {
    return room;
  }
  const width = Math.max(
    room,
    ...text.split(/\s+/u).map((word) => {
      return ClassicTextMetrics.stockWidth({ text: word, fontSize });
    }),
  );
  const isInRoom = ClassicTextMetrics.wrapStockTextWithoutLineLimit({
    text,
    width,
    fontSize,
  }).every((line) => {
    const painted = ClassicTextMetrics.width({
      text: line,
      fontSize: MEASURED_SIZE,
    });
    return (painted * fontSize) / MEASURED_SIZE <= room;
  });
  return isInRoom ? width : room;
}
