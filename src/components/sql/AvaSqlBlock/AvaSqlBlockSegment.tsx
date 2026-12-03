import { clsx } from "clsx";
import type { SqlDisplaySegment } from "@/components/sql/sql-helpers/sqlDisplay.types";
import type { ReactNode } from "react";

type Props = {
  segment: SqlDisplaySegment;
  outOfScopeSet: ReadonlySet<string>;
};

/** Renders a read-only SQL text, dataset pill, or column pill segment. */
export function AvaSqlBlockSegment(props: Readonly<Props>): ReactNode {
  const { segment, outOfScopeSet } = props;
  if (segment.kind === "text") {
    return <span>{segment.value}</span>;
  }
  if (segment.kind === "dataset") {
    return (
      <span className="sqlPill sqlPill--dataset" data-sql-pill="dataset">
        {segment.label}
      </span>
    );
  }
  const isError = outOfScopeSet.has(segment.name);
  return (
    <span
      className={clsx(
        "sqlPill",
        "sqlPill--column",
        isError && "sqlPill--error",
      )}
      data-sql-pill={isError ? "column-error" : "column"}
    >
      {segment.label}
    </span>
  );
}
