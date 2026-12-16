import { Callout } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Center, Loader, Stack, Text } from "@mantine/core";
import { ApplyCurrentStep } from "@/views/DataManagerApp/ApplyDictionariesView/ApplyCurrentStep";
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

/** The current step, or why it cannot show yet. */
export function ApplyStepBody(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { flow } = props;
  if (flow.hasReadFailed) {
    return (
      <Center flex={1} p="lg">
        <Callout
          maw={520}
          title={t`The columns could not be read`}
          message={t`Avandar could not read this dataset's columns to match them. Please try again later or reach out to support.`}
        />
      </Center>
    );
  }
  if (flow.isMatching || flow.state.dictionaryIds === undefined) {
    const datasetName = props.dataset.name;
    return (
      <Center flex={1} p="lg">
        <Stack align="center" gap="sm">
          <Loader size="sm" />
          <Text size="sm" c="dimmed">
            <Trans>Reading the columns of {datasetName} on this device</Trans>
          </Text>
        </Stack>
      </Center>
    );
  }
  return <ApplyCurrentStep {...props} />;
}
