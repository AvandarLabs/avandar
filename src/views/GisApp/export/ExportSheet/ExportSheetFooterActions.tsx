import { useLingui } from "@lingui/react/macro";
import { Button, Divider, Text } from "@mantine/core";
import { ExportSheetNotices } from "@/views/GisApp/export/ExportSheet/ExportSheetNotices";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { ExportDownloadStatus } from "@/views/GisApp/export/useExportPdfDownload/useExportPdfDownload";
import type { ReactNode } from "react";

type Props = {
  config: AvaMapConfig.T;
  status: ExportDownloadStatus;
  errorMessage: string | undefined;
  onDownload: () => Promise<void>;
  onAddToDashboard: () => void;
};

/** Notices, PDF download button, error status, and dashboard handoff action. */
export function ExportSheetFooterActions(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <>
      <Divider />
      <ExportSheetNotices config={props.config} />
      <Button
        loading={props.status === "pending"}
        onClick={() => {
          return void props.onDownload();
        }}
      >
        {t`Download PDF`}
      </Button>
      {props.status === "error" && props.errorMessage !== undefined ? (
        <Text size="sm" c="red">
          {props.errorMessage}
        </Text>
      ) : null}
      <Button variant="default" onClick={props.onAddToDashboard}>
        {t`Add to dashboard`}
      </Button>
    </>
  );
}
