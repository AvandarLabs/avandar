import { useLayoutEffect, useMemo, useRef } from "react";
import { useDatasetImportCopy } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useDatasetImportCopy";
import { columns } from "../importFixtures";
import { getImportReviewForm } from "./getImportReviewForm";
import type { RefObject } from "react";
/** Stable form ref and file, native copy and the controlled fixture form. */
type ImportReviewState = {
  rootRef: RefObject<HTMLFormElement | null>;
  file: File;
  copy: ReturnType<typeof useDatasetImportCopy>;
  form: ReturnType<typeof getImportReviewForm>;
};
/** Hold a stable form ref and file identity while sampling typed form state. */
export function useImportReview({
  frame,
}: Readonly<{ frame: number }>): ImportReviewState {
  const rootRef = useRef<HTMLFormElement>(null);
  const file = useMemo(() => {
    return new File([new Uint8Array(26703)], "cases.csv", { type: "text/csv" });
  }, []);
  const copy = useDatasetImportCopy({
    numColumns: columns.length,
    numPreviewRows: 200,
  });
  const form = getImportReviewForm({ frame });
  useLayoutEffect(() => {
    rootRef.current
      ?.querySelector('button[type="submit"]')
      ?.setAttribute("data-video-target", "import-save");
  });
  return { rootRef, file, copy, form };
}
