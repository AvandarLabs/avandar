import { MatchColumnsStep } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/MatchColumnsStep";
import { SaveAsStep } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/SaveAsStep";
import { UnmatchedValuesStep } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/UnmatchedValuesStep";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { ApplyDictionariesData } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyDictionariesData";
import type { ApplyCounts } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFacts";
import type { ApplyFlow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  data: ApplyDictionariesData;
  flow: ApplyFlow;
  counts: ApplyCounts;
  lookups: ApplyLookups;
  summary: string;
  /** The preview drawer, or null while it is closed. */
  preview: ReactNode;
};

/** Renders the active step of the apply dictionaries flow. */
export function ApplyCurrentStep(props: Readonly<Props>): ReactNode {
  const { dataset, data, flow, lookups, preview } = props;
  const columns = data.columns ?? [];
  switch (flow.state.step) {
    case "match":
      return (
        <MatchColumnsStep
          flow={flow}
          dataset={dataset}
          dictionaries={data.dictionaries}
          lookups={lookups}
          summary={props.summary}
          preview={preview}
        />
      );
    case "unmatched":
      return (
        <UnmatchedValuesStep
          dataset={dataset}
          columns={columns}
          flow={flow}
          lookups={lookups}
          preview={preview}
        />
      );
    case "save":
      return (
        <SaveAsStep
          dataset={dataset}
          columns={columns}
          existingBindings={data.existingBindings}
          flow={flow}
          counts={props.counts}
          lookups={lookups}
          summary={props.summary}
          preview={preview}
        />
      );
  }
}
