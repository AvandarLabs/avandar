import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { usePaintedWidth } from "../../primitives/RoomyLabel/usePaintedWidth";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  /** Its middle. */
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
  fit: TextFitHint;
};

/** One short word or figure with its middle on a place. */
export function CenteredLabel({
  text,
  x,
  y,
  halfWidth,
  halfHeight,
  fit,
}: Readonly<Props>): ReactNode {
  const room = {
    text,
    width: 2 * halfWidth,
    maxLines: 1,
    y: y + 4,
    bottom: y + halfHeight - 2,
  };
  const type = useRoomyType({ step: "3xs", rooms: [room] });
  const width = usePaintedWidth({ rooms: [room], type });
  return <RoomyLabel {...{ ...room, type, fit }} x={x - width / 2} />;
}
