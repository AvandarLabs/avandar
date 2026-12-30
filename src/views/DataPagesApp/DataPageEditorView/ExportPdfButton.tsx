import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconFileExport } from "@tabler/icons-react";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { notifyError } from "@/utils/notifications/notify";
import { DATA_PAGE_TOOLBAR_BUTTON_SIZE } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView.constants";
import { DataPagePdfAnalyticsPayloads } from "@/views/DataPagesApp/DataPageEditorView/DataPagePdfAnalyticsPayloads/DataPagePdfAnalyticsPayloads";
import { ExportPdfModal } from "@/views/DataPagesApp/DataPageEditorView/ExportPdfModal/ExportPdfModal";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

const HIDE_EXPORT_AS_PDF = true;

type Props = {
  dataPage: DataPage.T | undefined;
  hasUnsavedChanges: boolean;
};

function useOnExportPdfClick({
  dataPage,
  hasUnsavedChanges,
}: Props): (event: React.MouseEvent<HTMLButtonElement>) => void {
  const { t } = useLingui();
  return (event) => {
    if (!dataPage) {
      event.preventDefault();
      notifyError({ message: t`Dashboard is not loaded yet.` });
      return;
    }
    if (hasUnsavedChanges) {
      event.preventDefault();
      return;
    }
    void AnalyticsClient.logEvent({
      event: "data_page.pdf_export_opened",
      workspaceId: dataPage.workspaceId,
      app: "data_pages",
      payload: DataPagePdfAnalyticsPayloads.fromExportOpened(dataPage),
    });
    const modalId = modals.open({
      title: t`Export PDF`,
      size: "xl",
      children: (
        <ExportPdfModal
          dataPage={dataPage}
          onClose={() => {
            modals.close(modalId);
          }}
        />
      ),
    });
  };
}

/**
 * Opens the Export-PDF modal where the user can either download a PDF
 * directly or annotate the rendered data page (text, arrows, freehand with
 * adjustable roughness via RoughJS) before exporting.
 *
 * Disabled while the data page isn't loaded or has unsaved edits: the
 * snapshot reads from the persisted data page config so unsaved tweaks
 * won't show up. The tooltip explains both states.
 */
export function ExportPdfButton({
  dataPage,
  hasUnsavedChanges,
}: Props): ReactNode {
  const { t } = useLingui();
  const onClick = useOnExportPdfClick({ dataPage, hasUnsavedChanges });
  if (HIDE_EXPORT_AS_PDF) {
    return null;
  }
  const isDisabled = !dataPage || hasUnsavedChanges;

  return (
    <Tooltip
      label={t`Save your changes first: the PDF reflects the saved dashboard.`}
      disabled={!hasUnsavedChanges}
    >
      <Button
        size={DATA_PAGE_TOOLBAR_BUTTON_SIZE}
        variant="default"
        leftSection={<IconFileExport size={16} />}
        data-disabled={isDisabled || undefined}
        aria-disabled={isDisabled || undefined}
        onClick={onClick}
      >
        <Trans>Export PDF</Trans>
      </Button>
    </Tooltip>
  );
}
