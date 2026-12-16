import { useLingui } from "@lingui/react/macro";
import { NumberInput, TextInput } from "@mantine/core";
import type {
  CsvDataSourceMetadata,
  DataSourceMetadata,
} from "./DatasetImportForm.types";
import type { ReactNode } from "react";

type Props = {
  metadata: CsvDataSourceMetadata;
  onDataSourceMetadataChange: (options: DataSourceMetadata) => void;
};

/** Parse controls for CSV uploads: rows to skip and delimiter. */
export function CsvParseControls({
  metadata,
  onDataSourceMetadataChange,
}: Props): ReactNode {
  const { t } = useLingui();
  const { parseOptions } = metadata;

  return (
    <>
      <NumberInput
        label={t`Number of rows to skip`}
        value={parseOptions.numRowsToSkip ?? 0}
        onChange={(value) => {
          onDataSourceMetadataChange({
            ...metadata,
            parseOptions: { ...parseOptions, numRowsToSkip: Number(value) },
          });
        }}
      />
      <TextInput
        label={t`Delimiter`}
        value={parseOptions.delimiter ?? ","}
        onChange={(event) => {
          onDataSourceMetadataChange({
            ...metadata,
            parseOptions: {
              ...parseOptions,
              delimiter: event.currentTarget.value,
            },
          });
        }}
      />
    </>
  );
}
