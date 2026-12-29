import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { MultiSelect, TextInput } from "@mantine/core";
import { DataVizFilters } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type {
  LocalFilter,
  LocalFilterValue,
} from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/useLocalFilterState";
import type { ReactNode } from "react";

type Props = {
  filter: LocalFilter;
  value: LocalFilterValue;
  onChange: (value: LocalFilterValue) => void;
};

/** Renders the input associated with one visualization-local filter. */
export function DataVizLocalFilterInput(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { filter, value, onChange } = props;
  const shared = { miw: 180, size: "xs" as const, label: filter.label };
  if (filter.mode === "contains") {
    return (
      <TextInput
        {...shared}
        placeholder={t`Contains…`}
        value={(value as string) ?? ""}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      />
    );
  }
  const selectShared = {
    ...shared,
    placeholder: t`All`,
    data: DataVizFilters.parseLocalFilterOptions(filter.optionsRaw),
    clearable: true,
    searchable: true,
  };
  if (filter.mode === "select_multi") {
    return (
      <MultiSelect
        {...selectShared}
        value={[...((value as readonly string[]) ?? [])]}
        onChange={onChange}
      />
    );
  }
  return (
    <Select
      {...selectShared}
      value={(value as string) ?? null}
      onChange={(selectedValue) => {
        onChange(selectedValue ?? undefined);
      }}
    />
  );
}
