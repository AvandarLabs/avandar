import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

/**
 * Asks the user, when the privacy check calls for it, whether data values
 * may reach a hosted model, and resolves true when they may. Use it as the
 * `approveValuesForModel` of an agent whose model runs on a server.
 * Stopping the run closes the prompt, which then counts as declined.
 * With no signed-in user, only a request with no values is approved.
 */
export async function approveValuesForHostedModel(
  options: Readonly<{
    request: Parameters<DataAgentHost["approveValuesForModel"]>[0];
    workspaceId: Workspace.Id;
    userId: string | undefined;
    /** Told when the privacy question opens, and when it closes. */
    onModalOpenChange?: (isOpen: boolean) => void;
  }>,
): Promise<boolean> {
  const { request, workspaceId, userId } = options;
  if (request.values.length === 0 || !userId) {
    return request.values.length === 0;
  }
  const consent = await decideIfDataCanCrossBoundary({
    values: [...request.values],
    text: `data_agent:${request.reason}:${request.values.join("\u001f")}`,
    context: "discovery_clarification",
    workspaceId,
    userId,
    signal: request.signal,
    onModalOpenChange: options.onModalOpenChange,
  });
  return consent.approved;
}
