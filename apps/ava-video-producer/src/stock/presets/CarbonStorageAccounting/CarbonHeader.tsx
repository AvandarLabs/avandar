import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

/** One line of small print, with its field in the input. */
type Line = {
  path: [keyof Input, string];
  text: string;
  y: number;
  width: number;
  bottom: number;
};

const MAX_LINES = 3;

/** Lines that share one size, however long each of them is. */
function _getLines({
  boundary,
  decision,
  copy,
}: Readonly<Input>): Record<"scope" | "small", Line[]> {
  const scope = (["label", "periodLabel", "includedActivities"] as const).map(
    (field, index): Line => {
      const y = 40 + index * 22;
      const path: Line["path"] = ["boundary", field];
      return { path, text: boundary[field], y, width: 860, bottom: y + 7 };
    },
  );
  const small = (["actorLabel", "actionLabel"] as const).map(
    (field, index): Line => {
      const y = 108 + index * 18;
      const path: Line["path"] = ["decision", field];
      return { path, text: decision[field], y, width: 450, bottom: y + 5 };
    },
  );
  const note: Line = {
    path: ["copy", "disclaimer"],
    text: copy.disclaimer,
    y: 585,
    width: 870,
    bottom: 597,
  };
  return { scope, small: [...small, note] };
}

/** What the example counts and for how long, and who decides what in it. */
export function CarbonHeader({ input }: Readonly<{ input: Input }>): ReactNode {
  const { scope, small } = _getLines(input);
  const toRoom = (line: Line) => {
    return { ...line, maxLines: MAX_LINES };
  };
  const scopeType = useRoomyType({ step: "xs", rooms: scope.map(toRoom) });
  const smallType = useRoomyType({ step: "3xs", rooms: small.map(toRoom) });
  const draw = (type: typeof scopeType) => {
    return ({ path, ...room }: Line): ReactNode => {
      const fit = { slotId: path.join("."), fieldPath: path };
      const label = { ...room, type, fit, maxLines: MAX_LINES };
      return <RoomyLabel key={fit.slotId} {...label} x={50} />;
    };
  };
  return (
    <>
      <g data-boundary>{scope.map(draw(scopeType))}</g>
      {small.map(draw(smallType))}
    </>
  );
}
