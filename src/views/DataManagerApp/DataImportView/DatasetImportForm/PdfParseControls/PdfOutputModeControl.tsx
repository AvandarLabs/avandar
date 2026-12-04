import { Radio, Stack, Text } from "@mantine/core";
import type { PdfFileDataset } from "$/models/datasets/PdfFileDataset/PdfFileDataset";
import type { getOutputModeCopy } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/PdfParseControls/getOutputModeCopy/getOutputModeCopy";
import type { ReactNode } from "react";

type OutputMode = PdfFileDataset.T["outputMode"];

type Props = {
  copy: ReturnType<typeof getOutputModeCopy>;
  mode: OutputMode;
  isKeepAvailable: boolean;
  onModeChange: (mode: OutputMode) => void;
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
          onModeChange(value as OutputMode);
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
