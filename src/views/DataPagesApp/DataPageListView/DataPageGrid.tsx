import { SimpleGrid, Stack } from "@mantine/core";
import { DataPageCard } from "@/views/DataPagesApp/DataPageListView/DataPageCard/DataPageCard";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { UserId } from "$/models/User/User.types";
import type { DataPageOfflineStatus } from "@/views/DataPagesApp/DataPageListView/DataPageCard/DataPageCard";
import type { ReactNode } from "react";

type Props = {
  dataPages: readonly DataPage.T[];
  currentUserId: UserId | undefined;
  getOfflineStatus: (dataPage: DataPage.T) => DataPageOfflineStatus;
  onOpenDataPage: (dataPageId: string) => void;
};

/** The data page list's card grid. */
export function DataPageGrid({
  dataPages,
  currentUserId,
  getOfflineStatus,
  onOpenDataPage,
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap="lg">
      <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="lg">
        {dataPages.map((dataPage) => {
          return (
            <DataPageCard
              key={dataPage.id}
              dataPage={dataPage}
              // Until the profile lands there is no owner to compare
              // against, and the ambiguous answer has to be the quiet
              // one: `false` would badge every card on the grid,
              // including your own, and then un-badge them a tick later.
              isOwnedByCurrentUser={
                currentUserId ? dataPage.ownerId === currentUserId : true
              }
              offlineStatus={getOfflineStatus(dataPage)}
              onClick={() => {
                onOpenDataPage(dataPage.id);
              }}
            />
          );
        })}
      </SimpleGrid>
    </Stack>
  );
}
