import { useLingui } from "@lingui/react/macro";
import { DateRangeFilterInput } from "@/views/DashboardApp/DashboardShareModal/PublishSliceRowFilter/DateRangeFilterInput";
import { EnumFilterInput } from "@/views/DashboardApp/DashboardShareModal/PublishSliceRowFilter/EnumFilterInput";
import { NumberRangeFilterInput } from "@/views/DashboardApp/DashboardShareModal/PublishSliceRowFilter/NumberRangeFilterInput";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { ReactNode } from "react";

type Props = {
  rowFilter: PublishSliceConfig.RowFilter;
  onChange: (rowFilter: PublishSliceConfig.RowFilter) => void;
};

/** Renders the operand input matching a publication row filter's kind. */
export function PublishSliceRowFilterInput({
  rowFilter,
  onChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  if (rowFilter.kind === "enum") {
    return (
      <EnumFilterInput
        rowFilter={rowFilter}
        valuesPlaceholder={t`Enter values; press Enter after each`}
        onChange={onChange}
      />
    );
  }
  if (rowFilter.kind === "range_number") {
    return (
      <NumberRangeFilterInput
        rowFilter={rowFilter}
        minPlaceholder={t`Min`}
        maxPlaceholder={t`Max`}
        onChange={onChange}
      />
    );
  }
  return (
    <DateRangeFilterInput
      rowFilter={rowFilter}
      startPlaceholder={t`Start (e.g. 2024-01-01)`}
      endPlaceholder={t`End (e.g. 2024-12-31)`}
      onChange={onChange}
    />
  );
}
