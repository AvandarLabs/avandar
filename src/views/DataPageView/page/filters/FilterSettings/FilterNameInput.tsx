import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import { useState } from "react";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

/** A filter's name. A name left blank is not saved. */
export function FilterNameInput({
  filter,
  onChange,
}: Readonly<{
  filter: DataPageDocument.Filter;
  onChange: (filter: DataPageDocument.Filter) => void;
}>): ReactNode {
  const { t } = useLingui();
  const [name, setName] = useState(filter.label);
  const [shownLabel, setShownLabel] = useState(filter.label);
  // A name changed from outside, for example by an undo, replaces what is here.
  if (filter.label !== shownLabel) {
    setShownLabel(filter.label);
    setName(filter.label);
  }
  return (
    <TextInput
      dir="auto"
      label={t`Name`}
      value={name}
      onChange={(event) => {
        const label = event.currentTarget.value;
        setName(label);
        if (label.trim()) {
          onChange({ ...filter, label });
        }
      }}
      onBlur={() => {
        setName(filter.label);
      }}
    />
  );
}
