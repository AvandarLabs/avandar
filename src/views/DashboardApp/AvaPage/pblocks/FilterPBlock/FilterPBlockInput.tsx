import { useLingui } from "@lingui/react/macro";
import { MultiSelect, Select, TextInput } from "@mantine/core";
import type { FilterPBlockMode } from "./FilterPBlock";
import type { ReactNode } from "react";

type Props = {
  mode: FilterPBlockMode;
  options: readonly string[];
  value: unknown;
  onSelectMulti: (value: string[]) => void;
  onContainsChange: (value: string) => void;
  onSelectSingle: (value: string | null) => void;
};

/** Renders the interactive select or text input for a dashboard filter. */
export function FilterPBlockInput({
  mode,
  options,
  value,
  onSelectMulti,
  onContainsChange,
  onSelectSingle,
}: Props): ReactNode {
  const { t } = useLingui();
  if (mode === "select_multi") {
    return (
      <MultiSelect
        placeholder={t`All`}
        data={options}
        clearable
        searchable
        value={[...((value as readonly string[]) ?? [])]}
        onChange={onSelectMulti}
      />
    );
  }
  if (mode === "contains") {
    return (
      <TextInput
        placeholder={t`Contains…`}
        value={(value as string) ?? ""}
        onChange={(event) => {
          onContainsChange(event.currentTarget.value);
        }}
      />
    );
  }
  return (
    <Select
      placeholder={t`All`}
      data={options}
      clearable
      searchable
      value={(value as string) ?? null}
      onChange={onSelectSingle}
    />
  );
}
