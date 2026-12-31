import { Combobox, Group, Text } from "@mantine/core";
import { useFieldValues } from "@/views/DataPageView/page/filters/useFieldValues/useFieldValues";
import type { FilterableField } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

/** Tells one field from another, for example as the value of its option. */
export function getFieldKey(field: Readonly<FilterableField>): string {
  return JSON.stringify(field.target);
}

/** One field, with a few of its values to recognize it by. */
export function FieldOption({
  field,
  data,
}: Readonly<{ field: FilterableField; data: GadgetDataSource }>): ReactNode {
  const { values } = useFieldValues({
    data,
    targets: [field.target],
    limit: 3,
  });
  return (
    <Combobox.Option value={getFieldKey(field)}>
      <Group gap="xs" wrap="nowrap">
        <Text span inherit dir="auto">
          {field.label}
        </Text>
        <Text span inherit truncate c="neutral.7" dir="auto">
          {values.join(", ")}
        </Text>
      </Group>
    </Combobox.Option>
  );
}
