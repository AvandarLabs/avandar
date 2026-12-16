import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import {
  IconDatabaseSearch,
  IconFileImport,
  IconPlus,
} from "@tabler/icons-react";
import { AppSlateEmptyState } from "@/components/AppSlateEmptyState/AppSlateEmptyState";
import type { ReactNode } from "react";

type Props = {
  hasDatasets: boolean;
  onImportClick: () => void;
};

/**
 * Empty detail state for the Data Sources index route, switching between the
 * selection prompt and the first-dataset activation prompt.
 */
export function DataManagerEmptyState({
  hasDatasets,
  onImportClick,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const Icon = hasDatasets ? IconDatabaseSearch : IconFileImport;
  const title = hasDatasets
    ? t`Select a dataset`
    : t`Bring in your first dataset`;
  const message = hasDatasets ? (
    <Trans>
      Pick one from the list to review its columns, preview its rows, and read a
      summary of what is in it.
    </Trans>
  ) : (
    <Trans>
      Upload a CSV, Excel, or PDF file, connect a Google Sheet, or browse the
      open data catalog. Everything else in Avandar builds on what you import
      here.
    </Trans>
  );

  return (
    <AppSlateEmptyState
      icon={<Icon size={32} stroke={1.5} aria-hidden />}
      title={title}
      message={message}
      action={
        <Button
          variant={hasDatasets ? "default" : undefined}
          leftSection={<IconPlus size={16} />}
          onClick={onImportClick}
        >
          {hasDatasets ? (
            <Trans>Add new dataset</Trans>
          ) : (
            <Trans>Import data</Trans>
          )}
        </Button>
      }
    />
  );
}
