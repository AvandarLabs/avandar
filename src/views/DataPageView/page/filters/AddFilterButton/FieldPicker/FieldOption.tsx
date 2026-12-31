import { Combobox, Group, Text } from "@mantine/core";
import { useFieldValues } from "@/views/DataPageView/page/filters/useFieldValues/useFieldValues";
import css from "./FieldOption.module.css";
import { getFieldKey } from "./getFieldKey";
import type { DataPageFilters } from "@/models/DataPage/filters/DataPageFilters/DataPageFilters";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

/** One field, with a few of its values to recognize it by. */
export function FieldOption({
  field,
  data,
}: Readonly<{
  field: DataPageFilters.Field;
  data: GadgetDataSource;
}>): ReactNode {
  const { values } = useFieldValues({
    data,
    targets: [field.target],
    limit: 3,
  });
  return (
    <Combobox.Option value={getFieldKey(field)}>
      <Group gap="xs" wrap="nowrap">
        <Text span inherit className={css.fieldOptionName} dir="auto">
          {field.label}
        </Text>
        <Text
          span
          inherit
          truncate
          className={css.fieldOptionExamples}
          c="neutral.7"
          dir="auto"
        >
          {values.join(", ")}
        </Text>
      </Group>
    </Combobox.Option>
  );
}
