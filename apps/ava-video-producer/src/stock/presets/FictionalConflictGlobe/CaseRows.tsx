import { CASE_ROOMS, OFF_VIEW } from "./caseRooms.constants";
import { CaseRow } from "./CaseRow";
import { useThemedType } from "./useThemedType";
import type { GlobeCase } from "./useGlobeCases";
import type { ReactNode } from "react";

type Props = { cases: readonly GlobeCase[]; color: string };

/** A name grows only as far as it leaves the sign under it its room. */
const LABEL_ROOM = { ...CASE_ROOMS.name, bottom: 50 };

/** The list of all cases, in one size of type for all of their names. */
export function CaseRows({ cases, color }: Readonly<Props>): ReactNode {
  const labelType = useThemedType({
    step: "xs",
    rooms: cases.map(({ incident }) => {
      return { ...LABEL_ROOM, text: incident.label };
    }),
  });
  const signType = useThemedType({
    step: "3xs",
    rooms: [{ ...CASE_ROOMS.sign, text: OFF_VIEW }],
  });
  return (
    <>
      {cases.map(({ incident, index, place, accent }) => {
        return (
          <CaseRow
            key={incident.id}
            {...{ incident, index, accent, color, labelType, signType }}
            isFront={place.isFront}
          />
        );
      })}
    </>
  );
}
