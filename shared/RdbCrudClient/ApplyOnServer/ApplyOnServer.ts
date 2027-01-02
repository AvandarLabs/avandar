import { MAX_CHANGES_PER_OPERATION } from "@avandar/sync";
import {
  noop,
  promiseMapSequential,
  propNotEq,
  sleep,
  splitIntoChunks,
} from "@avandar/utils";
import { z } from "zod";
import { SyncApplyError } from "$/RdbCrudClient/SyncApplyError.ts";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types.ts";
import type { Json } from "$/types/database.types.ts";
import type {
  SyncBindErrorCode,
  SyncChange,
  SyncRow,
  WebSaveRequest,
  WebSaveSender,
} from "@avandar/sync";

/** The request format that this page sends and the server checks. */
const CONTRACT_VERSION = 1;

/** Postgres gives this code when a save met another one of the same record. */
const SERIALIZATION_FAILURE_CODE = "40001";

/** The longest wait before each repeat. Waits are random, so two saves part. */
const RETRY_WAIT_LIMITS_MS = [100, 200, 400, 800] as const;

/** Refusals that an old page gets after the tables of the server changed. */
const OLD_PAGE_REASONS: ReadonlySet<string> = new Set([
  "unsupported_table",
  "unknown_field",
  "invalid_data",
]);

/** The refusals that do not mean that the same data needs new IDs. */
const ERROR_CODE_BY_REASON: Readonly<
  Partial<Record<string, SyncBindErrorCode>>
> = {
  conflict: "row_already_exists",
  id_reused: "invalid_input",
  unconfirmed: "host_protocol_error",
  update_required: "unsupported_operation",
};

/**
 * The columns that the server sends as text, because a large number loses
 * digits in JSON. The parsers of the clients expect numbers.
 */
export const NUMBER_COLUMNS_BY_TABLE: Readonly<
  Partial<Record<string, readonly string[]>>
> = {
  datasets__csv_file: ["size_in_bytes"],
  datasets__pdf_file: ["size_in_bytes"],
  datasets__xlsx_file: ["size_in_bytes"],
};

const AnswerSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("accepted"),
    rows: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
  }),
  z.object({
    status: z.literal("refused"),
    reason: z.string(),
    message: z.string().nullish(),
    hint: z.string().nullish(),
  }),
  z.object({ status: z.literal("update_required") }),
]);

type ApplyOnServerSupport = Readonly<{
  /** Returns a sentence for a `SyncApplyError` reason, to show to a person. */
  getMessage: (reason: string) => string;
  /** Looks for a newer version of the app. */
  checkForUpdate: () => void;
}>;

// A page configures its translated sentences before the first save. This
// message is for the log of a caller that did not.
let support: ApplyOnServerSupport = {
  getMessage: (reason) => {
    return `sync_apply did not save the change: ${reason}`;
  },
  checkForUpdate: noop,
};

/**
 * Hands over what web saves need from the page: translated sentences and the
 * check for a newer version of the app. Call it once, before the first save.
 */
function _configure(options: ApplyOnServerSupport): void {
  support = options;
}

type ApplyOnServerOptions = Readonly<{
  dbClient: AvaSupabaseDBClient;
  tableName: string;
  /** The workspace of every change. A table without workspaces has none. */
  workspaceId?: string;
  changes: readonly SyncChange[];
  /** Only for one change, because every request needs its own ID. */
  operationId?: string;
}>;

function _isSerializationFailure(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === SERIALIZATION_FAILURE_CODE
  );
}

/** Sends a request once. */
const _sendRequest: WebSaveSender<AvaSupabaseDBClient> = async ({
  dbClient,
  request,
}) => {
  // `Json` cannot describe the request: its arrays are readonly, and the
  // values of its rows are typed `unknown`.
  const p_request: unknown = request;
  const { data } = await dbClient
    .rpc("sync_apply", { p_request: p_request as Json })
    .throwOnError();
  return data;
};

