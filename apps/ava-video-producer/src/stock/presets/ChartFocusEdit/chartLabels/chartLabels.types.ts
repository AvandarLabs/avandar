import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";

/** A label, the column it is set in and the room it has up and down. */
export type ChartLabelRoom = Omit<LabelRoom, "fontSize"> & {
  /** Where the room over the label ends. */
  top: number;
};

/** Where a label stands at a type size. */
export type GetChartLabelRoom = (fontSize: FitTextSize) => ChartLabelRoom;
