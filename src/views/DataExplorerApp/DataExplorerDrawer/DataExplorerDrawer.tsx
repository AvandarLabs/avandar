import { Tabs } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { CanvasDrawer } from "@/components/CanvasDrawer/CanvasDrawer";
import css from "@/views/DataExplorerApp/DataExplorerDrawer/DataExplorerDrawer.module.css";
import { DataExplorerDrawerRail } from "@/views/DataExplorerApp/DataExplorerDrawer/DataExplorerDrawerRail/DataExplorerDrawerRail";
import { DataExplorerDrawerVizPanel } from "@/views/DataExplorerApp/DataExplorerDrawer/DataExplorerDrawerVizPanel";
import { DrawerVizTabLabel } from "@/views/DataExplorerApp/DataExplorerDrawer/DrawerVizTabLabel";
import { QueryTabPanel } from "@/views/DataExplorerApp/DataExplorerDrawer/QueryTabPanel";
import { useDrawerDisclosure } from "@/views/DataExplorerApp/DataExplorerDrawer/useDrawerDisclosure";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { QueryEditorMode } from "@/views/DataExplorerApp/DataExplorerDrawer/QueryTabPanel";
import type { DrawerDisclosure } from "@/views/DataExplorerApp/DataExplorerDrawer/useDrawerDisclosure";
import type { UnknownDataFrame } from "@avandar/utils";
import type { ComponentProps, ReactNode, RefObject } from "react";

/** The drawer's two sections. */
export type DrawerTab = "query" | "visualizations";

const DRAWER_TAB_IDS = ["query", "visualizations"] as const;

/** Ties the chevron's `aria-expanded` to the region it reveals. */
const DRAWER_REGION_ID = "data-explorer-drawer-region";

type Props = {
  /** Columns of the current query result, used by the chart settings. */
  columns: readonly QueryResult.ColumnWithId[];

  /** Rows of the current query result, used by per-slice color controls. */
  data: UnknownDataFrame;

  /**
   * The column the canvas splits the chart by, drawing one series per value,
   * so the chart settings can say so. Undefined when nothing is split.
   */
  splitColumnName: string | undefined;

  /**
   * The chart area the drawer is docked beneath. Its height plus the drawer's
   * own is the region the two share, which is what caps the drag.
   */
  chartRef: RefObject<HTMLElement | null>;

  /**
   * Optional shared disclosure controller when a parent (such as
   * `DataExplorerApp`) needs to open a specific tab programmatically.
   */
  disclosure?: DrawerDisclosure;
};

type DataExplorerDrawerState = {
  disclosure: DrawerDisclosure;
  queryEditorMode: QueryEditorMode;
  railProps: ComponentProps<typeof DataExplorerDrawerRail>;
  vizPanelProps: ComponentProps<typeof DataExplorerDrawerVizPanel>;
};

function useDataExplorerDrawerState(props: Props): DataExplorerDrawerState {
  const [{ vizConfig, isStructuredQueryInSync }, dispatch] =
    DataExplorerStateManager.useContext();
  const localDisclosure = useDrawerDisclosure();
  const disclosure = props.disclosure ?? localDisclosure;
  const [queryEditorMode, setQueryEditorMode] =
    useState<QueryEditorMode>("manual");
  const railProps: ComponentProps<typeof DataExplorerDrawerRail> = {
    activeTab: disclosure.activeTab,
    isCollapsed: disclosure.isCollapsed,
    regionId: DRAWER_REGION_ID,
    queryEditorMode,
    vizConfig,
    columns: props.columns,
    isStructuredQueryInSync,
    onQueryEditorModeChange: setQueryEditorMode,
    onVizTypeChange: dispatch.setActiveVizType,
    onToggleCollapsed: disclosure.onToggleCollapsed,
  };
  const vizPanelProps: ComponentProps<typeof DataExplorerDrawerVizPanel> = {
    columns: props.columns,
    data: props.data,
    vizConfig,
    splitColumnName: props.splitColumnName,
    onVizConfigChange: dispatch.setVizConfig,
  };
  return { disclosure, queryEditorMode, railProps, vizPanelProps };
}

/**
 * Collapsible drawer docked to the bottom of the Data Explorer canvas, holding
 * the query editor and the chart settings as two tabs.
 *
 * Opens shut, so the chart has the whole canvas until the user asks for the
 * controls. The tab labels stay visible while shut and are a second way in
 * alongside the chevron; `useDrawerDisclosure` owns which one lands on which
 * tab.
 */
export function DataExplorerDrawer(props: Props): ReactNode {
  const { t } = useLingui();
  const state = useDataExplorerDrawerState(props);
  const { disclosure } = state;

  return (
    <CanvasDrawer
      opened={!disclosure.isCollapsed}
      canvasRef={props.chartRef}
      keepChrome
    >
      <CanvasDrawer.ResizeHandle />
      <Tabs
        size="sm"
        keepMounted={false}
        tabIds={DRAWER_TAB_IDS}
        value={disclosure.activeTab}
        onTabChange={disclosure.onTabChange}
        withActiveIndicator={!disclosure.isCollapsed}
        classNames={{ list: css.drawerRail }}
        listRightSection={<DataExplorerDrawerRail {...state.railProps} />}
        renderTabHeader={{
          query: t`Query`,
          visualizations: <DrawerVizTabLabel />,
        }}
        wrapPanels={(panels) => {
          return (
            <CanvasDrawer.Body regionId={DRAWER_REGION_ID}>
              {disclosure.hasOpened ? panels : null}
            </CanvasDrawer.Body>
          );
        }}
        renderTabPanel={{
          query: () => {
            return <QueryTabPanel mode={state.queryEditorMode} />;
          },
          visualizations: () => {
            return <DataExplorerDrawerVizPanel {...state.vizPanelProps} />;
          },
        }}
      />
    </CanvasDrawer>
  );
}
