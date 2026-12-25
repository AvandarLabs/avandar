import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { HABITAT_CUES } from "./habitatCues.constants";
import type { Input } from "./HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };

const MAP = { x: 32, y: 30, width: 560, maxLines: 3, bottom: 68 };
const STAGE = { x: 640, y: 34, width: 288, maxLines: 3, bottom: 78 };
const DISCLAIMER = { x: 32, y: 588, width: 896, maxLines: 1, bottom: 596 };

/** What the plan is, how far it is, and what it does not claim. */
export function HabitatHeader({
  frame,
  input: { copy, decision },
}: Readonly<Props>): ReactNode {
  const quiet = [
    { field: "map" as const, room: MAP },
    { field: "disclaimer" as const, room: DISCLAIMER },
  ].map(({ field, room }) => {
    return { ...room, field, text: copy[field] };
  });
  const type = useRoomyType({ step: "3xs", rooms: quiet });
  const stage = { ...STAGE, text: copy[decision.stage] };
  const stageType = useRoomyType({ step: "md", rooms: [stage] });
  const { decided, laid } = HABITAT_CUES;
  return (
    <>
      {quiet.map(({ field, ...room }) => {
        return (
          <RoomyLabel
            key={field}
            {...{ ...room, type }}
            fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
          />
        );
      })}
      <CueFadeIn {...{ frame }} cue={decided} last={laid} step="reveal">
        <RoomyLabel
          {...stage}
          type={stageType}
          fit={{ slotId: "copy.stage", fieldPath: ["copy", decision.stage] }}
        />
      </CueFadeIn>
    </>
  );
}
