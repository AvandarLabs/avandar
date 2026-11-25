import { propEq } from "@avandar/utils";
import { MissingCacheColumnCard } from "./MissingCacheColumnCard";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  missingIds: string[];
};
/**
 * Missing column labels remain explicit independently of set-notation display.
 */
export function MissingCacheColumns({
  input,
  missingIds,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {missingIds.map((id, index) => {
        const column = input.columns.find(propEq("id", id));
        if (!column) {
          return undefined;
        }
        return (
          <MissingCacheColumnCard
            key={id}
            id={id}
            label={column.label}
            index={index}
          />
        );
      })}
    </g>
  );
}
