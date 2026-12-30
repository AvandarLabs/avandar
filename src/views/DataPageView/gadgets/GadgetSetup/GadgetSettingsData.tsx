import { useLingui } from "@lingui/react/macro";
import { DataQuestionFields } from "./DataQuestionFields";
import { DatasetSelect } from "./DatasetSelect";
import { GadgetQuerySummary } from "./GadgetQuerySummary";
import { usePageDatasetIds } from "./usePageDatasetIds";
import { useSetupDatasets } from "./useSetupDatasets";
import type { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

type GadgetSettingsDataProps = Readonly<{
  query: { form?: DataQuestion.T; sql: string; question?: string };
  chooseData: boolean;
  numberOnly?: boolean;
  onChoose: () => void;
  onDataset: (dataset: Dataset.WithColumns) => void;
  onQuestion: (question: DataQuestion.T) => void;
}>;

/** Edits the dataset and query choices shared by chart and number settings. */
export function GadgetSettingsData(props: GadgetSettingsDataProps): ReactNode {
  const { query, chooseData, numberOnly, onChoose, onDataset, onQuestion } =
    props;
  const { t } = useLingui();
  const datasets = useSetupDatasets();
  const usedDatasetIds = usePageDatasetIds();
  const { form, sql, question } = query;
  const dataset = datasets.find((item) => {
    return item.id === form?.datasetId;
  });
  const columns =
    dataset?.columns.filter((column) => {
      return column.detectedDataType !== "LIST";
    }) ?? [];
  if (!form && !chooseData && sql.trim()) {
    return <GadgetQuerySummary question={question} onChoose={onChoose} />;
  }
  return (
    <>
      <DatasetSelect
        label={t`Data`}
        value={form?.datasetId}
        usedDatasetIds={usedDatasetIds}
        onChange={(id) => {
          const selected = datasets.find((item) => {
            return item.id === id;
          });
          if (selected) {
            onDataset(selected);
          }
        }}
      />
      {form ? (
        <DataQuestionFields
          numberOnly={numberOnly}
          question={form}
          columns={columns}
          onChange={onQuestion}
        />
      ) : null}
    </>
  );
}
