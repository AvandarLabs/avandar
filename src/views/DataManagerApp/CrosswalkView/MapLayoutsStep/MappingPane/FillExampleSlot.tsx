import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { FillExample } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/FillExample";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { MappingPaneFillProps } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane.types";
import type { ReactNode } from "react";

type Props = MappingPaneFillProps & {
  fill: CrosswalkMapping.Fill;
};

/** The example for a fill, read from the layout's first dataset. */
export function FillExampleSlot(props: Readonly<Props>): ReactNode {
  const workspace = useCurrentWorkspace();
  const { layout } = props;
  const datasetId = layout.datasetIds[0];
  if (!datasetId) {
    return null;
  }
  return (
    <FillExample
      workspaceId={workspace.id}
      datasetId={datasetId}
      datasetName={props.context.datasetsById.get(datasetId)?.name ?? ""}
      fill={props.fill}
      column={props.column}
      codesOutputAs={props.draft.codesOutputAs}
      columnNames={layout.columnNames}
      {...props.lookups}
    />
  );
}
