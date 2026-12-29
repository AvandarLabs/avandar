import { useLingui } from "@lingui/react/macro";
import { Checkbox } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  columnName: string;
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
};

/** Checkbox to keep original values alongside a converted column. */
export function KeepOriginalCheckbox(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const originalName = `${props.columnName}_original`;
  return (
    <Checkbox
      size="xs"
      label={t`Also keep the original values in a new column, ${originalName}`}
      checked={props.isChecked}
      onChange={(event) => {
        props.onChange(event.currentTarget.checked);
      }}
    />
  );
}
