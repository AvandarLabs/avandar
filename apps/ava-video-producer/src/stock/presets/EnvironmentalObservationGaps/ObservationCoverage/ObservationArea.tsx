import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useQuietInk } from "../../../primitives/useQuietInk";
import { OBSERVATION_CUES } from "../observationCues.constants";
import { ObservationKey } from "./ObservationKey";
import { useAreaPlaces } from "./useAreaPlaces";
import type { LabelStackRoom } from "../../../primitives/useLabelStacks/getLabelStackRooms/getLabelStackRooms";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

type Props = {
  role: "observed" | "missing";
  copy: Input["copy"];
  /** How much area there is of it, or undefined to name no amount. */
  amount?: string;
  rooms: Record<"name" | "amount" | "unit", LabelStackRoom>;
  x: number;
  frame: number;
  accent: string;
  patternId: string;
};

/** What a tint or a hatch means, and how much area it covers. */
export function ObservationArea({
  role,
  copy,
  amount,
  rooms,
  x,
  frame,
  accent,
  patternId,
}: Readonly<Props>): ReactNode {
  const color = useQuietInk();
  const { nameX, amountX, unitX } = useAreaPlaces({
    ...{ x, rooms, name: copy[role], amount: amount ?? "" },
  });
  const slotId = `coverage.${role}`;
  const { lift: cue, lifted: last, areas } = OBSERVATION_CUES;
  return (
    <>
      <CueFadeIn {...{ frame, cue, last }} step="reveal">
        <ObservationKey
          {...{ x, accent }}
          baseline={rooms.name.y}
          patternId={role === "missing" ? patternId : undefined}
        />
        <LabelInRoom
          {...{ ...rooms.name, color, text: copy[role], x: nameX }}
          fit={{ slotId: `copy.${role}`, fieldPath: ["copy", role] }}
        />
      </CueFadeIn>
      {amount !== undefined && frame >= areas ? (
        <>
          <LabelInRoom
            {...{ ...rooms.amount, color, text: amount, x: amountX }}
            fit={{ slotId, fieldPath: ["metric", "cellAreaHa"] }}
          />
          <LabelInRoom
            {...{ ...rooms.unit, color, text: copy.areaUnit, x: unitX }}
            fit={{ slotId: `${slotId}Unit`, fieldPath: ["copy", "areaUnit"] }}
          />
        </>
      ) : undefined}
    </>
  );
}
