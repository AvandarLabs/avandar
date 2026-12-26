import { formatDate, formatFileSize, isNonNullish } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { match } from "ts-pattern";
import { AppViewRail } from "@/components/layouts/AppView/AppViewRail/AppViewRail";
import { CombinedByFact } from "@/views/DataManagerApp/DatasetMetaView/CombinedByFact/CombinedByFact";
import { DatasetDictionariesRailGroup } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/DatasetDictionariesRailGroup";
import { LinkedSourceFact } from "@/views/DataManagerApp/DatasetMetaView/LinkedSourceFact";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { CsvFileDataset } from "$/models/datasets/CsvFileDataset/CsvFileDataset";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GoogleSheetsDataset } from "$/models/datasets/GoogleSheetsDataset/GoogleSheetsDataset";
import type { OpenDataDataset } from "$/models/datasets/OpenDataDataset/OpenDataDataset";
import type { PdfFileDataset } from "$/models/datasets/PdfFileDataset/PdfFileDataset";
import type { PostgresTableDataset } from "$/models/datasets/PostgresTableDataset/PostgresTableDataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { XlsxFileDataset } from "$/models/datasets/XlsxFileDataset/XlsxFileDataset";
import type { LinkedDataset } from "@/hooks/datasets/useLinkedDatasets/useLinkedDatasets";
import type { ReactNode } from "react";

/** Public type for dataset source record. */
export type DatasetSourceRecord =
  | CsvFileDataset.T
  | GoogleSheetsDataset.T
  | OpenDataDataset.T
  | PdfFileDataset.T
  | PostgresTableDataset.T
  | VirtualDataset.T
  | XlsxFileDataset.T;

type Props = {
  dataset: Dataset.T;
  source: DatasetSourceRecord | undefined;
  /**
   * What attached dictionaries say about each column, by column id. Left
   * out where no dictionary data is loaded, such as a preview.
   */
  columnCodes?: ReadonlyMap<string, ColumnCodes.T>;
  /**
   * The linked datasets that read this dataset. Left out where they are
   * not loaded, such as a preview.
   */
  linkedDatasets?: readonly LinkedDataset[];
};

type SourceFactEntry = {
  id: string;
  label: string;
  value: unknown;
};

type VisibleFactRow = {
  id: string;
  label: string;
  value: string;
};

const NO_CODES: ReadonlyMap<string, ColumnCodes.T> = new Map();
const NO_LINKED_DATASETS: readonly LinkedDataset[] = [];

function _toVisibleFactRows(
  entries: readonly SourceFactEntry[],
): VisibleFactRow[] {
  return entries.flatMap((entry) => {
    if (!isNonNullish(entry.value) || entry.value === "") {
      return [];
    }
    return [{ id: entry.id, label: entry.label, value: String(entry.value) }];
  });
}

function useTabularFileFactEntries(
  source: CsvFileDataset.T | XlsxFileDataset.T | undefined,
): SourceFactEntry[] {
  const { t } = useLingui();
  if (!source) {
    return [];
  }
  const specificEntry: SourceFactEntry =
    source.__type === "CsvFileDataset"
      ? {
          id: "delimiter",
          label: t`Delimiter`,
          value: source.delimiter === " " ? t`Space` : source.delimiter,
        }
      : { id: "sheet", label: t`Sheet`, value: source.sheetName };
  return [
    specificEntry,
    {
      id: "header-row",
      label: t`Header row`,
      value: source.hasHeader ? t`Yes` : t`No`,
    },
    {
      id: "rows-skipped",
      label: t`Rows skipped`,
      value: source.rowsToSkip > 0 ? source.rowsToSkip : undefined,
    },
    { id: "date-format", label: t`Date format`, value: source.dateFormat },
    { id: "time-format", label: t`Time format`, value: source.timestampFormat },
  ];
}

function useFileSourceFactEntries(
  source: DatasetSourceRecord | undefined,
): SourceFactEntry[] {
  const { t, i18n } = useLingui();
  const tabularSource =
    source?.__type === "CsvFileDataset" || source?.__type === "XlsxFileDataset"
      ? source
      : undefined;
  const tabularEntries = useTabularFileFactEntries(tabularSource);
  if (
    source?.__type !== "CsvFileDataset" &&
    source?.__type !== "XlsxFileDataset" &&
    source?.__type !== "PdfFileDataset"
  ) {
    return [];
  }
  const fileSize = {
    id: "file-size",
    label: t`File size`,
    value: formatFileSize(source.sizeInBytes, { locale: i18n.locale }),
  };
  if (source.__type === "PdfFileDataset") {
    return [
      fileSize,
      {
        id: "regions-read",
        label: t`Regions read`,
        value: source.regions.length,
      },
      {
        id: "original-kept",
        label: t`Original kept`,
        value: source.hasOriginalFile ? t`Yes` : t`No`,
      },
    ];
  }
  return [fileSize, ...tabularEntries];
}

