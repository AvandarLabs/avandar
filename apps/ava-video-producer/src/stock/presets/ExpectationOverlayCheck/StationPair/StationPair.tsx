import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { ValueSlot } from "./ValueSlot";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["tests"][number];
  index: number;
  /** The first baseline of the case. */
  y: number;
  labels: Input["labels"];
  type: RoomyType;
  accent: string;
};

/** What was expected over what was observed, each in a place of its own. */
export function StationPair({ accent, ...pair }: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "ground" });
  return (
    <>
      <ValueSlot {...pair} field="expected" stroke={accent} />
      <ValueSlot {...pair} field="observed" stroke={quiet} />
    </>
  );
}
