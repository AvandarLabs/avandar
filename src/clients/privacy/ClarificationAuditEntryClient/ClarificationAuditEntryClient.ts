import { createLocalCrudClient } from "@avandar/sync";
import { uuid } from "$/lib/uuid";
import { getLocalStore } from "@/clients/localRecords/getLocalStore";
import { ClarificationAuditEntryParsers } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntryParsers";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type { ChatClarifyRequest } from "$/types/chat.types";
import type { ClarificationAuditEntry } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntry";
import type { LocalCrud, LocalRecords, LocalStore } from "@avandar/sync";

type PendingClarification = {
  id: ClarificationAuditEntry.Id;
  askedAtMs: number;
};

const PENDING = new Map<ClarificationAuditEntry.Id, PendingClarification>();

function _responseShape(
  request: ChatClarifyRequest,
): ClarificationAuditEntry.T["responseShape"] {
  if (request.responseShape.kind === "free_text") {
    return "free_text";
  }
  if (request.responseShape.kind === "discovery") {
    return request.responseShape.multi ? "discovery_multi" : "discovery_single";
  }
  return request.responseShape.multi
    ? "fixed_options_multi"
    : "fixed_options_single";
}

type ClarificationRecords = LocalRecords<ClarificationAuditEntry.Model>;

async function _recordClarificationShown(options: {
  records: ClarificationRecords;
  workspaceId: string;
  threadId?: string;
  request: ChatClarifyRequest;
}): Promise<ClarificationAuditEntry.Id> {
  const id = uuid() as ClarificationAuditEntry.Id;
  const askedAtMs = Date.now();
  const optionsCount =
    options.request.responseShape.kind === "fixed_options"
      ? options.request.responseShape.options.length
      : null;
  PENDING.set(id, { id, askedAtMs });
  try {
    const entry: ClarificationAuditEntry.T = {
      id,
      workspaceId: options.workspaceId,
      userId: options.records.getPerson(),
      threadId: options.threadId ?? null,
      timestamp: askedAtMs,
      turnNumber: options.request.turnNumber,
      responseShape: _responseShape(options.request),
      questionLengthChars: options.request.question.length,
      rationaleProvided: Boolean(options.request.rationale),
      optionsCount,
      outcome: "answered",
      biasReprompts: 0,
      timeToAnswerMs: null,
      ledToSuccessfulSql: null,
      patternLocale: "en",
    };
    await options.records.write(
      ClarificationAuditEntryParsers.fromModelInsertToDBInsert(entry),
    );
  } catch (error) {
    console.warn("[privacy] clarification audit write failed:", error);
  }
  return id;
}

async function _recordClarificationOutcome(options: {
  records: ClarificationRecords;
  id: ClarificationAuditEntry.Id;
  outcome: ClarificationAuditEntry.T["outcome"];
}): Promise<void> {
  const pending = PENDING.get(options.id);
  PENDING.delete(options.id);
  try {
    const update: ClarificationAuditEntry.T<"Update"> = {
      outcome: options.outcome,
      timeToAnswerMs: pending ? Date.now() - pending.askedAtMs : null,
    };
    await options.records.update({
      id: options.id,
      data: ClarificationAuditEntryParsers.fromModelUpdateToDBUpdate(update),
    });
  } catch (error) {
    console.warn("[privacy] clarification audit outcome write failed:", error);
  }
}

type ClarificationLogQueries = {
  listClarificationLog: (
    workspaceId: string,
  ) => Promise<ClarificationAuditEntry.T[]>;
};

type ClarificationLogMutations = {
  recordShown: (options: {
    workspaceId: string;
    threadId?: string;
    request: ChatClarifyRequest;
  }) => Promise<ClarificationAuditEntry.Id>;
  recordOutcome: (options: {
    id: ClarificationAuditEntry.Id;
    outcome: ClarificationAuditEntry.T["outcome"];
  }) => Promise<void>;
};

/**
 * Creates the client of clarification audit records over any local store, for
 * example one that a test opened for a chosen person.
 */
export function createClarificationAuditEntryClient(
  store: LocalStore,
): LocalCrud<
  ClarificationAuditEntry.Model,
  ClarificationLogQueries,
  ClarificationLogMutations
> {
  return createLocalCrudClient(
    {
      modelName: "ClarificationAuditEntry",
      parsers: ClarificationAuditEntryParsers,
      key: "id",
      personColumn: "userId",
      workspaceColumn: "workspaceId",
      queries: ({ records }): ClarificationLogQueries => {
        return {
          /** Lists the entries of one workspace, newest first. */
          listClarificationLog: async (workspaceId) => {
            const rows = await records.list({ workspace: workspaceId });
            return rows
              .map((row) => {
                return ClarificationAuditEntryParsers.fromDBReadToModelRead(
                  row,
                );
              })
              .sort((firstEntry, secondEntry) => {
                return secondEntry.timestamp - firstEntry.timestamp;
              });
          },
        };
      },
      mutations: ({ records }): ClarificationLogMutations => {
        return {
          /** Records a question for the signed-in person. */
          recordShown: (options) => {
            return _recordClarificationShown({ records, ...options });
          },
          /**
           * Records how a question ended. Changes nothing when the entry is
           * not the signed-in person's.
           */
          recordOutcome: (options) => {
            return _recordClarificationOutcome({ records, ...options });
          },
        };
      },
    },
    store,
  );
}

/**
 * Hook-enabled client for the signed-in person's clarification audit records,
 * which stay on this computer.
 */
export const ClarificationAuditEntryClient = createUsableServiceClient(
  createClarificationAuditEntryClient(getLocalStore()),
  {
    queryFns: ["listClarificationLog"],
    mutationFns: ["recordShown", "recordOutcome"],
  },
);
