import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { notifyError } from "@/utils/notifications/notify";
import { PdfExport } from "@/views/DataPagesApp/DataPageEditorView/ExportPdfModal/PdfExport";

type PdfDataPageCapture = {
  baseCanvas: HTMLCanvasElement | undefined;
  isCapturing: boolean;
};

/** Captures the source data page once for the annotation workspace. */
export function usePdfDataPageCapture(
  sourceElement: HTMLElement | undefined,
): PdfDataPageCapture {
  const { t } = useLingui();
  const [baseCanvas, setBaseCanvas] = useState<HTMLCanvasElement | undefined>(
    undefined,
  );
  const [isCapturing, setIsCapturing] = useState(true);

  useEffect(
    function captureDataPage() {
      let isMounted = true;
      if (!sourceElement) {
        setIsCapturing(false);
        return;
      }
      void PdfExport.snapshotElement(sourceElement)
        .then((canvas) => {
          if (isMounted) {
            setBaseCanvas(canvas);
            setIsCapturing(false);
          }
        })
        .catch((error: unknown) => {
          if (!isMounted) {
            return;
          }
          console.error(error);
          notifyError({
            title: t`Couldn't capture dashboard`,
            message: t`Please try again.`,
          });
          setIsCapturing(false);
        });
      return () => {
        isMounted = false;
      };
    },
    [sourceElement, t],
  );

  return { baseCanvas, isCapturing };
}
