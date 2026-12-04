import { Model } from "@avandar/models";
import { useEffect, useMemo } from "react";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import { useQueryColumnsForDataSource } from "@/views/DataExplorerApp/useQueryColumnsForDataSource";
import { ManualQueryFormView } from "./ManualQueryFormView/ManualQueryFormView";
import type { ManualQueryFormHandlers } from "./ManualQueryForm";
import type { SettingsColumnsLayout } from "@/components/SettingsColumns/SettingsColumns";
import type { ReactNode } from "react";

type Props = { withinPortal: boolean; layout: SettingsColumnsLayout };

type DataExplorerDispatch = ReturnType<
  typeof DataExplorerStateManager.useContext
>[1];

function _createManualQueryHandlers(
  dispatch: DataExplorerDispatch,
): ManualQueryFormHandlers {
  return {
    onSetDataSource: (dataSource, options) => {
      dispatch.setDataSource({ dataSource, options });
    },
    onSetColumns: dispatch.setColumns,
    onSetColumnAggregation: dispatch.setColumnAggregation,
    onSetOrderByColumn: dispatch.setOrderByColumn,
    onSetOrderByDirection: dispatch.setOrderByDirection,
    onSetLimit: dispatch.setLimit,
    onSetFilters: ({ filters }) => {
      dispatch.setFilters(filters);
    },
  };
}

/**
 * Renders the manual query form on the Data Explorer's own state: it reads
 * the query from `DataExplorerStateManager`, keeps the selected source's
 * columns there as `sourceCatalog`, and dispatches every edit there.
 * Rendered only by `ManualQueryForm`, when it is given no `query`.
 */
export function DataExplorerManualQueryForm({
  withinPortal,
  layout,
}: Props): ReactNode {
  const [{ query, isStructuredQueryInSync, sourceCatalog }, dispatch] =
    DataExplorerStateManager.useContext();
  const sourceKey = useMemo(() => {
    return query.dataSource ? Model.getTypedId(query.dataSource) : undefined;
  }, [query.dataSource]);
  const loaded = useQueryColumnsForDataSource(sourceKey);
  useEffect(
    function synchronizeSourceCatalog() {
      dispatch.setSourceColumns({
        sourceKey,
        status: loaded.isReady ? "ready" : "loading",
        columns: loaded.columns,
      });
    },
    [dispatch, sourceKey, loaded.columns, loaded.isReady],
  );

  return (
    <ManualQueryFormView
      query={query}
      sourceCatalog={
        sourceCatalog ?? { sourceKey, status: "loading", columns: [] }
      }
      isStructuredQueryInSync={isStructuredQueryInSync}
      handlers={_createManualQueryHandlers(dispatch)}
      withinPortal={withinPortal}
      layout={layout}
    />
  );
}
