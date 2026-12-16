import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import css from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail.module.css";
import type { ReactNode } from "react";

/** Prompt shown in the detail pane before any catalog listing is selected. */
export function DataCatalogListingDetailIdle(): ReactNode {
  return (
    <div className={css.dataCatalogListingDetailIdle}>
      <Text c="dimmed" ta="center" size="sm" maw="34ch">
        <Trans>
          Select a dataset to see its columns, where it comes from, and how
          recently it changed.
        </Trans>
      </Text>
    </div>
  );
}
