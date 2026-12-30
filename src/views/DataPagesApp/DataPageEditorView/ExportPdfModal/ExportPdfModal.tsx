import { useLingui } from "@lingui/react/macro";
import { useCallback, useMemo, useRef, useState } from "react";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { getVersionFromAvaPageData } from "@/views/DataPagesApp/AvaPage/migrations/getVersionFromAvaPageData";
import { getAvaPageMetadataFromDataPage } from "@/views/DataPagesApp/AvaPage/utils/getAvaPageMetadataFromDataPage/getAvaPageMetadataFromDataPage";
import { upgradeAvaPageData } from "@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData";
import { DataPagePdfAnalyticsPayloads } from "@/views/DataPagesApp/DataPageEditorView/DataPagePdfAnalyticsPayloads/DataPagePdfAnalyticsPayloads";
import { HiddenDataPageRender } from "@/views/DataPagesApp/DataPageEditorView/ExportPdfModal/HiddenDataPageRender";
import { PdfAnnotationStep } from "@/views/DataPagesApp/DataPageEditorView/ExportPdfModal/PdfAnnotationStep";
import { PdfExport } from "@/views/DataPagesApp/DataPageEditorView/ExportPdfModal/PdfExport";
import { PdfExportChoice } from "@/views/DataPagesApp/DataPageEditorView/ExportPdfModal/PdfExportChoice";
import { runTimedExport } from "@/views/DataPagesApp/DataPageEditorView/ExportPdfModal/runTimedExport/runTimedExport";
import { useDataPagePuckConfig } from "@/views/DataPagesApp/DataPageEditorView/useDataPagePuckConfig/useDataPagePuckConfig";
import type { AnalyticsEventPayloads } from "$/analytics/AnalyticsEvents/AnalyticsEvents.types";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaPageGenericData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";

type Props = {
  dataPage: DataPage.T;
  onClose: () => void;
};

type Step = "choose" | "snapshot" | "annotate";

type PdfDataPageRender = {
  avaPageMetadata: ReturnType<typeof getAvaPageMetadataFromDataPage>;
  filename: string;
  puckConfig: ReturnType<typeof useDataPagePuckConfig>;
  puckData: ReturnType<typeof upgradeAvaPageData>;
};

type DirectPdfExportOptions = {
  dataPage: DataPage.T;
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
function usePdfExportedLogger(dataPage: DataPage.T): (
  options: Readonly<{
    durationMs: number;
    mode: AnalyticsEventPayloads["data_page.pdf_exported"]["mode"];
  }>,
) => void {
  return useCallback(
    (options): void => {
      void AnalyticsClient.logEvent({
        event: "data_page.pdf_exported",
        workspaceId: dataPage.workspaceId,
        app: "data_pages",
        payload: DataPagePdfAnalyticsPayloads.fromExported({
          dataPage,
          durationMs: options.durationMs,
          mode: options.mode,
        }),
      });
    },
    [dataPage],
  );
}

function buildPdfFilenameFromDataPageName(dataPageName: string): string {
  const filenameBase = (dataPageName || "data_page")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/gu, "-")
    .replace(/^-+|-+$/gu, "");
  return `${filenameBase || "data_page"}.pdf`;
}

function usePdfDataPageRender(
  dataPage: Readonly<DataPage.T>,
): PdfDataPageRender {
  const { t, i18n } = useLingui();
  const puckConfig = useDataPagePuckConfig({
    dataPageTitle: dataPage.name,
    workspaceId: dataPage.workspaceId,
    dataPageId: dataPage.id,
    i18n,
  });
  const puckData = useMemo(() => {
    const config = dataPage.config as AvaPageGenericData;
    return upgradeAvaPageData({
      ...config,
      root: {
        ...config.root,
        props: {
          ...config.root.props,
          title: dataPage.name || t`Untitled dashboard`,
          schemaVersion: getVersionFromAvaPageData(config),
        },
      },
    });
  }, [dataPage, t]);
  const avaPageMetadata = useMemo(() => {
    return getAvaPageMetadataFromDataPage({ dataPage, surface: "editor" });
  }, [dataPage]);
  return {
    avaPageMetadata,
    filename: buildPdfFilenameFromDataPageName(dataPage.name),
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
    dataPage,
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
      title: dataPage.name || t`Untitled dashboard`,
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
    dataPage.name,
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
  render: PdfDataPageRender;
  onAnnotatedExported: (durationMs: number) => void;
  onDirectExport: () => Promise<void>;
};

function useExportPdfModalCallbacks(
  dataPage: DataPage.T,
): ExportPdfModalCallbacks {
  const logPdfExported = usePdfExportedLogger(dataPage);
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
  const render = usePdfDataPageRender(props.dataPage);
  const { onDirectExported, onAnnotatedExported } = useExportPdfModalCallbacks(
    props.dataPage,
  );
  const onDirectExport = useDirectPdfExport({
    dataPage: props.dataPage,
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
 *   2a. "snapshot": capture the rendered data page once and let the user
 *       download it as a PDF directly.
 *   2b. "annotate": same snapshot but mounted into PdfAnnotator so the
 *       user can layer text, arrows, and freehand strokes (with adjustable
 *       roughness) before exporting.
 *
 * The capture itself renders the data page in an off-screen DOM container
 * using `<PuckPageRender>` directly (not the Puck editor frame), so the
 * editor chrome doesn't show up in the snapshot.
 */
export function ExportPdfModal(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const state = useExportPdfModalState(props);
  const hiddenRender = (
    <HiddenDataPageRender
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
      title={props.dataPage.name || t`Untitled dashboard`}
    />
  );
}
