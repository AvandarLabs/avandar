import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import type { ValueResolution } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { AddedCodeConflict } from "@/views/DataManagerApp/ApplyDictionariesView/applyInputs/applyInputs";
import type { UnmatchedRow } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/buildUnmatchedRows";
import type { ReactNode } from "react";

type Props = {
  row: UnmatchedRow;
  text: string;
  conflict: AddedCodeConflict | undefined;
  onResolve: (resolution: ValueResolution) => void;
};

/** Text input for adding an unmatched value as a new pair in the code list. */
export function ResolutionAddInput(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { value } = props.row.item;
  const isTargetValue = props.row.pick.direction === "decode";
  const conflictCode = props.conflict?.code;
  return (
    <TextInput
      error={
        conflictCode === undefined
          ? undefined
          : t`The source value ${conflictCode} is added twice to this list.`
      }
      size="xs"
      maw={280}
      aria-label={
        isTargetValue
          ? t`Target value for ${value}`
          : t`Source value for ${value}`
      }
      placeholder={isTargetValue ? t`Target value` : t`Source value`}
      value={props.text}
      onChange={(event) => {
        props.onResolve({ action: "add", text: event.currentTarget.value });
      }}
    />
  );
}
