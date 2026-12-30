import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";

/** Whose browser record it is. Every agreement belongs to one person. */
export type ColumnSharingIdentity = Readonly<{
  workspaceId: string;
  userId: string;
}>;

/** The columns of one dataset the user shares with the AI. */
export type SharedDataset = {
  datasetId: string;
  /** The dataset's name when the user agreed, for showing the list. */
  datasetName: string;
  columnNames: readonly string[];
};

/** What the user turned down in one conversation. */
export type ConversationRefusal = {
  /** The user chose Don't share, so nothing is asked again. */
  hasRefused: boolean;
  /** Columns the user left out of a request, by dataset id. */
  heldBackColumns: Readonly<Record<string, readonly string[]>>;
};

/** Conversations whose refusals are kept. The oldest go first. */
const MAX_CONVERSATIONS = 50;

const NO_REFUSAL: ConversationRefusal = {
  hasRefused: false,
  heldBackColumns: {},
};

const agreementsSchema = z.array(
  z.object({
    datasetId: z.string(),
    datasetName: z.string(),
    columnNames: z.array(z.string()),
  }),
);

const refusalsSchema = z.array(
  z.object({
    conversationId: z.string(),
    hasRefused: z.boolean(),
    heldBackColumns: z.record(z.string(), z.array(z.string())),
  }),
);

type StoredRefusals = z.infer<typeof refusalsSchema>;

/** Records storage refused to keep, which last until the page closes. */
const unsavedRecords = new Map<string, string>();

const listeners = new Set<() => void>();

function _agreementsKey(identity: ColumnSharingIdentity): string {
  return `ava.chat.sharedColumns.${identity.workspaceId}.${identity.userId}`;
}

function _refusalsKey(identity: ColumnSharingIdentity): string {
  return `ava.chat.sharedColumnRefusals.${identity.workspaceId}.${identity.userId}`;
}

