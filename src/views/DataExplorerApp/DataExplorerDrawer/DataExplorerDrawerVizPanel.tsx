import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { VizTabPanel } from "@/views/DataExplorerApp/DataExplorerDrawer/VizTabPanel/VizTabPanel";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { UnknownDataFrame } from "@avandar/utils";
import type { ReactNode } from "react";

type Props = {
  columns: readonly QueryResult.ColumnWithId[];
  data: UnknownDataFrame;
  vizConfig: AvaVizConfig.T;
  splitColumnName: string | undefined;
  onVizConfigChange: (vizConfig: AvaVizConfig.T) => void;
};

/** Wraps the drawer's Visualizations tab panel with its onboarding anchor. */
export function DataExplorerDrawerVizPanel(props: Props): ReactNode {
  return (
    <div {...NuxAnchors.props(NuxAnchors.ids.explorerVizPanel)}>
      <VizTabPanel {...props} />
    </div>
  );
}
