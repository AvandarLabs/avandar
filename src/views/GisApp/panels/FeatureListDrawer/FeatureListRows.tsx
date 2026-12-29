import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { downloadRowsAsCsv } from "@/views/DataExplorerApp/downloadRowsAsCsv";
import { FeatureCountText } from "@/views/GisApp/panels/FeatureListDrawer/FeatureCountText";
import css from "@/views/GisApp/panels/FeatureListDrawer/FeatureListDrawer.module.css";
import { FeatureListTable } from "@/views/GisApp/panels/FeatureListDrawer/FeatureListTable";
import { makeCsvRowsFromFeatureList } from "@/views/GisApp/panels/FeatureListDrawer/makeCsvRowsFromFeatureList/makeCsvRowsFromFeatureList";
import type { MapLayerFeatureList } from "@/clients/maps/MapLayerFeatureList/MapLayerFeatureList.types";
import type { ReactNode } from "react";
import { prop } from "@avandar/utils";

type Props = {
  list: MapLayerFeatureList;
  onRowClick: (row: MapLayerFeatureList["rows"][number]) => void;
};

/**
 * Identifies a list's columns, so a table keyed by it resets its sort when a
 * column appears or disappears, for example a distance column once the layer
 * is filtered by a buffer.
 */
function _getColumnsKey(list: MapLayerFeatureList): string {
  return JSON.stringify(
    list.columns.map(prop("key")),
  );
}

/** The count, the CSV download, and the sortable table. */
export function FeatureListRows({
  list,
  onRowClick,
}: Readonly<Props>): ReactNode {
  const { i18n, t } = useLingui();
  return (
    <>
      <Group className={css.featureListToolbar} justify="space-between">
        <FeatureCountText count={list.totalCount} />
        <Button
          size="compact-sm"
          variant="light"
          color="neutral"
          leftSection={<IconDownload size={14} aria-hidden />}
          disabled={list.rows.length === 0}
          onClick={() => {
            downloadRowsAsCsv(makeCsvRowsFromFeatureList({ list, i18n }));
          }}
        >
          {t`Download CSV`}
        </Button>
      </Group>
      <FeatureListTable
        key={_getColumnsKey(list)}
        list={list}
        onRowClick={onRowClick}
      />
    </>
  );
}
