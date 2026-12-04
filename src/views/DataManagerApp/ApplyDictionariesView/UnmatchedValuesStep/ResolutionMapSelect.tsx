import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import type { ValueResolution } from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { UnmatchedRow } from "@/views/DataManagerApp/ApplyDictionariesView/UnmatchedValuesStep/buildUnmatchedRows";
import type { ReactNode } from "react";

type Props = {
  row: UnmatchedRow;
  code: string;
  onResolve: (resolution: ValueResolution) => void;
};

/** Select for mapping an unmatched value to an existing target value. */
export function ResolutionMapSelect(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { value } = props.row.item;
  const options = props.row.codeList.pairs
    .filter((pair) => {
      return pair.label.trim() !== "";
    })
    .map((pair) => {
      return { value: pair.code, label: pair.label };
    });
  return (
    <Select
      size="xs"
      maw={280}
      aria-label={t`Target value to use for ${value}`}
      data={options}
      value={props.code}
      allowDeselect={false}
      onChange={(code) => {
        props.onResolve({ action: "map", code: code ?? "" });
      }}
    />
  );
}
