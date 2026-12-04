import { Trans } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { avaDataTypeLabel } from "$/copy/avaDataTypeLabel";
import { DuckDbDataTypeUtils } from "@/clients/DuckDbClient/DuckDbDataType";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { DataCatalogColumnTypeMeta } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingColumns/DataCatalogColumnTypeMeta";
import { DataCatalogColumnTypeNote } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingColumns/DataCatalogColumnTypeNote";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingColumns/DataCatalogListingColumns.module.css";
import type { DataCatalogRelationColumn } from "$/models/data-catalog-listings/DataCatalogRelationColumn/DataCatalogRelationColumn";
import type { ReactNode } from "react";

/**
 * Whether a listing's column types are known. `checking` while they are
 * unverified or stale and being, or about to be, read from the source;
 * `failed` when the last check on this page failed; `verified` otherwise.
 */
export type ColumnTypeState = "checking" | "failed" | "verified";

type Props = {
  columns: readonly DataCatalogRelationColumn.T[];
  columnTypeState: ColumnTypeState;
};

function _sortByDisplayOrder(
  columns: readonly DataCatalogRelationColumn.T[],
): DataCatalogRelationColumn.T[] {
  return [...columns].sort((columnA, columnB) => {
    return (
      (columnA.displayOrder ?? Number.MAX_SAFE_INTEGER) -
      (columnB.displayOrder ?? Number.MAX_SAFE_INTEGER)
    );
  });
}

/**
 * A catalog listing's columns and their types, and whether those are
 * confirmed yet. A pipeline often knows only a listing's column names, so
 * until a sample of the source is read every column shows as text, or the
 * list is empty: the note says so rather than presenting that as fact.
 */
export function DataCatalogListingColumns({
  columns,
  columnTypeState,
}: Props): ReactNode {
  return (
    <AppViewSection
      title={<Trans>Columns</Trans>}
      meta={
        <DataCatalogColumnTypeMeta
          columnTypeState={columnTypeState}
          columnCount={columns.length}
        />
      }
    >
      <Stack gap="xs">
        <DataCatalogColumnTypeNote
          columnTypeState={columnTypeState}
          columnCount={columns.length}
        />
        {columns.length > 0 ? (
          <dl className={css.dataCatalogListingColumns}>
            {_sortByDisplayOrder(columns).map((column) => {
              return (
                <div
                  key={column.id}
                  className={css.dataCatalogListingColumnsRow}
                >
                  <dt className={css.dataCatalogListingColumnsName}>
                    {column.columnName}
                  </dt>
                  <dd className={css.dataCatalogListingColumnsType}>
                    {avaDataTypeLabel(
                      DuckDbDataTypeUtils.toAvaDataType(column.castDataType),
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        ) : null}
      </Stack>
    </AppViewSection>
  );
}
