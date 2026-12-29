import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./AquiferAllocationBalance.schema";
import type { ReactNode } from "react";

/** One line of small print, with its field in the input. */
type Line = {
  path: [keyof Input, string];
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
  bottom: number;
};

function _getLines({ boundary, copy }: Readonly<Input>): Line[] {
  return [
    {
      path: ["boundary", "label"],
      text: boundary.label,
      ...{ x: 32, y: 28, width: 420, maxLines: 3, bottom: 64 },
    },
    {
      path: ["boundary", "periodLabel"],
      text: boundary.periodLabel,
      ...{ x: 500, y: 28, width: 428, maxLines: 3, bottom: 64 },
    },
    {
      path: ["boundary", "scopeLabel"],
      text: boundary.scopeLabel,
      ...{ x: 32, y: 84, width: 896, maxLines: 1, bottom: 92 },
    },
    {
      path: ["copy", "disclaimer"],
      text: copy.disclaimer,
      ...{ x: 32, y: 588, width: 896, maxLines: 1, bottom: 596 },
    },
  ];
}

/** What is counted, where and for how long, and what it does not claim. */
export function AquiferHeader({
  input,
}: Readonly<{ input: Input }>): ReactNode {
  const lines = _getLines(input);
  const type = useRoomyType({ step: "3xs", rooms: lines });
  return lines.map(({ path, ...room }) => {
    const fit = { slotId: path.join("."), fieldPath: path };
    return <RoomyLabel key={fit.slotId} {...room} {...{ type, fit }} />;
  });
}
