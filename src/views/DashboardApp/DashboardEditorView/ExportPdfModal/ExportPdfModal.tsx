import { useLingui } from "@lingui/react/macro";
import { useCallback, useMemo, useRef, useState } from "react";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { getVersionFromAvaPageData } from "@/views/DashboardApp/AvaPage/migrations/getVersionFromAvaPageData";
import { getAvaPageMetadataFromDashboard } from "@/views/DashboardApp/AvaPage/utils/getAvaPageMetadataFromDashboard/getAvaPageMetadataFromDashboard";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { DashboardPdfAnalyticsPayloads } from "@/views/DashboardApp/DashboardEditorView/DashboardPdfAnalyticsPayloads/DashboardPdfAnalyticsPayloads";
import { HiddenDashboardRender } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/HiddenDashboardRender/HiddenDashboardRender";
import { PdfAnnotationStep } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/PdfAnnotationStep";
import { PdfExport } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/PdfExport";
import { PdfExportChoice } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/PdfExportChoice";
import { runTimedExport } from "@/views/DashboardApp/DashboardEditorView/ExportPdfModal/runTimedExport/runTimedExport";
import { useDashboardPuckConfig } from "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig";
import type { AnalyticsEventPayloads } from "$/analytics/AnalyticsEvents/AnalyticsEvents.types";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageGenericData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";

type Props = {
  dashboard: Dashboard.T;
  onClose: () => void;
};

type Step = "choose" | "snapshot" | "annotate";

type PdfDashboardRender = {
  avaPageMetadata: ReturnType<typeof getAvaPageMetadataFromDashboard>;
  filename: string;
  puckConfig: ReturnType<typeof useDashboardPuckConfig>;
  puckData: ReturnType<typeof upgradeAvaPageData>;
};

type DirectPdfExportOptions = {
  dashboard: Dashboard.T;
  onExported: (durationMs: number) => void;
  filename: string;
  onClose: () => void;
  renderContainerRef: RefObject<HTMLDivElement | null>;
  setIsExporting: Dispatch<SetStateAction<boolean>>;
};

/**
 * Builds the one callback both export paths report through, so the payload is
 * assembled in a single place and the two paths can only differ by `mode`.
 */
function usePdfExportedLogger(dashboard: Dashboard.T): (
  options: Readonly<{
    durationMs: number;
    mode: AnalyticsEventPayloads["dashboard.pdf_exported"]["mode"];
  }>,
) => void {
  return useCallback(
    (options): void => {
      void AnalyticsClient.logEvent({
        event: "dashboard.pdf_exported",
        workspaceId: dashboard.workspaceId,
        app: "dashboards",
        payload: DashboardPdfAnalyticsPayloads.fromExported({
          dashboard,
          durationMs: options.durationMs,
          mode: options.mode,
        }),
      });
    },
    [dashboard],
  );
}

function buildPdfFilenameFromDashboardName(dashboardName: string): string {
  const filenameBase = (dashboardName || "dashboard")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/gu, "-")
    .replace(/^-+|-+$/gu, "");
  return `${filenameBase || "dashboard"}.pdf`;
}

function usePdfDashboardRender(
  dashboard: Readonly<Dashboard.T>,
): PdfDashboardRender {
  const { t, i18n } = useLingui();
  const puckConfig = useDashboardPuckConfig({
    dashboardTitle: dashboard.name,
    workspaceId: dashboard.workspaceId,
    dashboardId: dashboard.id,
    i18n,
  });
  const puckData = useMemo(() => {
    const config = dashboard.config as AvaPageGenericData;
    return upgradeAvaPageData({
      ...config,
      root: {
        ...config.root,
        props: {
          ...config.root.props,
          title: dashboard.name || t`Untitled dashboard`,
          schemaVersion: getVersionFromAvaPageData(config),
        },
      },
    });
  }, [dashboard, t]);
  const avaPageMetadata = useMemo(() => {
    return getAvaPageMetadataFromDashboard({ dashboard, surface: "editor" });
  }, [dashboard]);
  return {
    avaPageMetadata,
    filename: buildPdfFilenameFromDashboardName(dashboard.name),
    puckConfig,
    puckData,
  };
}

type ExecuteDirectPdfExportOptions = {
  element: HTMLDivElement;
  filename: string;
  title: string;
  onExported: (durationMs: number) => void;
  onClose: () => void;
  setIsExporting: Dispatch<SetStateAction<boolean>>;
  copy: {
    downloaded: string;
    errorTitle: string;
    errorMessage: string;
  };
};

async function _executeDirectPdfExport(
  options: ExecuteDirectPdfExportOptions,
): Promise<void> {
  options.setIsExporting(true);
  try {
    await runTimedExport({
      runExport: async () => {
        await PdfExport.captureAndDownloadPdf({
          element: options.element,
          filename: options.filename,
          title: options.title,
        });
      },
      onExported: options.onExported,
    });
    notifySuccess(options.copy.downloaded);
    options.onClose();
  } catch (error: unknown) {
    console.error(error);
    notifyError({
      title: options.copy.errorTitle,
      message: options.copy.errorMessage,
    });
  } finally {
    options.setIsExporting(false);
  }
}

