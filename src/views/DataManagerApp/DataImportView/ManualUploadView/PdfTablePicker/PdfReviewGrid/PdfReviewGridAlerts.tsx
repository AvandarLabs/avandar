import { useLingui } from "@lingui/react/macro";
import { Alert, Text } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import type { PdfCellFlag } from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

type Props = {
  flaggedRowCount: number;
  totalRowCount: number;
  regionFlags: readonly PdfCellFlag[];
};

/** Summary review banner and region-level alert notes above PdfReviewGrid. */
export function PdfReviewGridAlerts(props: Readonly<Props>): ReactNode {
  const { flaggedRowCount, regionFlags } = props;
  const { t } = useLingui();

  return (
    <>
      {flaggedRowCount > 0 ? (
        <Alert variant="light" color="yellow" icon={<IconAlertTriangle />}>
          <Text size="sm">
            {flaggedRowCount === 1
              ? t`${flaggedRowCount} of ${props.totalRowCount} rows needs review. We matched these values to their labels by position, and these were close calls. Check them against the page.`
              : t`${flaggedRowCount} of ${props.totalRowCount} rows need review. We matched these values to their labels by position, and these were close calls. Check them against the page.`}
          </Text>
        </Alert>
      ) : null}
      {regionFlags.map((flag, index) => {
        return (
          <Alert
            key={`${flag.reason}-${index}`}
            variant="light"
            color="neutral"
          >
            <Text size="xs">{flag.detail}</Text>
          </Alert>
        );
      })}
    </>
  );
}
