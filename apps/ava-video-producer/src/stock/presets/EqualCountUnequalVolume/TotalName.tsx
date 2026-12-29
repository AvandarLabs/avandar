import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { BARS, WORDS } from "./volumePlaceHelpers";
import type { ReactNode } from "react";

type Props = {
  name: string;
  /** The top of the bar it stands beside. */
  y: number;
};

/** What the bar under the items is, on one or two lines beside it. */
export function TotalName({ name, y }: Readonly<Props>): ReactNode {
  const room = {
    text: name,
    width: WORDS.width,
    maxLines: 2,
    y: y - 2,
    bottom: y + BARS.height + 13,
  };
  const type = useFittingType({ step: "xs", rooms: [room] });
  return (
    <PlacedLabel
      {...{ ...room, x: WORDS.x, type }}
      middle={y + BARS.height / 2}
      fit={{ slotId: "copy.total", fieldPath: ["copy", "total"] }}
    />
  );
}
