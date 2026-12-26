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
        const columnIndex = input.columns.findIndex(propEq("id", id));
        const column = input.columns[columnIndex];
        return (
          <MissingCacheColumnCard
            key={id}
            {...{ column, index, columnIndex }}
          />
        );
      })}
    </g>
  );
}
