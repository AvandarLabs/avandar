import { ColumnSharingStore } from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";

/** Default workspace and user identity for sharing tests. */
export const IDENTITY = {
  /** Workspace that owns the shared columns. */
  workspaceId: "ws-1",
  /** User who shares the columns. */
  userId: "user-1",
};

/** A shared column reference used across sharing tests. */
export const ESTADO = {
  /** Dataset that contains the column. */
  datasetId: "requests",
  /** Column name shared in the test. */
  columnName: "Estado",
};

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
