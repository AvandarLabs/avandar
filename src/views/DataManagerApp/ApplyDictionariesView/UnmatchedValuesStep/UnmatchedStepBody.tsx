import { Callout } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Center, Loader, Stack, Text } from "@mantine/core";
import { UnmatchedReadyBody } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/UnmatchedReadyBody";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ApplyLookups } from "@/views/DataManagerApp/ApplyDictionariesView/applyLookups";
import type { ApplyFlow } from "@/views/DataManagerApp/ApplyDictionariesView/useApplyFlow";
import type { ReactNode } from "react";

type Props = {
  columns: readonly DatasetColumn.T[];
  flow: ApplyFlow;
  lookups: ApplyLookups;
  canEditDictionaries: boolean;
};

/** Loading, failure, or resolved body of the Unmatched values step. */
export function UnmatchedStepBody(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { status } = props.flow.unmatched;
  if (status === "reading") {
    return (
      <Center p="xxl">
        <Stack align="center" gap="sm">
          <Loader size="sm" />
          <Text size="sm" c="dimmed">
            <Trans>Finding values that are not in the code lists</Trans>
          </Text>
        </Stack>
      </Center>
    );
  }
  if (status === "failed") {
    return (
      <Callout
        maw={560}
        title={t`The values could not be read`}
        message={t`Avandar could not read which values are missing from the code lists. You can go on: every value no pair matches is kept as it is.`}
      />
    );
  }
  return <UnmatchedReadyBody {...props} />;
}
