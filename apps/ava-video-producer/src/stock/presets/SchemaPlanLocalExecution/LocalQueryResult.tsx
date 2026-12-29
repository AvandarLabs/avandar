import { propEq } from "@avandar/utils";
import { LocalQuerySum } from "./LocalQuerySum";
import { LocalResultCategory } from "./LocalResultCategory";
import { LocalResultLabel } from "./LocalResultLabel";
import type { Input } from "./SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "boundaryLabels" | "request" | "rows">;

/** The sum over the rows whose category is exactly the one asked for. */
export function LocalQueryResult({
  boundaryLabels: { result },
  request: { selectedCategory },
  rows,
}: Readonly<Props>): ReactNode {
  const sum = rows
    .filter(propEq("category", selectedCategory))
    .reduce((total, { value }) => {
      return total + value;
    }, 0);
  return (
    <g>
      <LocalResultLabel text={result} />
      <LocalQuerySum sum={sum} />
      <LocalResultCategory category={selectedCategory} />
    </g>
  );
}