/** Sends a request, and the same one again while it meets other saves. */
async function _sendUntilSettled(
  options: Readonly<{
    dbClient: AvaSupabaseDBClient;
    request: WebSaveRequest;
    repeatCount?: number;
  }>,
): Promise<unknown> {
  const { dbClient, request, repeatCount = 0 } = options;
  try {
    return await _sendRequest({ dbClient, request });
  } catch (error) {
    const waitLimit = RETRY_WAIT_LIMITS_MS[repeatCount];
    if (waitLimit === undefined || !_isSerializationFailure(error)) {
      throw error;
    }
    await sleep(Math.random() * waitLimit);
    return _sendUntilSettled({
      dbClient,
      request,
      repeatCount: repeatCount + 1,
    });
  }
}

/** Turns the numbers that a row holds as text into numbers. */
function _makeRowFromAnswer({
  tableName,
  row,
}: Readonly<{ tableName: string; row: SyncRow }>): SyncRow {
  const numberColumns = NUMBER_COLUMNS_BY_TABLE[tableName] ?? [];
  return numberColumns.reduce<SyncRow>((newRow, column) => {
    const value = newRow[column];
    return typeof value === "string"
      ? { ...newRow, [column]: Number(value) }
      : newRow;
  }, row);
}

/** The message and hint that a rule of the database gave, if any. */
type RefusalRule = Readonly<{ message?: string | null; hint?: string | null }>;

/** Builds the error of a request that did not save. */
function _makeSaveError({
  reason,
  rule = {},
  request,
  tableName,
}: Readonly<{
  reason: string;
  rule?: RefusalRule;
  request: WebSaveRequest;
  tableName: string;
}>): SyncApplyError {
  return new SyncApplyError({
    code: ERROR_CODE_BY_REASON[reason] ?? "operation_refused",
    reason,
    message: rule.message ?? support.getMessage(reason),
    hint: rule.hint ?? undefined,
    operationId: request.operationId,
    table: tableName,
  });
}

/** Sends one request, and returns its rows or throws why it has none. */
async function _applyRequest(
  options: Readonly<{
    dbClient: AvaSupabaseDBClient;
    tableName: string;
    request: WebSaveRequest;
  }>,
): Promise<SyncRow[]> {
  const { dbClient, tableName, request } = options;
  const makeError = (
    refusal: Readonly<{ reason: string; rule?: RefusalRule }>,
  ): SyncApplyError => {
    return _makeSaveError({ ...refusal, request, tableName });
  };
  const { data: answer } = AnswerSchema.safeParse(
    await _sendUntilSettled({ dbClient, request }),
  );
  if (answer?.status === "refused") {
    if (OLD_PAGE_REASONS.has(answer.reason)) {
      support.checkForUpdate();
    }
    throw makeError({ reason: answer.reason, rule: answer });
  }
  if (answer?.status === "update_required") {
    throw makeError({ reason: "update_required" });
  }
  const rows = answer?.rows[tableName] ?? [];
  // A deleted row has no row to return.
  const expectedRowCount = request.changes.filter(
    propNotEq("kind", "delete"),
  ).length;
  if (answer === undefined || rows.length !== expectedRowCount) {
    throw makeError({ reason: "unconfirmed" });
  }
  return rows.map((row) => {
    return _makeRowFromAnswer({ tableName, row });
  });
}

/**
 * Saves changes of one table through the server function that also receives the
 * edits of the desktop app, so that both keep the same rules. Returns the rows
 * of the inserts and updates, in the order of the changes. Throws a
 * `SyncApplyError` when the server refuses a change, and the database's error
 * when the request itself fails.
 *
 * It cuts the changes into requests that the server accepts, sends them in
 * order, and stops at the first one that fails. Earlier ones stay saved.
 */
async function _apply(options: ApplyOnServerOptions): Promise<SyncRow[]> {
  const { dbClient, tableName, workspaceId, changes, operationId } = options;
  const rowsByRequest = await promiseMapSequential(
    splitIntoChunks(changes, MAX_CHANGES_PER_OPERATION),
    (part) => {
      return _applyRequest({
        dbClient,
        tableName,
        request: {
          contract: CONTRACT_VERSION,
          operationId: operationId ?? crypto.randomUUID(),
          workspaceId: workspaceId ?? null,
          changes: part,
        },
      });
    },
  );
  return rowsByRequest.flat();
}

/** Saves the changes of a web page through `sync_apply`. */
export const ApplyOnServer = {
  /** Sets the messages and the update check of web saves. */
  configure: _configure,
  /** Saves changes through the server function. */
  apply: _apply,
};
