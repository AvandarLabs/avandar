import { createLocalCrudClient } from "@avandar/sync";
import { isDefined } from "@avandar/utils";
import { uuid } from "$/lib/uuid";
import { getLocalStore } from "@/clients/localRecords/getLocalStore";
import { ConsentAuditEntryParsers } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntryParsers";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type { ConsentAuditEntry } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntry";
import type { LocalCrud, LocalRecords, LocalStore } from "@avandar/sync";

const RETENTION_DAYS = 90;
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

/** Inputs used to record a browser-local consent decision. */
export type RecordConsentDecisionInput = {
  workspaceId: string;
  userId: string;
  threadId?: string;
  context: ConsentAuditEntry.T["context"];
  decision: ConsentAuditEntry.T["decision"];
  mode: ConsentAuditEntry.T["mode"];
  detectedPii: readonly string[];
  detectedBias: readonly string[];
  sourceColumn?: string;
  valueCount?: number;
  contentLengthChars?: number;
  isMedical: boolean;
  typedConfirmationCorrect?: boolean;
  ackTokenNonce?: string;
};

/** Filters for browser-local consent audit entries. */
export type ConsentLogQueryOptions = {
  workspaceId?: string;
  sinceTimestamp?: number;
  context?: ConsentAuditEntry.T["context"];
  decision?: ConsentAuditEntry.T["decision"];
};

function _buildConsentAuditEntry(
  input: RecordConsentDecisionInput,
): ConsentAuditEntry.T {
  const warningShown: ConsentAuditEntry.T["warningShown"] = [
    input.detectedPii.length > 0 ? ("pii" as const) : undefined,
    input.detectedBias.length > 0 ? ("bias" as const) : undefined,
    input.isMedical ? ("medical" as const) : undefined,
  ].filter(isDefined);

  return {
    id: uuid() as ConsentAuditEntry.Id,
    workspaceId: input.workspaceId,
    userId: input.userId,
    threadId: input.threadId ?? null,
    timestamp: Date.now(),
    decision: input.decision,
    context: input.context,
    mode: input.mode,
    detectedPii: [...input.detectedPii],
    detectedBias: [...input.detectedBias],
    sourceColumn: input.sourceColumn ?? null,
    valueCount: input.valueCount ?? 0,
    contentLengthChars: input.contentLengthChars ?? null,
    warningShown,
    warningDismissed: input.decision === "cancelled" ? warningShown : [],
    suggestionUsed:
      input.decision === "used_suggestion"
        ? true
        : warningShown.includes("bias")
          ? false
          : null,
    patternLocale: "en",
    detectorVersion: "1.0.0",
    medicalTierTriggeredBy: input.isMedical ? "column" : null,
    typedConfirmationCorrect: input.typedConfirmationCorrect ?? null,
    ackTokenNonce: input.ackTokenNonce ?? null,
  };
}

type ConsentLogQueries = {
  listConsentLog: (
    options?: ConsentLogQueryOptions,
  ) => Promise<ConsentAuditEntry.T[]>;
};

type ConsentLogMutations = {
  recordConsentDecision: (input: RecordConsentDecisionInput) => Promise<void>;
  clearConsentLog: () => Promise<void>;
};

function _createConsentLogQueries(
  records: LocalRecords<ConsentAuditEntry.Model>,
): ConsentLogQueries {
  return {
    /** Lists retained consent audit entries matching the supplied filters. */
    listConsentLog: async (
      options: ConsentLogQueryOptions = {},
    ): Promise<ConsentAuditEntry.T[]> => {
      const sinceTimestamp =
        options.sinceTimestamp ??
        Date.now() - RETENTION_DAYS * DAY_IN_MILLISECONDS;
      const rows = await records.list({
        workspace: options.workspaceId || undefined,
      });

      return rows
        .filter((row) => {
          return row.timestamp > sinceTimestamp;
        })
        .map((row) => {
          return ConsentAuditEntryParsers.fromDBReadToModelRead(row);
        })
        .filter((entry) => {
          return (
            (!options.context || entry.context === options.context) &&
            (!options.decision || entry.decision === options.decision)
          );
        })
        .sort((firstEntry, secondEntry) => {
          return secondEntry.timestamp - firstEntry.timestamp;
        });
    },
  };
}

function _createConsentLogMutations(
  records: LocalRecords<ConsentAuditEntry.Model>,
): ConsentLogMutations {
  return {
    recordConsentDecision: async (
      input: RecordConsentDecisionInput,
    ): Promise<void> => {
      try {
        const entry = _buildConsentAuditEntry(input);
        await records.write(
          ConsentAuditEntryParsers.fromModelInsertToDBInsert(entry),
        );
      } catch (error) {
        console.warn("[privacy] consent audit write failed:", error);
      }
    },

    /** Deletes the signed-in person's entries in every workspace. */
    clearConsentLog: async (): Promise<void> => {
      await records.clear();
    },
  };
}

/**
 * Creates the client of consent audit records over any local store, for
 * example one that a test opened for a chosen person.
 */
export function createConsentAuditEntryClient(
  store: LocalStore,
): LocalCrud<
  ConsentAuditEntry.Model,
  ConsentLogQueries,
  ConsentLogMutations
> {
  return createLocalCrudClient(
    {
      modelName: "ConsentAuditEntry",
      parsers: ConsentAuditEntryParsers,
      key: "id",
      personColumn: "userId",
      workspaceColumn: "workspaceId",
      queries: ({ records }) => {
        return _createConsentLogQueries(records);
      },
      mutations: ({ records }) => {
        return _createConsentLogMutations(records);
      },
    },
    store,
  );
}

/**
 * Hook-enabled client for the signed-in person's consent audit records, which
 * stay on this computer.
 */
export const ConsentAuditEntryClient = createUsableServiceClient(
  createConsentAuditEntryClient(getLocalStore()),
  {
    queryFns: ["listConsentLog"],
    mutationFns: ["recordConsentDecision", "clearConsentLog"],
  },
);
