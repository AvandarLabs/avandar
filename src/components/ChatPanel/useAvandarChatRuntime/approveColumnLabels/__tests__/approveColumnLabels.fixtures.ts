import { approveColumnLabels } from "@/components/ChatPanel/useAvandarChatRuntime/approveColumnLabels/approveColumnLabels";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ApproveColumnLabelsRequest } from "@/lib/agent/dataAgent/DataAgentHost";

/** Default workspace and user identity for approval tests. */
export const IDENTITY = {
  /** Workspace the approval runs in. */
  workspaceId: "workspace-1",
  /** User who approves the labels. */
  userId: "user-1",
};

/** A status column with its label list. */
export const STATUS = {
  /** Column name shown to the user. */
  columnName: "Estado",
  /** Labels offered for this column. */
  labels: ["Cerrada", "Recibida"],
};
/** A type column with its label list. */
export const TYPE = {
  /** Column name shown to the user. */
  columnName: "Tipo",
  /** Labels offered for this column. */
  labels: ["Consulta", "Queja", "Sugerencia"],
};

/** Requests approval with the default test user, dataset, and label lists. */
export function requestApproval(
  overrides: Partial<{
    request: Partial<ApproveColumnLabelsRequest>;
    userId: string | undefined;
    conversationId: string;
  }> = {},
): Promise<string[]> {
  return approveColumnLabels({
    workspaceId: IDENTITY.workspaceId as Workspace.Id,
    userId: "userId" in overrides ? overrides.userId : IDENTITY.userId,
    conversationId: overrides.conversationId ?? "chat-1",
    request: {
      datasetId: "requests",
      datasetName: "Solicitudes",
      lists: [STATUS, TYPE],
      ...overrides.request,
    },
  });
}
