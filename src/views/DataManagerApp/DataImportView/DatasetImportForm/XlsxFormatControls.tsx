import { useLingui } from "@lingui/react/macro";
import { Checkbox, TextInput } from "@mantine/core";
import type {
  DataSourceMetadata,
  XlsxDataSourceMetadata,
} from "./DatasetImportForm.types";
import type { ReactNode } from "react";

type Props = {
  metadata: XlsxDataSourceMetadata;
  onDataSourceMetadataChange: (options: DataSourceMetadata) => void;
};

/** Header row, date format, and timestamp format controls for Excel uploads. */
export function XlsxFormatControls({
  metadata,
  onDataSourceMetadataChange,
}: Props): ReactNode {
  const { t } = useLingui();
  const { parseOptions } = metadata;
  const updateOptions = (
    patch: Partial<XlsxDataSourceMetadata["parseOptions"]>,
  ): void => {
    onDataSourceMetadataChange({
      ...metadata,
      parseOptions: { ...parseOptions, ...patch },
    });
  };

  return (
    <>
      <Checkbox
        label={t`The sheet has a header row`}
        checked={parseOptions.hasHeader ?? true}
        onChange={(event) => {
          updateOptions({ hasHeader: event.currentTarget.checked });
        }}
      />
      <TextInput
        label={t`Date format`}
        value={parseOptions.dateFormat ?? ""}
        placeholder="%Y-%m-%d"
        onChange={(event) => {
          updateOptions({ dateFormat: event.currentTarget.value || null });
        }}
      />
      <TextInput
        label={t`Timestamp format`}
        value={parseOptions.timestampFormat ?? ""}
        placeholder="%Y-%m-%d %H:%M:%S"
        onChange={(event) => {
          updateOptions({
            timestampFormat: event.currentTarget.value || null,
          });
        }}
      />
    </>
  );
}
