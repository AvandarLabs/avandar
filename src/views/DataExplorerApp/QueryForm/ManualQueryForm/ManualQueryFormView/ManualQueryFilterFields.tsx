import { Stack } from "@mantine/core";
import { AppliedFilterSummary } from "@/views/DataExplorerApp/AppliedFilterSummary/AppliedFilterSummary";
import { QueryFiltersField } from "../../QueryFiltersField/QueryFiltersField";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { ReactNode } from "react";

type Props = {
  columns: readonly QueryColumn.T[];
  filters: StructuredQuery.FilterGroup;
  onChange: (nextFilters: StructuredQuery.FilterGroup) => void;
};

/** Filter summary plus recursive filter builder for the manual query form. */
export function ManualQueryFilterFields({
  columns,
  filters,
  onChange,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap="xs">
      <AppliedFilterSummary filters={filters} />
      <QueryFiltersField
        columns={columns}
        value={filters}
        onChange={onChange}
      />
    </Stack>
  );
}
