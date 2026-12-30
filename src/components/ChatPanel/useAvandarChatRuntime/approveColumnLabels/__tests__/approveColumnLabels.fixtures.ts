import { approveColumnLabels } from "@/components/ChatPanel/useAvandarChatRuntime/approveColumnLabels/approveColumnLabels";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ApproveColumnLabelsRequest } from "@/lib/agent/dataAgent/DataAgentHost";

export const IDENTITY = { workspaceId: "workspace-1", userId: "user-1" };

export const STATUS = { columnName: "Estado", labels: ["Cerrada", "Recibida"] };
export const TYPE = {
  columnName: "Tipo",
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
