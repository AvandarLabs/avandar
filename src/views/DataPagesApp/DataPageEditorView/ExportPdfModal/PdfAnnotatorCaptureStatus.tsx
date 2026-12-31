import { Trans } from "@lingui/react/macro";
import { Button, Loader, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  isCapturing: boolean;
  onBack: () => void;
};

/** Renders the capturing spinner or capture-error fallback for PdfAnnotator. */
export function PdfAnnotatorCaptureStatus({
  isCapturing,
  onBack,
}: Readonly<Props>): ReactNode {
  if (isCapturing) {
    return (
      <Stack align="center" py="xl">
        <Loader />
        <Text size="sm" c="dimmed">
          <Trans>Capturing dashboard…</Trans>
        </Text>
      </Stack>
    );
  }
  return (
    <Stack align="center" py="xl">
      <Text size="sm" c="red">
        <Trans>Couldn't capture the dashboard for annotation.</Trans>
      </Text>
      <Button variant="subtle" onClick={onBack}>
        <Trans>Back</Trans>
      </Button>
    </Stack>
  );
}
