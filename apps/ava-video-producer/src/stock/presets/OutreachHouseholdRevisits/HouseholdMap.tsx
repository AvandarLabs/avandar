import { HouseholdMapItem } from "./HouseholdMapItem";
import type { Input } from "./OutreachHouseholdRevisits.schema";
import type { ReactNode } from "react";

type Props = { input: Input; completed: Input["visits"]; accent: string };

/**
 * Supplied map centers stay fixed; indexed label rows reserve complete copy.
 */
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
            input={input}
            household={household}
            index={index}
            completed={completed}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
