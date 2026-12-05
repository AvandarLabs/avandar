import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { AddDatasetsButton } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/AddDatasetsButton";
import { LayoutsTable } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/LayoutsTable";
import { ReferenceLayoutSelect } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/ReferenceLayoutSelect";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { CrosswalkContext } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { CrosswalkFlow } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkFlow/useCrosswalkFlow";
import type { ReactNode } from "react";

type Props = {
  draft: CrosswalkDraft.T;
  context: CrosswalkContext;
  dispatch: CrosswalkFlow["dispatch"];
  onAdd: () => void;
};

/** The Layouts section: the reference Select, then the layouts table. */
export function LayoutsSection(props: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  const { draft, context, dispatch } = props;
  return (
    <AppViewSection
      title={t`Layouts`}
      meta={i18n.number(draft.layouts.length)}
      actions={<AddDatasetsButton onClick={props.onAdd} />}
    >
      <Stack gap="lg">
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
