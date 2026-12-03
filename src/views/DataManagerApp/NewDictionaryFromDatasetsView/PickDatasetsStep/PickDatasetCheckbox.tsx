import { useLingui } from "@lingui/react/macro";
import { Checkbox } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  datasetName: string;
  isChecked: boolean;
  isDisabled: boolean;
  noteId: string | undefined;
  onToggle: () => void;
};

/** The row's checkbox, described by the name's note when there is one. */
export function PickDatasetCheckbox(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { datasetName } = props;
  return (
    <Checkbox
      aria-label={t`Pick ${datasetName}`}
      aria-describedby={props.noteId}
      checked={props.isChecked}
      disabled={props.isDisabled}
      onClick={(event) => {
        event.stopPropagation();
      }}
      onChange={props.onToggle}
    />
  );
}
