import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./VoluntaryFamilyReunion.schema";
import type { ReactNode } from "react";

/** What kind of example this is, under everything else. */
export function ReunionScenarioCaption({
  input,
}: Readonly<{ input: Input }>): ReactNode {
  const room = {
    text: input.scenarioCaption,
    width: 860,
    maxLines: 2,
    y: 572,
    bottom: 596,
  };
  return (
    <RoomyLabel
      {...room}
      x={50}
      type={useRoomyType({ step: "3xs", rooms: [room] })}
      fit={{ slotId: "scenarioCaption", fieldPath: ["scenarioCaption"] }}
    />
  );
}
