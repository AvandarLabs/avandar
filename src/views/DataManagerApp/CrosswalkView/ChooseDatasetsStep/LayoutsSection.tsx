import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import { AddDatasetsButton } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/AddDatasetsButton";
import { HiddenLayoutsNote } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/HiddenLayoutsNote";
import { LayoutsTable } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/LayoutsTable";
import { ReferenceLayoutSelect } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/ReferenceLayoutSelect";
import { UnseededHiddenReference } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/UnseededHiddenReference";
import type { CrosswalkContext } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { CrosswalkFlow } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkFlow/useCrosswalkFlow";
import type { ReactNode } from "react";

type Props = {
  draft: CrosswalkDraft.T;
  context: CrosswalkContext;
  dispatch: CrosswalkFlow["dispatch"];
  onAdd: () => void;
  isAddDisabled: boolean;
};

/** The Layouts section: the reference Select, then the layouts table. */
export function LayoutsSection(props: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  const { draft, context, dispatch } = props;
  const hiddenLayoutCount = draft.hiddenLayoutCount ?? 0;
  return (
    <AppViewSection
      title={t`Layouts`}
      meta={i18n.number(draft.layouts.length)}
      actions={
        <AddDatasetsButton
          onClick={props.onAdd}
          isDisabled={props.isAddDisabled}
        />
      }
    >
      <Stack gap="lg">
        {CrosswalkDraft.hasHiddenReference(draft) &&
        draft.columns.length === 0 ? (
          <UnseededHiddenReference />
        ) : null}
        {hiddenLayoutCount > 0 ? (
          <HiddenLayoutsNote hiddenLayoutCount={hiddenLayoutCount} />
        ) : null}
        <ReferenceLayoutSelect
          draft={draft}
          datasetsById={context.datasetsById}
          dispatch={dispatch}
        />
        <LayoutsTable
          draft={draft}
          datasetsById={context.datasetsById}
          onRemoveDataset={(datasetId) => {
            dispatch({ type: "dataset_removed", datasetId });
          }}
        />
      </Stack>
    </AppViewSection>
  );
}
