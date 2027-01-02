import { makeSelectOptions } from "@avandar/ui";
import { isDefined, makeObject, prop, where } from "@avandar/utils";
import { Loader } from "@mantine/core";
import { useMemo } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { MultiDatasetIdentifier } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/IdentifierBlock/MultiDatasetIdentifier";
import { SingleDatasetIdentifier } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/IdentifierBlock/SingleDatasetIdentifier";
import { TwoDatasetIdentifier } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/IdentifierBlock/TwoDatasetIdentifier/TwoDatasetIdentifier";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ConceptFormType } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { ComboboxItem } from "@mantine/core";

type Props = {
  conceptForm: ConceptFormType;
  conceptName: string;
};

type IdentifierFieldOptions = {
  fieldOptionsByDatasetId: Partial<Record<Dataset.Id, ComboboxItem[]>>;
  isLoadingDatasets: boolean;
};

function useIdentifierFieldOptions(
  conceptForm: ConceptFormType,
): IdentifierFieldOptions {
  const datasetColumnAttributes = conceptForm.useWatchValue(
    "datasetColumnAttributes",
  );
  const datasetIdsToPullFrom = useMemo(() => {
    return [
      ...new Set(
        datasetColumnAttributes
          .map(prop("mappings.datasetColumn.datasetId"))
          .filter(isDefined),
      ),
    ];
  }, [datasetColumnAttributes]);

  const [datasets, isLoadingDatasets] =
    DatasetClient.useGetAllDatasetsWithColumns({
      ...where("id", "in", datasetIdsToPullFrom),
      useQueryOptions: { enabled: datasetIdsToPullFrom.length > 0 },
    });

  const fieldOptionsByDatasetId = useMemo(() => {
    return makeObject(datasets ?? [], {
      keyFn: prop("id"),
      valueFn: (dataset) => {
        return makeSelectOptions(dataset.columns, {
          valueFn: prop("id"),
          labelFn: prop("name"),
        });
      },
    });
  }, [datasets]);

  return { fieldOptionsByDatasetId, isLoadingDatasets };
}

/** Picks primary-key / join columns for each contributing dataset. */
export function IdentifierBlock(props: Props): JSX.Element {
  const { conceptForm, conceptName } = props;
  const sourceDatasets = conceptForm.useWatchValue("sourceDatasets");
  const { fieldOptionsByDatasetId, isLoadingDatasets } =
    useIdentifierFieldOptions(conceptForm);

  if (isLoadingDatasets) {
    return <Loader />;
  }
  if (sourceDatasets.length <= 1) {
    const dataset = sourceDatasets[0]?.dataset;
    const fieldOptions = dataset && fieldOptionsByDatasetId[dataset.id];
    return (
      <SingleDatasetIdentifier
        primaryKeyField={conceptForm.getField(
          "sourceDatasets.0.primaryKeyColumnId",
        )}
        conceptName={conceptName}
        datasetName={dataset?.name}
        fieldOptions={fieldOptions ?? []}
      />
    );
  }
  if (sourceDatasets.length === 2) {
    const left = sourceDatasets[0]!.dataset;
    const right = sourceDatasets[1]!.dataset;
    return (
      <TwoDatasetIdentifier
        conceptForm={conceptForm}
        conceptName={conceptName}
        leftDatasetName={left.name}
        rightDatasetName={right.name}
        leftOptions={fieldOptionsByDatasetId[left.id] ?? []}
        rightOptions={fieldOptionsByDatasetId[right.id] ?? []}
      />
    );
  }
  return (
    <MultiDatasetIdentifier
      conceptForm={conceptForm}
      conceptName={conceptName}
      sourceDatasets={sourceDatasets}
      fieldOptionsByDatasetId={fieldOptionsByDatasetId}
    />
  );
}
