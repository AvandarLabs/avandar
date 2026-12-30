import { TagsInput } from "@mantine/core";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { ReactNode } from "react";

type Props = {
  rowFilter: Extract<PublishSliceConfig.RowFilter, { kind: "enum" }>;
  valuesPlaceholder: string;
  onChange: (rowFilter: PublishSliceConfig.RowFilter) => void;
};

/** Operand editor for an `enum` row filter: the allowed values. */
export function EnumFilterInput({
  rowFilter,
  valuesPlaceholder,
  onChange,
}: Readonly<Props>): ReactNode {
  return (
    <TagsInput
      placeholder={valuesPlaceholder}
      value={[...rowFilter.values]}
      onChange={(values) => {
        onChange({ ...rowFilter, values });
      }}
    />
  );
}
