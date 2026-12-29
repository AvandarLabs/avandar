import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconFileExport } from "@tabler/icons-react";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { notifyError } from "@/utils/notifications/notify";
import { DASHBOARD_TOOLBAR_BUTTON_SIZE } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorView.constants";
import { DashboardPdfAnalyticsPayloads } from "@/views/DashboardApp/DashboardEditorView/DashboardPdfAnalyticsPayloads/DashboardPdfAnalyticsPayloads";
import { ExportPdfModal } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/ExportPdfModal";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { ReactNode } from "react";

const HIDE_EXPORT_AS_PDF = true;

type Props = {
  dashboard: Dashboard.T | undefined;
  hasUnsavedChanges: boolean;
};

function useOnExportPdfClick({
  dashboard,
  hasUnsavedChanges,
}: Props): (event: React.MouseEvent<HTMLButtonElement>) => void {
  const { t } = useLingui();
  return (event) => {
    if (!dashboard) {
      event.preventDefault();
      notifyError({ message: t`Dashboard is not loaded yet.` });
      return;
    }
    if (hasUnsavedChanges) {
      event.preventDefault();
      return;
    }
    void AnalyticsClient.logEvent({
      event: "dashboard.pdf_export_opened",
      workspaceId: dashboard.workspaceId,
      app: "dashboards",
      payload: DashboardPdfAnalyticsPayloads.fromExportOpened(dashboard),
    });
    const modalId = modals.open({
      title: t`Export PDF`,
      size: "xl",
      children: (
        <ExportPdfModal
          dashboard={dashboard}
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
 * directly or annotate the rendered dashboard (text, arrows, freehand with
 * adjustable roughness via RoughJS) before exporting.
 *
 * Disabled while the dashboard isn't loaded or has unsaved edits: the
 * snapshot reads from the persisted dashboard config so unsaved tweaks
 * won't show up. The tooltip explains both states.
 */
export function ExportPdfButton({
  dashboard,
  hasUnsavedChanges,
}: Props): ReactNode {
  const { t } = useLingui();
  const onClick = useOnExportPdfClick({ dashboard, hasUnsavedChanges });
  if (HIDE_EXPORT_AS_PDF) {
    return null;
  }
  const isDisabled = !dashboard || hasUnsavedChanges;

  return (
    <Tooltip
      label={t`Save your changes first: the PDF reflects the saved dashboard.`}
      disabled={!hasUnsavedChanges}
    >
      <Button
        size={DASHBOARD_TOOLBAR_BUTTON_SIZE}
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