function _readRaw(key: string): string | null {
  try {
    return unsavedRecords.get(key) ?? window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function _writeRaw({ key, value }: { key: string; value: unknown }): void {
  const raw = JSON.stringify(value);
  try {
    window.localStorage.setItem(key, raw);
    unsavedRecords.delete(key);
  } catch {
    unsavedRecords.set(key, raw);
  }
  listeners.forEach((listener) => {
    listener();
  });
}

/** A stored record, or an empty list when it is missing or damaged. */
function _parseList<Item>({
  raw,
  schema,
}: {
  raw: string | null;
  schema: z.ZodType<Item[]>;
}): Item[] {
  try {
    const parsed = schema.safeParse(JSON.parse(raw ?? "[]"));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

function _listSharedDatasets(identity: ColumnSharingIdentity): SharedDataset[] {
  return _parseList({
    raw: _readRaw(_agreementsKey(identity)),
    schema: agreementsSchema,
  });
}

function _listRefusals(identity: ColumnSharingIdentity): StoredRefusals {
  return _parseList({
    raw: _readRaw(_refusalsKey(identity)),
    schema: refusalsSchema,
  });
}

function _isShared(
  identity: ColumnSharingIdentity,
  column: Readonly<{ datasetId: string; columnName: string }>,
): boolean {
  return _listSharedDatasets(identity).some((dataset) => {
    return (
      dataset.datasetId === column.datasetId &&
      dataset.columnNames.includes(column.columnName)
    );
  });
}

function _share(
  identity: ColumnSharingIdentity,
  shared: Readonly<SharedDataset>,
): void {
  const datasets = _listSharedDatasets(identity);
  const earlier = datasets.find((dataset) => {
    return dataset.datasetId === shared.datasetId;
  });
  const others = datasets.filter((dataset) => {
    return dataset.datasetId !== shared.datasetId;
  });
  const columnNames = new Set([
    ...(earlier?.columnNames ?? []),
    ...shared.columnNames,
  ]);
  _writeRaw({
    key: _agreementsKey(identity),
    value: [
      ...others,
      {
        datasetId: shared.datasetId,
        datasetName: shared.datasetName,
        columnNames: [...columnNames],
      },
    ],
  });
}

function _getRefusal(
  identity: ColumnSharingIdentity,
  conversationId: string,
): ConversationRefusal {
  const { hasRefused, heldBackColumns } =
    _listRefusals(identity).find((refusal) => {
      return refusal.conversationId === conversationId;
    }) ?? NO_REFUSAL;
  return { hasRefused, heldBackColumns };
}

function _writeRefusal(options: {
  identity: ColumnSharingIdentity;
  conversationId: string;
  refusal: ConversationRefusal;
}): void {
  const { identity, conversationId, refusal } = options;
  const others = _listRefusals(identity).filter((stored) => {
    return stored.conversationId !== conversationId;
  });
  _writeRaw({
    key: _refusalsKey(identity),
    value: [...others, { ...refusal, conversationId }].slice(
      -MAX_CONVERSATIONS,
    ),
  });
}

/** Stops every sharing prompt in a conversation, for all datasets. */
function _refuse(
  identity: ColumnSharingIdentity,
  conversationId: string,
): void {
  const refusal = _getRefusal(identity, conversationId);
  _writeRefusal({
    identity,
    conversationId,
    refusal: { ...refusal, hasRefused: true },
  });
}

/** Stops asking about some columns in a conversation. */
function _holdBack(options: {
  identity: ColumnSharingIdentity;
  conversationId: string;
  datasetId: string;
  columnNames: readonly string[];
}): void {
  const { identity, conversationId, datasetId, columnNames } = options;
  if (columnNames.length === 0) {
    return;
  }
  const refusal = _getRefusal(identity, conversationId);
  const heldBack = new Set([
    ...(refusal.heldBackColumns[datasetId] ?? []),
    ...columnNames,
  ]);
  _writeRefusal({
    identity,
    conversationId,
    refusal: {
      ...refusal,
      heldBackColumns: {
        ...refusal.heldBackColumns,
        [datasetId]: [...heldBack],
      },
    },
  });
}

/**
 * Withdraws a dataset's agreements. The open conversation, if there is one,
 * is not asked about the same columns again.
 */
function _stopSharing(options: {
  identity: ColumnSharingIdentity;
  datasetId: string;
  conversationId: string | undefined;
}): void {
  const { identity, datasetId, conversationId } = options;
  const datasets = _listSharedDatasets(identity);
  const withdrawn = datasets.find((dataset) => {
    return dataset.datasetId === datasetId;
  });
  if (withdrawn && conversationId !== undefined) {
    _holdBack({
      identity,
      conversationId,
      datasetId,
      columnNames: withdrawn.columnNames,
    });
  }
  _writeRaw({
    key: _agreementsKey(identity),
    value: datasets.filter((dataset) => {
      return dataset.datasetId !== datasetId;
    }),
  });
}

/** Forgets what a conversation turned down, as closing it does. */
function _clearConversation(
  identity: ColumnSharingIdentity,
  conversationId: string,
): void {
  const refusals = _listRefusals(identity);
  const remaining = refusals.filter((refusal) => {
    return refusal.conversationId !== conversationId;
  });
  if (remaining.length < refusals.length) {
    _writeRaw({ key: _refusalsKey(identity), value: remaining });
  }
}

function _subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Remembers, in this browser, which columns a person lets the AI read the
 * labels of, and what they turned down in a conversation. Labels are never
 * stored, only dataset and column names. When storage is unavailable, both
 * records last until the page closes.
 *
 * Written when the person answers the sharing prompt or stops sharing. Read
 * by the agent's host before labels are sent, and by the chat header.
 */
export const ColumnSharingStore = {
  /** The datasets with at least one shared column, oldest agreement first. */
  listSharedDatasets: _listSharedDatasets,

  /** Whether the person's agreement for one column stands. */
  isShared: _isShared,

  /** Adds an agreement for some columns of a dataset. */
  share: _share,

  /** What the person turned down in one conversation. */
  getRefusal: _getRefusal,

  /** Records Don't share: no more prompts in this conversation. */
  refuse: _refuse,

  /** Records columns left out of a request in this conversation. */
  holdBack: _holdBack,

  /** Withdraws every agreement of one dataset. */
  stopSharing: _stopSharing,

  /** Deletes a conversation's refusals. Agreements stay. */
  clearConversation: _clearConversation,

  /** Calls the listener after any write. Returns the unsubscribe function. */
  subscribe: _subscribe,
};

/** The datasets the person shares columns of. Re-renders on any change. */
export function useSharedDatasets(
  identity: ColumnSharingIdentity | undefined,
): readonly SharedDataset[] {
  const raw = useSyncExternalStore(ColumnSharingStore.subscribe, () => {
    return identity ? _readRaw(_agreementsKey(identity)) : null;
  });
  return useMemo(() => {
    return _parseList({ raw, schema: agreementsSchema });
  }, [raw]);
}
