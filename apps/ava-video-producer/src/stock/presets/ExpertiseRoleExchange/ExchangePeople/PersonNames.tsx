import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { PersonName } from "./PersonName";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ReactNode } from "react";

const JOB = {
  y: 195,
  bottom: 219,
  width: 220,
  maxLines: 3,
  anchor: "middle",
} as const;

type Props = {
  input: Pick<Input, "people" | "showJobRoles">;
  index: number;
  /** The middle of the seat. */
  x: number;
};

/**
 * A person's name and job, centered over their head. The name keeps its place
 * when jobs are not shown.
 */
export function PersonNames({
  input: { people, showJobRoles },
  index,
  x,
}: Readonly<Props>): ReactNode {
  const type = useRoomyType({
    step: "xs",
    rooms: people.map(({ roleLabel }) => {
      return { ...JOB, text: roleLabel };
    }),
  });
  return (
    <>
      <PersonName {...{ people, index, x }} />
      {showJobRoles ? (
        <RoomyLabel
          {...JOB}
          text={people[index].roleLabel}
          x={x}
          type={type}
          fit={{
            slotId: `people.${index}.roleLabel`,
            fieldPath: ["people", index, "roleLabel"],
          }}
        />
      ) : undefined}
    </>
  );
}
