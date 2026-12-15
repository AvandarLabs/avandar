import { CaseTypeDraftDatasetPicker } from "./CaseTypeDraftDatasetPicker";
import { CaseTypeDraftSourceSection } from "./CaseTypeDraftSourceSection";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { CaseTypeDraftEditor } from "./useCaseTypeDraftEditor/useCaseTypeDraftEditor";
import type { DateColumnOption } from "@/components/caseFields/makeDateColumnOptions/makeDateColumnOptions";

type Props = {
  editor: CaseTypeDraftEditor;
  datasets: ReadonlyArray<{ id: string; name: string }>;
  columnsByDatasetId: Readonly<
    Record<string, ReadonlyArray<{ id: string; name: string }>>
  >;
  datasetNamesById: Readonly<Record<string, string>>;
  columnNamesById: Readonly<Record<string, string>>;
  columnDataTypesById: Readonly<Record<string, AvaDataType.T>>;
  dateColumnOptionsByDatasetId: Readonly<
    Record<string, readonly DateColumnOption[]>
  >;
};

type DatasetOptionsOptions = {
  datasets: ReadonlyArray<{ id: string; name: string }>;
  datasetId: string;
  datasetName: string;
  usedDatasetIds: ReadonlySet<string>;
};

/**
 * Datasets this section may switch to: the one it uses, plus any the draft
 * does not already pull from. The current one stays listed even before the
 * catalog has loaded its name.
 */
function _datasetOptions(
  options: DatasetOptionsOptions,
): Array<{ value: string; label: string }> {
  const available = options.datasets
    .filter((dataset) => {
      return (
        dataset.id === options.datasetId ||
        !options.usedDatasetIds.has(dataset.id)
      );
    })
    .map((dataset) => {
      return { value: dataset.id, label: dataset.name };
    });
  if (
    available.some((dataset) => {
      return dataset.value === options.datasetId;
    })
  ) {
    return available;
  }
  return [
    { value: options.datasetId, label: options.datasetName },
    ...available,
  ];
}

function _collectUsedDatasetIds(
  sourceGroups: CaseTypeDraftEditor["sourceGroups"],
): ReadonlySet<string> {
  return new Set(
    sourceGroups.map((group) => {
      return group.datasetId;
    }),
  );
}

/** Contributing dataset sections and the picker for adding another dataset. */
export function CaseTypeDraftSourcesList(
  props: Readonly<Props>,
): React.ReactNode {
  const { editor, datasets, datasetNamesById } = props;
  const { draft, sourceGroups } = editor;
  const usedDatasetIds = _collectUsedDatasetIds(sourceGroups);

  return (
    <>
      {sourceGroups.map((group) => {
        const datasetName =
          datasetNamesById[group.datasetId] ?? group.datasetId;
        const datasetOptions = _datasetOptions({
          datasets,
          datasetId: group.datasetId,
          datasetName,
          usedDatasetIds,
        });
        return (
          <CaseTypeDraftSourceSection
            key={group.datasetId}
            group={group}
            datasetName={datasetName}
            datasetOptions={datasetOptions}
            columns={props.columnsByDatasetId[group.datasetId] ?? []}
            columnNamesById={props.columnNamesById}
            labelColumnId={draft.labelColumnId}
            columnDataTypesById={props.columnDataTypesById}
            dateColumnOptions={
              props.dateColumnOptionsByDatasetId[group.datasetId] ?? []
            }
            editor={editor}
          />
        );
      })}
      <CaseTypeDraftDatasetPicker
        datasets={datasets}
        usedDatasetIds={usedDatasetIds}
        isEmpty={sourceGroups.length === 0}
        onPick={editor.addSourceDataset}
      />
    </>
  );
}
