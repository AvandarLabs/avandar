import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DataPageListEmptyState } from "./DataPageListEmptyState";
import { DataPageListLoading } from "./DataPageListLoading";
import { DataPageTable } from "./DataPageTable/DataPageTable";
import { useDataPageRows } from "./useDataPageRows/useDataPageRows";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageListSearch } from "./DataPageListSearch/DataPageListSearch";
import type { ReactNode } from "react";

/** Route inputs shared by the workspace list views. */
export type DataPageListProps = {
  dataPages: DataPage.T[];
  workspaceSlug: string;
  search?: DataPageListSearch;
  onSearch?: (change: Partial<DataPageListSearch>) => void;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
};

type CreatePageState = {
  isCreatePending: boolean;
  isCreateDisabled: boolean;
  onCreateDataPage: () => void;
};

/** Displays the workspace list and handles its loading and empty states. */
export function NewDataPageList({
  dataPages,
  workspaceSlug,
  search = {},
  onSearch = () => {},
  isLoading,
  error,
  onRetry,
  state,
}: Readonly<DataPageListProps & { state: CreatePageState }>): ReactNode {
  const { id: workspaceId } = useCurrentWorkspace();
  const { rows, getOfflineStatus } = useDataPageRows({
    dataPages,
    workspaceId,
  });
  if (isLoading) {
    return <DataPageListLoading />;
  }
  if (error && dataPages.length === 0) {
    return (
      <div>
        <p>
          <Trans>We couldn't load your pages.</Trans>
        </p>
        <Button onClick={onRetry}>
          <Trans>Try again</Trans>
        </Button>
      </div>
    );
  }
  if (dataPages.length === 0) {
    return <DataPageListEmptyState {...state} />;
  }
  return (
    <DataPageTable
      rows={rows}
      workspaceSlug={workspaceSlug}
      search={search}
      onSearch={onSearch}
      getOfflineStatus={getOfflineStatus}
    />
  );
}
