import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import type { AssistStatus } from "./PdfRegionCard";
import type { PdfCellFlag } from "@/workers/pdfSniff/pdfSniff.types";
import type { ReactNode } from "react";

type Props = {
  coverageFlag: PdfCellFlag;
  assistStatus: AssistStatus | undefined;
  isOnline: boolean;
  onAssist: () => void;
};

/** Coverage warning and assistant-extraction trigger inside PdfRegionCard. */
export function PdfRegionAssistSection({
  coverageFlag,
  assistStatus,
  isOnline,
  onAssist,
}: Props): ReactNode {
  const { t } = useLingui();

  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">
        {coverageFlag.detail}
      </Text>
      <Button
        size="xs"
        variant="light"
        loading={assistStatus?.isRunning ?? false}
        disabled={!isOnline}
        onClick={(event) => {
          event.stopPropagation();
          onAssist();
        }}
      >
        <Trans>Extract with the assistant</Trans>
      </Button>
      {!isOnline ? (
        <Text size="xs" c="dimmed">
          {t`You are offline, so nothing can be sent. Kept the rule-based results.`}
        </Text>
      ) : null}
      {assistStatus?.message !== undefined ? (
        <Text size="xs" c="dimmed">
          {assistStatus.message}
        </Text>
      ) : null}
    </Stack>
  );
}
