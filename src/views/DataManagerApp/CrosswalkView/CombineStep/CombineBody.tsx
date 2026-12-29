import { Stack } from "@mantine/core";
import { useMemo } from "react";
import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { CombinedPreview } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombinedPreview/CombinedPreview";
import { CombineProblems } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombineProblems";
import { CombineSettings } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombineSettings";
import { useCombinedPreview } from "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombinedPreview/useCombinedPreview";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CompileCrosswalkResult } from "@/lib/crosswalks/compileCrosswalk/compileCrosswalk";
import type { CrosswalkContext } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { CrosswalkFlow } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkFlow/useCrosswalkFlow";
import type { ReactNode } from "react";
import { prop } from "@avandar/utils";

const NO_COLUMN_NAMES: readonly string[] = [];
const NO_DATASET_IDS: readonly Dataset.Id[] = [];

type Props = {
  flow: CrosswalkFlow;
  context: CrosswalkContext;
  result: CompileCrosswalkResult;
  datasetName: string;
  onDatasetNameChange: (datasetName: string) => void;
};

/** The settings, the problems, and the preview of the stacked rows. */
export function CombineBody(props: Readonly<Props>): ReactNode {
  const { flow, context, result } = props;
  const { draft } = flow.state;
  const ready = result.status === "ready" ? result : undefined;
  const columnNames = useMemo(() => {
    return (
      ready?.columns.map(prop("name")) ?? NO_COLUMN_NAMES
    );
  }, [ready]);
  const preview = useCombinedPreview({
    sql: ready?.sql,
    columnNames,
    datasetIds: ready?.includedDatasetIds ?? NO_DATASET_IDS,
  });
  return (
    <AppViewBody>
      <Stack gap="xl">
        <CombineSettings
          draft={draft}
          datasetName={props.datasetName}
          onDatasetNameChange={props.onDatasetNameChange}
          context={context}
          dispatch={flow.dispatch}
        />
        <CombineProblems
          problems={result.problems}
          draft={draft}
          datasetsById={context.datasetsById}
        />
        {ready ? (
          <CombinedPreview
            preview={preview}
            columnNames={columnNames}
            datasetCount={ready.includedDatasetIds.length}
          />
        ) : null}
      </Stack>
    </AppViewBody>
  );
}
