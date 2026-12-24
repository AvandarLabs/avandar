import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";

/** A label, the column it is set in and the room it has up and down. */
export type ChartLabelRoom = Omit<LabelRoom, "fontSize"> & {
  /** Where the room over the label ends. */
  top: number;
};

/** Where a label stands at a type size. */
export type GetChartLabelRoom = (fontSize: number) => ChartLabelRoom;

/** A measured label, and how much smaller it is painted than measured. */
export type ChartLabelFit = { fitted: StockTextLayout; scale: number };
