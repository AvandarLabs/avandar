import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { downloadRowsAsCsv } from "@/views/DataExplorerApp/downloadRowsAsCsv";
import type { UnknownDataFrame } from "@avandar/utils";
import type { ReactNode } from "react";

type Props = {
  data: UnknownDataFrame;
  isLoading: boolean;
};

/** CSV export button for the Data Explorer toolbar. */
export function DataExplorerExportButton({
  data,
  isLoading,
}: Props): ReactNode {
  return (
    <Button
      variant="outline"
      color="neutral"
      leftSection={<IconDownload size={16} />}
      size="compact-sm"
      disabled={isLoading || data.length === 0}
      onClick={() => {
        downloadRowsAsCsv(data);
      }}
    >
      <Trans>Export</Trans>
    </Button>
  );
}
