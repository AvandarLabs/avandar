import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { TEST_ROWS } from "../detailPlaces.constants";
import { VertexMark } from "../VertexMark";
import { VertexRing } from "../VertexRing";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { VertexState } from "../getDetailStateFromInput";
import type { TestRowRooms } from "./useTestRowRooms";
import type { ReactNode } from "react";

type Props = Pick<TestRowRooms, "number" | "type"> & {
  state: VertexState;
  accent: string;
  fit: TextFitHint;
};

/** The point farthest from the chord, as it looks on the plot. */
export function TestRowPoint({
  number,
  type,
  state,
  accent,
  fit,
}: Readonly<Props>): ReactNode {
  const mark = { x: TEST_ROWS.markX, y: number.y - 5 };
  return (
    <g>
      {state === "open" ? <VertexRing {...mark} /> : undefined}
      <VertexMark {...{ ...mark, state, accent }} />
      <RoomyLabel {...{ ...number, type, fit }} x={TEST_ROWS.numberX} />
    </g>
  );
}
