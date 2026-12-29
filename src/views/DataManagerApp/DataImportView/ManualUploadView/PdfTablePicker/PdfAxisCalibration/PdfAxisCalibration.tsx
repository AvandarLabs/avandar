import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { PdfAxisTickInputs } from "./PdfAxisTickInputs";
import type { AxisTick } from "@/workers/pdfSniff/calibrateAxis/calibrateAxis";
import type { ReactNode } from "react";

type PdfPoint = { x: number; y: number };

type Props = {
  /** True while the overlay is collecting axis clicks for this region. */
  isPicking: boolean;
  points: readonly PdfPoint[];
  onStart: () => void;
  onApply: (hints: readonly AxisTick[]) => void;
  onCancel: () => void;
};

/**
 * Collects two y-axis tick values and supplies position/value hints for
 * calibration, e.g. when manually calibrating a chart region from a PDF.
 */
export function PdfAxisCalibration({
  isPicking,
  points,
  onStart,
  onApply,
  onCancel,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const stopCardSelect = (event: { stopPropagation: () => void }): void => {
    event.stopPropagation();
  };

  return (
    <Stack gap={4} onClick={stopCardSelect} onKeyDown={stopCardSelect}>
      {!isPicking ? (
        <Button size="xs" variant="light" onClick={onStart}>
          <Trans>Calibrate manually</Trans>
        </Button>
      ) : null}
      {isPicking && points.length === 0 ? (
        <Text size="xs" c="dimmed">
          {t`Click a labelled tick on the y-axis.`}
        </Text>
      ) : null}
      {isPicking && points.length === 1 ? (
        <Text size="xs" c="dimmed">
          {t`Click a second labelled tick on the y-axis.`}
        </Text>
      ) : null}
      {isPicking && points.length >= 2 ? (
        <PdfAxisTickInputs points={points} onApply={onApply} />
      ) : null}
      {isPicking ? (
        <Button size="xs" variant="subtle" onClick={onCancel}>
          <Trans>Cancel</Trans>
        </Button>
      ) : null}
    </Stack>
  );
}
