import { Trans } from "@lingui/react/macro";
import { IconTableShortcut } from "@tabler/icons-react";
import { AppSlateEmptyState } from "@/components/AppSlateEmptyState/AppSlateEmptyState";
import { AddDatasetsButton } from "@/views/DataManagerApp/CrosswalkView/ChooseDatasetsStep/AddDatasetsButton";
import type { ReactNode } from "react";

type Props = {
  onAdd: () => void;
  isAddDisabled: boolean;
};

/** What step 1 shows before any dataset is added. */
export function NoDatasetsYet(props: Readonly<Props>): ReactNode {
  return (
    <AppSlateEmptyState
      icon={<IconTableShortcut size={32} aria-hidden />}
      title={<Trans>Add the datasets to combine.</Trans>}
      message={
        <Trans>Datasets with the same columns are mapped once, together.</Trans>
      }
      action={
        <AddDatasetsButton
          onClick={props.onAdd}
          isDisabled={props.isAddDisabled}
        />
      }
    />
  );
}
