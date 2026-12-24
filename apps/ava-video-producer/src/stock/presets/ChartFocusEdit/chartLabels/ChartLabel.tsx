import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useChartLabels } from "./useChartLabels";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ChartLabelRoom } from "./chartLabels.types";
import type { ReactNode } from "react";

type Props = {
  /** Where the label stands, at any size. */
  room: ChartLabelRoom;
  color?: string;
  /** Its size in a theme with small type, if it is not that of the others. */
  leastSize?: FitTextSize;
};

/** A label with a place of its own, such as a heading or the unit. */
export function ChartLabel({
  room,
  color,
  leastSize,
}: Readonly<Props>): ReactNode {
  const getRoom = (): ChartLabelRoom => {
    return room;
  };
  const [fitted] = useChartLabels({ getRooms: [getRoom], leastSize });
  return <PaintedFitText fitted={fitted} color={color} />;
}
