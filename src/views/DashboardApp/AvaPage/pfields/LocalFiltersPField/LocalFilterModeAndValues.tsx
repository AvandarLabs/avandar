import { useLingui } from "@lingui/react/macro";
import { Select, TextInput } from "@mantine/core";
import type {
  LegacyLocalFilter,
  LocalFilter,
} from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { ReactNode } from "react";

type Props = {
  filter: LocalFilter | LegacyLocalFilter;
  onUpdate: (changes: Partial<LocalFilter | LegacyLocalFilter>) => void;
};

function useLocalFilterModeOptions(): Array<{
  value: LocalFilter["mode"];
  label: string;
}> {
  const { t } = useLingui();
  return [
    { value: "select_single" as const, label: t`Single-select` },
    { value: "select_multi" as const, label: t`Multi-select` },
    { value: "contains" as const, label: t`Text contains` },
  ];
}

/** Renders the mode, allowed options, and default value inputs for a filter. */
export function LocalFilterModeAndValues(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { filter, onUpdate } = props;
  const modeOptions = useLocalFilterModeOptions();

  return (
    <>
      <Select
        size="xs"
        allowDeselect={false}
        data={modeOptions}
        value={filter.mode}
        onChange={(mode) => {
          if (mode) {
            onUpdate({ mode: mode as LocalFilter["mode"] });
          }
        }}
      />
      {filter.mode !== "contains" ? (
        <TextInput
          size="xs"
          placeholder={t`Values, comma-separated`}
          value={filter.optionsRaw}
          onChange={(event) => {
            onUpdate({ optionsRaw: event.currentTarget.value });
          }}
        />
      ) : null}
      <TextInput
        size="xs"
        placeholder={
          filter.mode === "select_multi"
            ? t`Default values, comma-separated or JSON array`
            : t`Default value (optional)`
        }
        value={filter.defaultValue}
        onChange={(event) => {
          onUpdate({ defaultValue: event.currentTarget.value });
        }}
      />
    </>
  );
}
