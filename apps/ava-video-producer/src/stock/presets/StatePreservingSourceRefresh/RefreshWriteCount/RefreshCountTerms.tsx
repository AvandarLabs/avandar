import { propEq } from "@avandar/utils";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { RefreshStep } from "../getRefreshPlanFromInput";
import type { Input } from "../StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  plan: readonly RefreshStep[];
};

/** The two kinds of writes, by the input's own words for them. */
const TERMS = [
  { kind: "changed", label: "derived" },
  { kind: "missing", label: "missing" },
] as const;
const FIRST_X = 254;
const PITCH = 232;
const ROOM = { y: 543.5, bottom: 578, width: 220, maxLines: 3 };

/** Names what a count is made of: new names and cases without a source. */
export function RefreshCountTerms({ input, plan }: Readonly<Props>): ReactNode {
  const terms = TERMS.flatMap(({ kind, label }) => {
    const numSteps = plan.filter(propEq("kind", kind)).length;
    const text = `${numSteps} ${input.labels[label]}`;
    return numSteps > 0 ? [{ label, room: { ...ROOM, text } }] : [];
  });
  const type = useRoomyType({
    step: "3xs",
    rooms: terms.map(({ room }) => {
      return room;
    }),
  });
  return terms.map(({ label, room }, index) => {
    const fieldPath = ["labels", label];
    return (
      <RoomyLabel
        key={label}
        {...room}
        x={FIRST_X + index * PITCH}
        type={type}
        fit={{ slotId: `write-count.${label}`, fieldPath }}
      />
    );
  });
}