function useSourceSpecificFactEntries(
  source: DatasetSourceRecord | undefined,
): SourceFactEntry[] {
  const { t } = useLingui();
  const fileEntries = useFileSourceFactEntries(source);

  // Exhaustive rather than `.otherwise`: a source type added to
  // `DatasetSourceRecord` should fail to compile here instead of silently
  // rendering a rail with no provenance in it.
  return match(source)
    .with(
      { __type: "CsvFileDataset" },
      { __type: "XlsxFileDataset" },
      { __type: "PdfFileDataset" },
      () => {
        return fileEntries;
      },
    )
    .with({ __type: "GoogleSheetsDataset" }, (sheet) => {
      return [
        { id: "tab", label: t`Tab`, value: sheet.sheetName },
        {
          id: "rows-skipped",
          label: t`Rows skipped`,
          value: sheet.rowsToSkip > 0 ? sheet.rowsToSkip : undefined,
        },
      ];
    })
    .with({ __type: "PostgresTableDataset" }, (table) => {
      return [
        { id: "schema", label: t`Schema`, value: table.schemaName },
        { id: "table", label: t`Table`, value: table.tableName },
      ];
    })
    .with(
      undefined,
      { __type: "OpenDataDataset" },
      { __type: "VirtualDataset" },
      () => {
        return [];
      },
    )
    .exhaustive();
}

function useDatasetRailFactRows({
  dataset,
  source,
}: {
  dataset: Dataset.T;
  source: DatasetSourceRecord | undefined;
}): VisibleFactRow[] {
  const { t } = useLingui();
  const sourceEntries = useSourceSpecificFactEntries(source);
  const metadataEntries: SourceFactEntry[] = [
    ...(source && "isInCloudStorage" in source
      ? [
          {
            id: "storage",
            label: t`Storage`,
            value: source.isInCloudStorage
              ? t`Synced to the cloud`
              : t`This computer only`,
          },
        ]
      : []),
    {
      id: "added",
      label: t`Added`,
      value: formatDate(dataset.createdAt, { format: "MMM D, YYYY" }),
    },
    {
      id: "last-synced",
      label: t`Last synced`,
      value: dataset.dateOfLastSync
        ? formatDate(dataset.dateOfLastSync, { format: "MMM D, YYYY" })
        : undefined,
    },
    {
      id: "access",
      label: t`Access`,
      value: dataset.isRestricted ? t`Restricted` : undefined,
    },
  ];

  return _toVisibleFactRows([...sourceEntries, ...metadataEntries]);
}

/**
 * The provenance of a dataset: how it was read, and where the bytes live.
 *
 * These are reference material: true, occasionally load-bearing, and never
 * the reason someone opened the page, which is why they sit in the rail. Do
 * not promote them to rows in the main column, where they carry the same
 * weight as the dataset's own name and turn a detail page into a dump of a
 * database row.
 *
 * A fact with no value is omitted rather than shown empty. "Quote char:
 * empty text" tells a user nothing they did not already know.
 */
export function DatasetSourceRail({
  dataset,
  source,
  columnCodes = NO_CODES,
  linkedDatasets = NO_LINKED_DATASETS,
}: Readonly<Props>): ReactNode {
  const factRows = useDatasetRailFactRows({ dataset, source });

  return (
    <AppViewRail>
      <AppViewRail.Group title={<Trans>Source</Trans>}>
        {source?.__type === "VirtualDataset" ? (
          <>
            <LinkedSourceFact
              linkedSourceDatasetId={source.linkedSourceDatasetId}
              columnCodes={columnCodes}
            />
            <CombinedByFact datasetId={dataset.id} />
          </>
        ) : null}
        {factRows.map((fact) => {
          return (
            <AppViewRail.Fact key={fact.id} label={fact.label}>
              {fact.value}
            </AppViewRail.Fact>
          );
        })}
      </AppViewRail.Group>
      <DatasetDictionariesRailGroup
        dataset={dataset}
        columnCodes={columnCodes}
        linkedDatasets={linkedDatasets}
      />
    </AppViewRail>
  );
}
