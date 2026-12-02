import { Radio, Stack, Text } from "@mantine/core";
import type { PdfOutputMode } from "$/models/datasets/PdfFileDataset/PdfFileDataset.types";
import type { getOutputModeCopy } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/PdfParseControls/getOutputModeCopy/getOutputModeCopy";
import type { ReactNode } from "react";

type Props = {
  copy: ReturnType<typeof getOutputModeCopy>;
  mode: PdfOutputMode;
  isKeepAvailable: boolean;
  onModeChange: (mode: PdfOutputMode) => void;
};

/** Output-shape radio group (natural vs observations) for PDF extraction. */
export function PdfOutputModeControl({
  copy,
  mode,
  isKeepAvailable,
  onModeChange,
}: Props): ReactNode {
  return (
    <Stack gap={4}>
      <Radio.Group
        size="xs"
        label={copy.groupLabel}
        value={mode}
        onChange={(value) => {
          onModeChange(value as PdfOutputMode);
        }}
      >
        <Stack gap={4} mt={4}>
          <Radio
            value="natural"
            label={copy.keepLabel}
            description={copy.keepDescription}
            disabled={!isKeepAvailable}
          />
          <Radio
            value="observations"
            label={copy.normaliseLabel}
            description={copy.normaliseDescription}
          />
        </Stack>
      </Radio.Group>
      {copy.note ? (
        <Text size="xs" c="dimmed">
          {copy.note}
        </Text>
      ) : null}
    </Stack>
  );
}
