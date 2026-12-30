import { z } from "zod";
import type {
  ColumnSharingIdentity,
  ConversationRefusal,
  SharedDataset,
} from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";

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

type StoredRefusal = ConversationRefusal & { conversationId: string };

/** Refusals storage refused to keep, which last until the page closes. */
const unsavedRecords = new Map<string, string>();

function _refusalsKey(identity: ColumnSharingIdentity): string {
  return `ava.chat.sharedColumnRefusals.${identity.workspaceId}.${identity.userId}`;
}

function _readPersistedRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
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

function _parseAgreements(raw: string | null): SharedDataset[] {
  return _parseList({ raw, schema: agreementsSchema });
}

function _readAgreements(key: string): SharedDataset[] {
  return _parseAgreements(_readPersistedRaw(key));
}

function _writeAgreements({
  key,
  datasets,
}: {
  key: string;
  datasets: readonly SharedDataset[];
}): boolean {
  try {
    if (datasets.length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(datasets));
    }
    return true;
  } catch {
    return false;
  }
}

function _readRefusals(identity: ColumnSharingIdentity): StoredRefusal[] {
  const key = _refusalsKey(identity);
  return _parseList({
    raw: unsavedRecords.get(key) ?? _readPersistedRaw(key),
    schema: refusalsSchema,
  });
}

function _writeRefusals({
  identity,
  refusals,
}: {
  identity: ColumnSharingIdentity;
  refusals: readonly StoredRefusal[];
}): void {
  const key = _refusalsKey(identity);
  const raw = JSON.stringify(refusals);
  try {
    window.localStorage.setItem(key, raw);
    unsavedRecords.delete(key);
  } catch {
    unsavedRecords.set(key, raw);
  }
}

/** Reads and writes the browser records used by `ColumnSharingStore`. */
export const ColumnSharingStorage = {
  /** Decodes an agreement record for the shared dataset snapshot. */
  parseAgreements: _parseAgreements,

  /** Reads agreements currently in browser storage for the given key. */
  readAgreements: _readAgreements,

  /** Writes agreements to browser storage and reports whether it saved them. */
  writeAgreements: _writeAgreements,

  /** Reads refusals, including any the browser failed to save. */
  readRefusals: _readRefusals,

  /** Writes refusals, keeping them in memory if storage rejects the write. */
  writeRefusals: _writeRefusals,
};
