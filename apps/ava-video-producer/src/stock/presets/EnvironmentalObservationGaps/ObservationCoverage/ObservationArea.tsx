import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { OBSERVATION_CUES } from "../observationCues.constants";
import { useQuietInk } from "../useQuietInk";
import { ObservationKey } from "./ObservationKey";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { LabelStackRoom } from "../useLabelStacks/getLabelStackRooms";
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

/** Where the parts stand, seen from the sample in front of them. */
const OFFSET = { name: 22, amountEnd: 342, unit: 348 };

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
          {...{ ...rooms.name, color, text: copy[role], x: x + OFFSET.name }}
          fit={{ slotId: `copy.${role}`, fieldPath: ["copy", role] }}
        />
      </CueFadeIn>
      {amount !== undefined && frame >= areas ? (
        <>
          <LabelInRoom
            {...{ ...rooms.amount, color, text: amount }}
            x={x + OFFSET.amountEnd}
            anchor="end"
            fit={{ slotId, fieldPath: ["metric", "cellAreaHa"] }}
          />
          <LabelInRoom
            {...{ ...rooms.unit, color, text: copy.areaUnit }}
            x={x + OFFSET.unit}
            fit={{ slotId: `${slotId}Unit`, fieldPath: ["copy", "areaUnit"] }}
          />
        </>
      ) : undefined}
    </>
  );
}
