import { isDefined } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { SettingsColumns } from "@/components/SettingsColumns/SettingsColumns";
import type { SettingsColumnGroup } from "@/components/SettingsColumns/SettingsColumns";
import type { ReactNode } from "react";

type Props = {
  hasQueryColumns: boolean;
  overwriteAlert: ReactNode;
  sourceFields: ReactNode;
  aggregationFields: ReactNode;
  filterFields: ReactNode;
  sortFields: ReactNode;
  limitFields: ReactNode;
};

/** Multi-column layout for the manual query form inside wide surfaces. */
export function ManualQueryFormColumnsLayout({
  hasQueryColumns,
  overwriteAlert,
  sourceFields,
  aggregationFields,
  filterFields,
  sortFields,
  limitFields,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const groups: SettingsColumnGroup[] = [
    { id: "source", title: t`Source`, content: sourceFields },
    hasQueryColumns
      ? {
          id: "aggregations",
          title: t`Aggregations`,
          content: aggregationFields,
        }
      : undefined,
    {
      id: "filters",
      title: t`Filters (Where)`,
      content: filterFields,
      span: 2,
    },
    {
      id: "sort-limit",
      title: t`Sort & limit`,
      content: (
        <>
          {sortFields}
          {limitFields}
        </>
      ),
    },
  ].filter(isDefined);

  return (
    <Stack gap={0}>
      {overwriteAlert}
      <SettingsColumns groups={groups} layout="columns" />
    </Stack>
  );
}
