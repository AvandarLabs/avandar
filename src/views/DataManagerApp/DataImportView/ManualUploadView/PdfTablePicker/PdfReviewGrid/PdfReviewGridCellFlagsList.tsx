import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { PdfCellFlag } from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

type Props = {
  cellFlags: readonly PdfCellFlag[];
};

/** Screen-reader and keyboard-accessible list of cell review flag notes. */
export function PdfReviewGridCellFlagsList({
  cellFlags,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <>
      {cellFlags.map((flag) => {
        return (
          <Text
            key={`${flag.rowIndex}-${flag.columnIndex}-${flag.reason}`}
            size="xs"
            c="dimmed"
          >
            {t`Row ${flag.rowIndex + 1}: ${flag.detail}`}
          </Text>
        );
      })}
    </>
  );
}
