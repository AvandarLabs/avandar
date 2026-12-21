import { HouseholdMapItem } from "./HouseholdMapItem";
import type { Input } from "./OutreachHouseholdRevisits.schema";
import type { ReactNode } from "react";

type Props = { input: Input; completed: Input["visits"]; accent: string };

/** Shows fixed household centers and the visit events observed so far. */
export function HouseholdMap({
  input,
  completed,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {input.households.map((household, index) => {
        return (
          <HouseholdMapItem
            key={household.id}
            {...{ household, index, completed, accent }}
            showVisitStamps={input.showVisitStamps}
          />
        );
      })}
    </g>
  );
}
