import { prop } from "@avandar/utils";
import { ConsentAuditEntryClient } from "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient";
import { ColumnSharingStore } from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";
import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import { openColumnSharingPrompt } from "@/components/privacy/privacy-helpers/openColumnSharingPrompt/openColumnSharingPrompt";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ColumnLabelList } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";
import type { ApproveColumnLabelsRequest } from "@/lib/agent/dataAgent/DataAgentHost";

/** Who is asked, and the conversation a refusal belongs to. */
type SharingScope = Readonly<{
  workspaceId: Workspace.Id;
  userId: string;
  conversationId: string;
}>;

/** The lists the person has neither agreed to nor turned down yet. */
function _getUndecidedLists({
  scope,
  request,
}: {
  scope: SharingScope;
  request: Readonly<ApproveColumnLabelsRequest>;
}): ColumnLabelList[] {
  const { datasetId, lists } = request;
  const refusal = ColumnSharingStore.getRefusal(scope, scope.conversationId);
  const heldBack = refusal.heldBackColumns[datasetId] ?? [];
  return refusal.hasRefused
    ? []
    : lists.filter(({ columnName }) => {
        return (
          !heldBack.includes(columnName) &&
          !ColumnSharingStore.isShared(scope, { datasetId, columnName })
        );
      });
}

/** Notes lists that were not sent in the privacy log, without their labels. */
async function _logTurnedDownLists({
  scope,
  lists,
}: {
  scope: SharingScope;
  lists: readonly ColumnLabelList[];
}): Promise<void> {
  await Promise.all(
    lists.map((list) => {
      return ConsentAuditEntryClient.recordConsentDecision({
        workspaceId: scope.workspaceId,
        userId: scope.userId,
        context: "column_labels",
        decision: "cancelled",
        mode: "clean",
        detectedPii: [],
        detectedBias: [],
        sourceColumn: list.columnName,
        valueCount: list.labels.length,
        isMedical: false,
      });
    }),
  );
}

/** Asks about the undecided lists and remembers the answer. */
async function _askToShare({
  scope,
  request,
}: {
  scope: SharingScope;
  request: Readonly<ApproveColumnLabelsRequest>;
}): Promise<void> {
  const lists = _getUndecidedLists({ scope, request });
  if (lists.length === 0) {
    return;
  }
  const { datasetId, datasetName, signal } = request;
  const answer = await openColumnSharingPrompt({ datasetName, lists, signal });
  if (answer.kind === "stopped") {
    return;
  }
  const { conversationId } = scope;
  if (answer.kind === "refused") {
    ColumnSharingStore.refuse(scope, conversationId);
    await _logTurnedDownLists({ scope, lists });
    return;
  }
  // Only columns offered in this prompt can establish new agreements.
  const columnNames = lists.flatMap(({ columnName }) => {
    return answer.columnNames.includes(columnName) ? [columnName] : [];
  });
  const unticked = lists.filter((list) => {
    return !columnNames.includes(list.columnName);
  });
  if (columnNames.length > 0) {
    ColumnSharingStore.share(scope, { datasetId, datasetName, columnNames });
  }
  ColumnSharingStore.holdBack({
    identity: scope,
    conversationId,
    datasetId,
    columnNames: unticked.map(prop("columnName")),
  });
  await _logTurnedDownLists({ scope, lists: unticked });
}

/**
 * Returns the columns whose labels may be sent to a hosted model. Asks the
 * person about columns they have not decided on, once per dataset, and
 * remembers the answer in this browser. Every approved list then passes the
 * same privacy check as any other value, which logs the column and the
 * number of labels. With no signed-in user, nothing may be sent.
 *
 * Use it as the `approveColumnLabels` of an agent whose model runs on a
 * server.
 */
export async function approveColumnLabels(
  options: Readonly<{
    request: Readonly<ApproveColumnLabelsRequest>;
    workspaceId: Workspace.Id;
    userId: string | undefined;
    conversationId: string;
  }>,
): Promise<string[]> {
  const { request, workspaceId, userId, conversationId } = options;
  if (!userId) {
    return [];
  }
  const scope = { workspaceId, userId, conversationId };
  await _askToShare({ scope, request });
  request.signal?.throwIfAborted();
  const { datasetId, lists, signal } = request;
  const sharedLists = lists.filter(({ columnName }) => {
    return ColumnSharingStore.isShared(scope, { datasetId, columnName });
  });
  const decisions = await Promise.all(
    sharedLists.map(async ({ columnName, labels }) => {
      const decision = await decideIfDataCanCrossBoundary({
        values: labels,
        sourceColumn: columnName,
        context: "column_labels",
        workspaceId,
        userId,
        signal,
      });
      return decision.approved ? [columnName] : [];
    }),
  );
  signal?.throwIfAborted();
  return decisions.flat();
}
