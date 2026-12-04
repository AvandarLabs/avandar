import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Pill } from "@mantine/core";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogResultsHeader/DataCatalogResultsHeader.module.css";
import type { ActiveCatalogFilter } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogResultsHeader/DataCatalogResultsHeader";
import type { ReactNode } from "react";

type Props = {
  activeFilters: readonly ActiveCatalogFilter[];
  onClearAll: () => void;
};

/** Removable pills for active catalog filters plus a clear-all button. */
export function DataCatalogActiveFilterChips({
  activeFilters,
  onClearAll,
}: Props): ReactNode {
  const { t } = useLingui();
  if (activeFilters.length === 0) {
    return null;
  }

  return (
    <Group gap={6} className={css.dataCatalogResultsHeaderChips}>
      {activeFilters.map((activeFilter) => {
        return (
          <Pill
            key={activeFilter.key}
            withRemoveButton
            // Pill hides its remove button from assistive tech and the tab
            // order, since inside an input Backspace removes a pill. Here
            // the button is the only way to remove one.
            removeButtonProps={{
              "aria-label": t`Remove filter: ${activeFilter.label}`,
              "aria-hidden": false,
              tabIndex: 0,
            }}
            onRemove={activeFilter.onRemove}
          >
            {activeFilter.label}
          </Pill>
        );
      })}
      <Button variant="subtle" size="compact-xs" onClick={onClearAll}>
        <Trans>Clear all</Trans>
      </Button>
    </Group>
  );
}
