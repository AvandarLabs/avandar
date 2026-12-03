import { clsx } from "clsx";
import { buildSqlDisplaySegments } from "@/components/sql/sql-helpers/buildSqlDisplaySegments/buildSqlDisplaySegments";
import css from "./AvaSqlBlock.module.css";
import { AvaSqlBlockEditable } from "./AvaSqlBlockEditable";
import { AvaSqlBlockSegment } from "./AvaSqlBlockSegment";
import type { AvaSqlBlockProps } from "./AvaSqlBlock";
import type { SqlDisplayCatalog } from "@/components/sql/sql-helpers/sqlDisplay.types";
import type { ReactNode } from "react";

type Props = AvaSqlBlockProps & { catalog: SqlDisplayCatalog };

/** Inner SQL block renderer once the workspace display catalog is resolved. */
export function AvaSqlBlockInner(props: Props): ReactNode {
  const { value, catalog, readOnly, onChange, className } = props;
  const dataTestId = props["data-testid"];

  if (readOnly !== true && onChange !== undefined) {
    return (
      <AvaSqlBlockEditable
        value={value}
        catalog={catalog}
        onChange={onChange}
        minRows={props.minRows ?? 4}
        className={className}
        dataTestId={dataTestId}
      />
    );
  }

  const segments = buildSqlDisplaySegments({ sql: value, catalog });
  const outOfScopeSet = new Set(props.outOfScopeColumns ?? []);

  return (
    <pre className={clsx(css.root, className)} data-testid={dataTestId}>
      <code className={css.code}>
        {segments.map((segment, idx) => {
          return (
            <AvaSqlBlockSegment
              key={`${segment.kind}-${idx}`}
              segment={segment}
              outOfScopeSet={outOfScopeSet}
            />
          );
        })}
      </code>
      {outOfScopeSet.size > 0 ? (
        <div className={css.errorNotice} data-testid="ava-sql-out-of-scope">
          {outOfScopeSet.size === 1
            ? `1 column is not in the current dataset scope.`
            : `${outOfScopeSet.size} columns are not in the current dataset scope.`}
        </div>
      ) : null}
    </pre>
  );
}
