import { Skeleton, Stack } from "@mantine/core";
import { DatasetNavbarEmpty } from "@/views/DataManagerApp/DatasetNavbar/DatasetNavbarEmpty";
import { DatasetNavbarGroups } from "@/views/DataManagerApp/DatasetNavbar/DatasetNavbarGroups";
import type { DatasetNavbarData } from "@/views/DataManagerApp/DatasetNavbar/useDatasetNavbarData";
import type { ReactNode } from "react";

type Props = {
  isLoading: boolean;
  data: DatasetNavbarData;
};

/**
 * Renders loading skeletons, empty feedback, or grouped links for
 * `DatasetNavbar`.
 */
export function DatasetNavbarBody({
  isLoading,
  data,
}: Readonly<Props>): ReactNode {
  const {
    datasetGroups,
    dictionaryLinks,
    crosswalkLinks,
    totalCount,
    isGrouped,
  } = data;

  if (isLoading && totalCount === 0) {
    return (
      <Stack gap={6} pt="xxs">
        <Skeleton height={28} radius="sm" />
        <Skeleton height={28} radius="sm" width="80%" />
        <Skeleton height={28} radius="sm" width="65%" />
      </Stack>
    );
  }

  const isEmpty =
    datasetGroups.length === 0 &&
    dictionaryLinks.length === 0 &&
    crosswalkLinks.length === 0;

  if (isEmpty) {
    return <DatasetNavbarEmpty totalCount={totalCount} />;
  }

  return (
    <DatasetNavbarGroups
      datasetGroups={datasetGroups}
      dictionaryLinks={dictionaryLinks}
      crosswalkLinks={crosswalkLinks}
      isGrouped={isGrouped}
    />
  );
}
