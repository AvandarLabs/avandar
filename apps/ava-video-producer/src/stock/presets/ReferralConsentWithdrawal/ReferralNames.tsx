import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** The heading and the two names, each over its own column. */
const HEADING = { x: 48, y: 38, width: 864, maxLines: 1, bottom: 62 };
const NAMES = { y: 80, maxLines: 3, bottom: 122 };
const PARTICIPANT = { ...NAMES, x: 48, width: 396 };
const WORKER = { ...NAMES, x: 484, width: 428 };

/** What the desk is about, with whose slips and whose contacts are on it. */
export function ReferralNames({ input }: Readonly<Props>): ReactNode {
  const { people, labels } = input;
  const heading = { ...HEADING, text: labels.example };
  const names = [
    { ...PARTICIPANT, text: people.participant, field: "participant" },
    { ...WORKER, text: people.worker, field: "worker" },
  ];
  const headingType = useRoomyType({ step: "xl", rooms: [heading] });
  const nameType = useRoomyType({ step: "xs", rooms: names });
  return (
    <g>
      <RoomyLabel
        {...heading}
        type={headingType}
        fit={{ slotId: "labels.example", fieldPath: ["labels", "example"] }}
      />
      {names.map(({ field, ...name }) => {
        return (
          <RoomyLabel
            key={field}
            {...name}
            type={nameType}
            fit={{ slotId: `people.${field}`, fieldPath: ["people", field] }}
          />
        );
      })}
    </g>
  );
}
