import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { NewDictionaryFooter } from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/NewDictionaryFooter/NewDictionaryFooter";
import type { ApplyDictionariesAction } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { Dispatch, ReactNode } from "react";

type Props = {
  /** Whether any column converts, which names the last step Save as. */
  isConverting: boolean;
  /** Whether the dataset is a linked dataset, whose last step is Save. */
  isLinkedDataset: boolean;
  dispatch: Dispatch<ApplyDictionariesAction>;
};

function useNextStepLabel({
  isConverting,
  isLinkedDataset,
}: {
  isConverting: boolean;
  isLinkedDataset: boolean;
}): string {
  const { t } = useLingui();
  if (!isConverting) {
    return t`Next: attach`;
  }
  return isLinkedDataset ? t`Next: save` : t`Next: save as`;
}

/** Back to Match columns, and Next to the last step, by its name. */
export function UnmatchedValuesFooter({
  isConverting,
  isLinkedDataset,
  dispatch,
}: Readonly<Props>): ReactNode {
  const nextLabel = useNextStepLabel({ isConverting, isLinkedDataset });
  return (
    <NewDictionaryFooter
      start={
        <Button
          variant="default"
          onClick={() => {
            dispatch({ type: "go_to_step", step: "match" });
          }}
        >
          <Trans>Back</Trans>
        </Button>
      }
    >
      <Button
        onClick={() => {
          dispatch({ type: "go_to_step", step: "save" });
        }}
      >
        {nextLabel}
      </Button>
    </NewDictionaryFooter>
  );
}
