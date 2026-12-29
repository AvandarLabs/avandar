import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { ContextHeading } from "./ContextHeading";
import { LABEL_ROOMS } from "./labelRooms.constants";
import type { Input } from "./CoordinateFrameRegistration.schema";
import type { RegistrationType } from "./useRegistrationType";
import type { ReactNode } from "react";

type Props = { copy: Input["copy"]; types: RegistrationType };

/** Left edges of the headings over the first and the second grid. */
const LEFT = { before: 40, after: 520 } as const;

/** What the whole picture is about, and what either grid shows. */
export function StageHeadings({ copy, types }: Readonly<Props>): ReactNode {
  return (
    <>
      <ContextHeading
        x={LEFT.before}
        text={copy.context}
        type={types.context}
      />
      {(["before", "after"] as const).map((side) => {
        return (
          <RoomyLabel
            key={side}
            {...LABEL_ROOMS[side]}
            x={LEFT[side]}
            text={copy[side]}
            type={types.heads}
            fit={{ slotId: `copy.${side}`, fieldPath: ["copy", side] }}
          />
        );
      })}
    </>
  );
}
