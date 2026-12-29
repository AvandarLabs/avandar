import { matchLiteral } from "@avandar/utils";
import { ManualQueryFormColumnsLayout } from "./ManualQueryFormColumnsLayout";
import { ManualQueryFormStackedLayout } from "./ManualQueryFormStackedLayout";
import type { SettingsColumnsLayout } from "@/components/SettingsColumns/SettingsColumns";
import type { ReactNode } from "react";

type Props = {
  layout: SettingsColumnsLayout;
  hasQueryColumns: boolean;
  overwriteAlert: ReactNode;
  sourceFields: ReactNode;
  aggregationFields: ReactNode;
  filterFields: ReactNode;
  sortFields: ReactNode;
  limitFields: ReactNode;
};

/**
 * Places the manual query form's field groups in the `columns` or `stacked`
 * settings layout, showing the aggregations group only once the query
 * selects a column. Rendered only by `ManualQueryFormView`, which builds
 * each group.
 */
export function ManualQueryFormLayout({
  layout,
  ...slotProps
}: Readonly<Props>): ReactNode {
  return matchLiteral(layout, {
    columns: () => {
      return <ManualQueryFormColumnsLayout {...slotProps} />;
    },
    stacked: () => {
      return <ManualQueryFormStackedLayout {...slotProps} />;
    },
  });
}