function useDirectPdfExport(
  options: Readonly<DirectPdfExportOptions>,
): () => Promise<void> {
  const { t } = useLingui();
  const {
    dashboard,
    filename,
    onClose,
    onExported,
    renderContainerRef,
    setIsExporting,
  } = options;
  return useCallback(async (): Promise<void> => {
    const element = renderContainerRef.current;
    if (!element) {
      notifyError({ title: t`Dashboard not ready`, message: t`Try again.` });
      return;
    }
    await _executeDirectPdfExport({
      element,
      filename,
      title: dashboard.name || t`Untitled dashboard`,
      onExported,
      onClose,
      setIsExporting,
      copy: {
        downloaded: t`PDF downloaded.`,
        errorTitle: t`Couldn't export PDF`,
        errorMessage: t`Please try again. The PDF was not created.`,
      },
    });
  }, [
    dashboard.name,
    filename,
    onClose,
    onExported,
    renderContainerRef,
    setIsExporting,
    t,
  ]);
}

type ExportPdfModalCallbacks = {
  onDirectExported: (durationMs: number) => void;
  onAnnotatedExported: (durationMs: number) => void;
};

type ExportPdfModalState = {
  step: Step;
  setStep: Dispatch<SetStateAction<Step>>;
  renderContainerRef: RefObject<HTMLDivElement | null>;
  isExporting: boolean;
  render: PdfDashboardRender;
  onAnnotatedExported: (durationMs: number) => void;
  onDirectExport: () => Promise<void>;
};

function useExportPdfModalCallbacks(
  dashboard: Dashboard.T,
): ExportPdfModalCallbacks {
  const logPdfExported = usePdfExportedLogger(dashboard);
  // Each path reports its own mode, and both are memoized rather than inlined
  // so the callbacks stay stable across renders.
  const onDirectExported = useCallback(
    (durationMs: number): void => {
      logPdfExported({ durationMs, mode: "direct" });
    },
    [logPdfExported],
  );
  const onAnnotatedExported = useCallback(
    (durationMs: number): void => {
      logPdfExported({ durationMs, mode: "annotated" });
    },
    [logPdfExported],
  );
  return { onDirectExported, onAnnotatedExported };
}

function useExportPdfModalState(props: Readonly<Props>): ExportPdfModalState {
  const [step, setStep] = useState<Step>("choose");
  const renderContainerRef = useRef<HTMLDivElement | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const render = usePdfDashboardRender(props.dashboard);
  const { onDirectExported, onAnnotatedExported } = useExportPdfModalCallbacks(
    props.dashboard,
  );
  const onDirectExport = useDirectPdfExport({
    dashboard: props.dashboard,
    filename: render.filename,
    onClose: props.onClose,
    onExported: onDirectExported,
    renderContainerRef,
    setIsExporting,
  });
  return {
    step,
    setStep,
    renderContainerRef,
    isExporting,
    render,
    onAnnotatedExported,
    onDirectExport,
  };
}

/**
 * Two-step PDF export flow:
 *
 *   1. "choose": pick between immediate export or annotation-then-export.
 *   2a. "snapshot": capture the rendered dashboard once and let the user
 *       download it as a PDF directly.
 *   2b. "annotate": same snapshot but mounted into PdfAnnotator so the
 *       user can layer text, arrows, and freehand strokes (with adjustable
 *       roughness) before exporting.
 *
 * The capture itself renders the dashboard in an off-screen DOM container
 * using `<PuckPageRender>` directly (not the Puck editor frame), so the
 * editor chrome doesn't show up in the snapshot.
 */
export function ExportPdfModal(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const state = useExportPdfModalState(props);
  const hiddenRender = (
    <HiddenDashboardRender
      avaPageMetadata={state.render.avaPageMetadata}
      puckConfig={state.render.puckConfig}
      puckData={state.render.puckData}
      renderContainerRef={state.renderContainerRef}
    />
  );
  if (state.step === "choose") {
    return (
      <PdfExportChoice
        hiddenRender={hiddenRender}
        isExporting={state.isExporting}
        onAnnotate={() => {
          state.setStep("annotate");
        }}
        onClose={props.onClose}
        onDirectExport={state.onDirectExport}
      />
    );
  }
  return (
    <PdfAnnotationStep
      filename={state.render.filename}
      hiddenRender={hiddenRender}
      onBack={() => {
        state.setStep("choose");
      }}
      onClose={props.onClose}
      onExported={state.onAnnotatedExported}
      sourceElement={state.renderContainerRef.current ?? undefined}
      title={props.dashboard.name || t`Untitled dashboard`}
    />
  );
}
