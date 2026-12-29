import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import {
  buildGeneratedSqlAssumptionAckText,
  reviewGeneratedSqlAssumptions,
} from "@/components/privacy/privacy-helpers/generatedSqlAssumptions/generatedSqlAssumptions";
import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import type { ChatClientMessage } from "$/models/chat/ChatClientMessage/ChatClientMessage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

type ApproveSqlAssumptionsOptions = {
  sql: string;
  apiMessages: readonly ChatClientMessage.T[];
  currentUser: User.T | undefined;
  workspaceId: Workspace.Id;
  signal?: AbortSignal;
  isGenerationStale: () => boolean;
  /** Told when the approval question opens, and when it closes. */
  onModalOpenChange?: (isOpen: boolean) => void;
};

/**
 * Whether the values a generated query assumed may be used, asking the user
 * to approve them when needed. False when they decline or the turn was
 * stopped. Called by `applyChatModelTurnResponse` before it applies SQL.
 */
export async function approveGeneratedSqlAssumptions(
  options: Readonly<ApproveSqlAssumptionsOptions>,
): Promise<boolean> {
  if (options.signal?.aborted || options.isGenerationStale()) {
    return false;
  }
  const assumptionReview = reviewGeneratedSqlAssumptions({
    sql: options.sql,
    messages: options.apiMessages,
  });
  if (!assumptionReview.needsApproval) {
    return true;
  }
  if (!options.currentUser) {
    return false;
  }
  const consent = await runUntilAborted({
    signal: options.signal,
    operation: () => {
      return decideIfDataCanCrossBoundary({
        values: assumptionReview.unapprovedValues,
        text: buildGeneratedSqlAssumptionAckText(
          assumptionReview.unapprovedValues,
        ),
        context: "generated_sql_assumptions",
        workspaceId: options.workspaceId,
        userId: options.currentUser!.id,
        explicitConsentRequired: assumptionReview.assumptionCapReached,
        signal: options.signal,
        onModalOpenChange: options.onModalOpenChange,
      });
    },
  });
  return consent.approved;
}
