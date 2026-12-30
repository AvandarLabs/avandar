import { ColumnSharingStore } from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";

export const IDENTITY = { workspaceId: "ws-1", userId: "user-1" };
export const ESTADO = { datasetId: "requests", columnName: "Estado" };

/** Records a sharing agreement for the default test user and dataset. */
export function shareTestColumns({
  columnNames,
  datasetId = "requests",
}: {
  columnNames: string[];
  datasetId?: string;
}): void {
  ColumnSharingStore.share(IDENTITY, {
    datasetId,
    datasetName: "Requests",
    columnNames,
  });
}
