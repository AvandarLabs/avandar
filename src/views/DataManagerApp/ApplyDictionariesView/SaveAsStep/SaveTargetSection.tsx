import { Trans, useLingui } from "@lingui/react/macro";
import { Center, Loader, Text } from "@mantine/core";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { SaveTargetCards } from "@/views/DataManagerApp/ApplyDictionariesView/SaveAsStep/SaveTargetCards";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ApplyFlow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  flow: ApplyFlow;
  linkedDatasetName: string;
};

/** A loader until the targets are known, then the cards or the update. */
export function SaveTargetSection(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { dataset, flow } = props;
  const { targets } = flow;
  if (!targets) {
    return (
      <Center role="status" aria-label={t`Loading save options`} py="lg">
        <Loader size="sm" />
      </Center>
    );
  }
  if (targets.isLinkedDataset) {
    const datasetName = dataset.name;
    return (
      <AppViewSection title={t`Update ${datasetName}`}>
        <Text size="sm" maw="72ch">
          <Trans>
            Its conversions follow the dictionaries, so later edits to them show
            up here right away.
          </Trans>
        </Text>
      </AppViewSection>
    );
  }
  return (
    <SaveTargetCards
      dataset={dataset}
      targets={targets}
      state={flow.state}
      linkedDatasetName={props.linkedDatasetName}
      dispatch={flow.dispatch}
    />
  );
}
