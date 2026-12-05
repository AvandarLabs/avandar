import { isConvertingPick } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import { AttachStep } from "@/views/DataManagerApp/ApplyDictionariesView/AttachStep/AttachStep";
import { ConvertingSaveStep } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/ConvertingSaveStep";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { ApplyCounts } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFacts";
import type { ApplyFlow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  columns: readonly DatasetColumn.T[];
  existingBindings: readonly DictionaryBinding.T[];
  flow: ApplyFlow;
  counts: ApplyCounts;
  lookups: ApplyLookups;
  summary: string;
  /** The preview drawer, between the body and the footer. */
  preview: ReactNode;
};

/**
 * The last step of applying: Attach when nothing converts; otherwise Save
 * as, with where the conversions go, what happens to each column, and the
 * button that saves it all in one call.
 */
export function SaveAsStep(props: Readonly<Props>): ReactNode {
  const isConverting = Object.values(props.flow.state.picks).some(
    isConvertingPick,
  );
  return isConverting ? (
    <ConvertingSaveStep
      dataset={props.dataset}
      columns={props.columns}
      existingBindings={props.existingBindings}
      flow={props.flow}
      lookups={props.lookups}
      summary={props.summary}
      preview={props.preview}
    />
  ) : (
    <AttachStep {...props} />
  );
}
