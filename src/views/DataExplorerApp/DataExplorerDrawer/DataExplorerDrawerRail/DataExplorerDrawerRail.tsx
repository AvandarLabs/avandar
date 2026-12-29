import { matchLiteral } from "@avandar/utils";
import { Group } from "@mantine/core";
import { VizTypeSelect } from "@/components/VisualizationContainer/VizSettingsForm/VizTypeSelect/VizTypeSelect";
import { DrawerApproximationBadge } from "@/views/DataExplorerApp/DataExplorerDrawer/DataExplorerDrawerRail/DrawerApproximationBadge";
import { DrawerCollapseButton } from "@/views/DataExplorerApp/DataExplorerDrawer/DataExplorerDrawerRail/DrawerCollapseButton";
import { DrawerQueryModeControl } from "@/views/DataExplorerApp/DataExplorerDrawer/DataExplorerDrawerRail/DrawerQueryModeControl";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { DrawerTab } from "@/views/DataExplorerApp/DataExplorerDrawer/DataExplorerDrawer";
import type { QueryEditorMode } from "@/views/DataExplorerApp/DataExplorerDrawer/QueryTabPanel";
import type { ReactNode } from "react";

type Props = {
  activeTab: DrawerTab;
  isCollapsed: boolean;

  /** Id of the collapsible region the toggle reveals, for `aria-controls`. */
  regionId: string;

  queryEditorMode: QueryEditorMode;

  /** The active chart config, whose type the chart-type control shows. */
  vizConfig: AvaVizConfig.T;

  /**
   * Columns of the latest query result, which a picked plugin chart type
   * fills its required column settings from.
   */
  columns: readonly QueryResult.ColumnWithId[];

  /** False when the SQL has parts the manual form cannot represent. */
  isStructuredQueryInSync: boolean;

  onQueryEditorModeChange: (mode: QueryEditorMode) => void;

  /** Called with the picked built-in viz type or plugin chart config. */
  onVizTypeChange: (
    target: AvaVizConfig.BuiltInType | AvaVizConfig.Plugin,
  ) => void;
  onToggleCollapsed: () => void;
};

/**
 * The trailing half of the drawer's tab rail: the control scoped to the active
 * tab, plus the collapse toggle. Rendered through the shared `Tabs`
 * `listRightSection` slot so it shares the row with the tab list.
 *
 * While the drawer is shut there is no open tab, so the tab-scoped control
 * and the out-of-sync badge stay hidden. The badge reports on the query
 * itself, so it returns on either tab once the drawer opens.
 */
export function DataExplorerDrawerRail(props: Props): ReactNode {
  const { isCollapsed, isStructuredQueryInSync } = props;

  // Exhaustive, so a third drawer tab cannot silently inherit another tab's
  // control.
  const tabScopedControl = matchLiteral(props.activeTab, {
    query: () => {
      return (
        <DrawerQueryModeControl
          value={props.queryEditorMode}
          onChange={props.onQueryEditorModeChange}
        />
      );
    },
    visualizations: () => {
      return (
        <VizTypeSelect
          size="xs"
          withLabel={false}
          vizConfig={props.vizConfig}
          columns={props.columns}
          onChange={props.onVizTypeChange}
        />
      );
    },
  });

  return (
    <Group gap="xs" wrap="nowrap">
      {isCollapsed || isStructuredQueryInSync ? null : (
        <DrawerApproximationBadge />
      )}
      {isCollapsed ? null : tabScopedControl}
      <DrawerCollapseButton
        isCollapsed={isCollapsed}
        regionId={props.regionId}
        onToggleCollapsed={props.onToggleCollapsed}
      />
    </Group>
  );
}
