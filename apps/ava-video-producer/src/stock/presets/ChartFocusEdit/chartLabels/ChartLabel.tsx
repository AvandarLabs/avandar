import { PaintedChartLabel } from "./PaintedChartLabel";
import { useChartLabels } from "./useChartLabels";
import type { ChartLabelRoom } from "./chartLabels.types";
import type { ReactNode } from "react";

type Props = {
  /** Where the label stands, at any size. */
  room: ChartLabelRoom;
  color?: string;
  /** Its size in the themes that ship, if it is not that of the others. */
  baselineSize?: number;
};

/** A label with a place of its own, such as a heading or the unit. */
export function ChartLabel({
  room,
  color,
  baselineSize,
}: Readonly<Props>): ReactNode {
  const getRoom = (): ChartLabelRoom => {
    return room;
  };
  const [label] = useChartLabels({ getRooms: [getRoom], baselineSize });
  return <PaintedChartLabel label={label} color={color} />;
}
