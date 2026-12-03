import { useState } from "react";
import { DatasetImportForm } from "../DatasetImportForm";
import type { DataSourceMetadata } from "../DatasetImportForm.types";
import type { FileParseOptions } from "../useSaveDataset/useSaveDataset";

type Props = {
  initialMetadata: DataSourceMetadata;
  onRequestDataReparse: (parseOptions: FileParseOptions) => void;
  onMetadataChange?: (metadata: DataSourceMetadata) => void;
};

/** Stateful harness owning controlled DataSourceMetadata for form tests. */
export function ControlledMetadataHarness({
  initialMetadata,
  onRequestDataReparse,
  onMetadataChange,
}: Props): JSX.Element {
  const [currentMetadata, setCurrentMetadata] =
    useState<DataSourceMetadata>(initialMetadata);

  return (
    <DatasetImportForm
      rows={[{ city: "LA" }]}
      initialDatasetName="cities.csv"
      onRequestDataReparse={onRequestDataReparse}
      onDataSourceMetadataChange={(nextMetadata) => {
        onMetadataChange?.(nextMetadata);
        setCurrentMetadata(nextMetadata);
      }}
      dataSourceMetadata={currentMetadata}
      parseOptions={currentMetadata.parseOptions}
    />
  );
}
