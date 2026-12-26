import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { TABLE } from "../shelterPlaces.constants";
import type { StackRoom } from "../WordStack/getWordStack";
import type { ReactNode } from "react";

type Props = {
  result: "shortfall" | "spare";
  room: StackRoom;
  color: string;
};

const { x, right } = TABLE.box;

/** The line around one result and its words. */
export function ResultBox({
  result,
  room: { top, bottom },
  color,
}: Readonly<Props>): ReactNode {
  const strokeWidth = useCappedStroke("hairline");
  return (
    <SteadyRect
      data-result-box={result}
      {...{ x, strokeWidth }}
      y={top}
      width={right - x}
      height={bottom - top}
      fill="none"
      stroke={color}
    />
  );
}
