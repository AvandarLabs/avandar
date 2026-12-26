import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, TextInput } from "@mantine/core";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { CodesOutputControl } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CodesOutputControl";
import { SourceColumnCheckbox } from "@/views/DataManagerApp/CrosswalkView/CombineStep/SourceColumnCheckbox";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type {
  CrosswalkAction,
  CrosswalkContext,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { Dispatch, ReactNode } from "react";

type Props = {
  draft: CrosswalkDraft.T;
  datasetName: string;
  onDatasetNameChange: (datasetName: string) => void;
  context: CrosswalkContext;
  dispatch: Dispatch<CrosswalkAction>;
};

/**
 * The combined dataset's own settings: its name, whether it gets a
 * source_dataset column, and, when a column is governed, whether columns
 * with a dictionary come out as target values or source values. The two
 * settings change the draft. The name is saved with the dataset.
 */
export function CombineSettings(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <AppViewSection title={<Trans>Combined dataset</Trans>}>
      <Stack gap="md" maw="40rem">
        <TextInput
          label={t`Name`}
          value={props.datasetName}
          error={props.datasetName.trim() === "" ? t`Enter a name.` : undefined}
          onChange={(event) => {
            props.onDatasetNameChange(event.currentTarget.value);
          }}
        />
        <SourceColumnCheckbox
          draft={props.draft}
          context={props.context}
          dispatch={props.dispatch}
        />
        <CodesOutputControl
          draft={props.draft}
          context={props.context}
          dispatch={props.dispatch}
        />
      </Stack>
    </AppViewSection>
  );
}
