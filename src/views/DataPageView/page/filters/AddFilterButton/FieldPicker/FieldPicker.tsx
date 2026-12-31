import { Trans } from "@lingui/react/macro";
import { Combobox, Stack, Text, useCombobox } from "@mantine/core";
import { useState } from "react";
import { FieldOptions } from "./FieldOptions";
import { FieldSearchInput } from "./FieldSearchInput";
import { getFieldKey } from "./getFieldKey";
import { usePageFields } from "./usePageFields";
import type { GadgetSources } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { DataPageFilters } from "@/models/DataPage/filters/DataPageFilters/DataPageFilters";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

/** Above this many fields, the list gets a search box. */
const FIELDS_WITHOUT_SEARCH = 8;

type Props = {
  /** What the list of fields is for. */
  heading: string;
  data: GadgetDataSource;
  /** Lists a dataset once for each block that reads it. */
  sources: GadgetSources;
  onPick: (field: DataPageFilters.Field) => void;
};

/** The first step of adding a filter: which field to filter the page by. */
export function FieldPicker({
  heading,
  data,
  sources,
  onPick,
}: Readonly<Props>): ReactNode {
  const [search, setSearch] = useState("");
  const combobox = useCombobox({ opened: true });
  const { fields, names } = usePageFields(sources);
  const needle = search.toLowerCase();
  const found = fields.filter((field) => {
    return field.label.toLowerCase().includes(needle);
  });
  const pick = (key: string) => {
    const field = fields.find((candidate) => {
      return getFieldKey(candidate) === key;
    });
    if (field) {
      onPick(field);
    }
  };

  return (
    <Combobox store={combobox} onOptionSubmit={pick}>
      <Stack gap="xs">
        <Text size="sm" fw={500}>
          {heading}
        </Text>
        <FieldSearchInput
          hasSearch={fields.length > FIELDS_WITHOUT_SEARCH}
          search={search}
          onSearch={setSearch}
          combobox={combobox}
        />
        <FieldOptions fields={found} names={names} data={data} />
        {fields.length > 0 && found.length === 0 ? (
          <Text size="sm" c="neutral.7">
            <Trans>No fields found.</Trans>
          </Text>
        ) : null}
      </Stack>
    </Combobox>
  );
}
