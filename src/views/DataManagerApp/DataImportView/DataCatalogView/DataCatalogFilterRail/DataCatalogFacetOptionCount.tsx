import { useLingui } from "@lingui/react/macro";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogFilterRail/DataCatalogFilterRail.module.css";
import type { ReactNode } from "react";

type Props = {
  count: number | undefined;
  isCountLoading: boolean;
};

/** Count indicator or loading placeholder on the trailing edge of an option. */
export function DataCatalogFacetOptionCount({
  count,
  isCountLoading,
}: Props): ReactNode {
  const { t } = useLingui();
  if (isCountLoading) {
    return (
      <span
        className={css.dataCatalogFilterRailCountLoading}
        data-testid="facet-option-count-loading"
        role="status"
        aria-label={t`Loading count`}
      />
    );
  }
  if (count === undefined) {
    return null;
  }
  return <span className={css.dataCatalogFilterRailOptionCount}>{count}</span>;
}
