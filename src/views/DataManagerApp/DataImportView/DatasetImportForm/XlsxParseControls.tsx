import { Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { NumberInput, Select } from "@mantine/core";
import { XlsxFormatControls } from "./XlsxFormatControls";
import type {
  DataSourceMetadata,
  XlsxDataSourceMetadata,
} from "./DatasetImportForm.types";
import type { ReactNode } from "react";

type Props = {
  metadata: XlsxDataSourceMetadata;
  onDataSourceMetadataChange: (options: DataSourceMetadata) => void;
};

function _toSheetOptions(
  sheetNames: readonly string[],
): Array<{ value: string; label: string }> {
  return sheetNames.map((name) => {
    return { value: name, label: name };
  });
}

/** Parse controls for Excel uploads: sheet picker, skip rows, and formats. */
export function XlsxParseControls(props: Props): ReactNode {
  const { metadata, onDataSourceMetadataChange } = props;
  const { t } = useLingui();
  const { parseOptions, datasetLoadResult } = metadata;
  const sheetOptions = _toSheetOptions(datasetLoadResult.availableSheetNames);
  const hasSingleSheet = sheetOptions.length === 1;
  const patchOptions = (
    patch: Partial<XlsxDataSourceMetadata["parseOptions"]>,
  ): void => {
    onDataSourceMetadataChange({
      ...metadata,
      parseOptions: { ...parseOptions, ...patch },
    });
  };

  return (
    <>
      <Tooltip
        label={t`There is only one sheet in this excel sheet.`}
        disabled={!hasSingleSheet}
      >
        <Select
          label={t`Sheet name`}
          data={sheetOptions}
          value={parseOptions.sheetName ?? null}
          disabled={hasSingleSheet}
          onChange={(value) => {
            patchOptions({ sheetName: value ?? undefined });
          }}
        />
      </Tooltip>
      <NumberInput
        label={t`Number of rows to skip`}
        value={parseOptions.numRowsToSkip ?? 0}
        onChange={(value) => {
          patchOptions({ numRowsToSkip: Number(value) });
        }}
      />
      <XlsxFormatControls
        metadata={metadata}
        onDataSourceMetadataChange={onDataSourceMetadataChange}
      />
    </>
  );
}
