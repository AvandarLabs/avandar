/**
 * Shared `packages/shared/sync/fixtures/wire.json` loader, synthetic sync test
 * IDs, and structural `Note` parsers for `bindCrud` unit tests.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createModelCrudClient, makeParserRegistry } from "@avandar/clients";
import {
  bindCrud,
  type SyncCrudFunctions,
  type SyncHost,
} from "@sync/src/bindCrud/bindCrud.ts";
import { z } from "zod";

/** Synthetic workspace UUID shared across sync binding tests. */
export const TEST_WORKSPACE_ID = "22222222-2222-4222-8222-222222222222";

/** Synthetic parent record UUID shared across sync binding tests. */
export const TEST_INDIVIDUAL_ID = "44444444-4444-4444-8444-444444444444";

/** Synthetic author user UUID shared across sync binding tests. */
export const TEST_AUTHOR_ID = "11111111-1111-4111-8111-111111111111";

/** Synthetic row UUID shared across sync binding tests. */
export const TEST_COMMENT_ID = "33333333-3333-4333-8333-333333333331";

/** Synthetic RFC 3339 timestamp shared across sync binding tests. */
export const TEST_BASE_TIMESTAMP = "2026-12-29T12:00:00.000000+00:00";

/** Structural rich-text node shape used by `wire.json` fixtures. */
export type WireRichTextNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: WireRichTextNode[];
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  text?: string;
};

/** Structural rich-text document shape used by `wire.json` fixtures. */
export type WireStructuredDocument = {
  type: "doc";
  content?: WireRichTextNode[];
};

/** Wire fixture insert payload with an explicit null nullable column. */
export type WireNullVsMissingInsert = {
  id: string;
  workspace_id: string;
  parent_id: string;
  author_id: string;
  body: WireStructuredDocument;
  body_text: string;
  body_schema_version: number;
  deleted_at: null;
};

/** Wire fixture scalar edge cases shared across runtimes. */
export type WireScalars = {
  emptyText: string;
  unicodeText: string;
  zeroInteger: number;
  positiveInteger: number;
  negativeInteger: number;
  trueBool: boolean;
  falseBool: boolean;
};

/** Value test corpus inside `packages/shared/sync/fixtures/wire.json`. */
export type WireValues = {
  structuredDocument: WireStructuredDocument;
  nullVsMissing: {
    insertWithExplicitNull: WireNullVsMissingInsert;
    updateOmittingNullable: { body_text: string };
    updateSettingExplicitNull: {
      body: null;
      body_text: null;
      deleted_at: string;
    };
  };
  uuids: { valid: string[]; invalid: string[] };
  timestamps: { valid: string[]; invalid: string[] };
  scalars: WireScalars;
};

/** Root shape of the `values` section loaded from `wire.json`. */
export type WireValuesFixture = {
  values: WireValues;
};

/** Database-shaped row for structural `bindCrud` tests. */
export type NoteDbRead = {
  id: string;
  workspace_id: string;
  parent_id: string;
  author_id: string;
  body: WireStructuredDocument | null;
  body_text: string | null;
  body_schema_version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  is_pinned?: boolean;
};

/** Model-shaped read row for structural `bindCrud` tests. */
export type NoteRead = {
  id: string;
  workspaceId: string;
  parentId: string;
  authorId: string;
  body: WireStructuredDocument | undefined;
  bodyText: string | undefined;
  bodySchemaVersion: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | undefined;
  isPinned: boolean | undefined;
};

type NoteDbInsert = Omit<NoteDbRead, "id" | "created_at" | "updated_at"> &
  Partial<Pick<NoteDbRead, "id" | "created_at" | "updated_at">>;

type NoteDbUpdate = Partial<NoteDbRead>;

type NoteOptionalInsertKey =
  | "id"
  | "authorId"
  | "createdAt"
  | "updatedAt"
  | "body"
  | "bodyText"
  | "deletedAt"
  | "isPinned";

type NoteInsert = Omit<NoteRead, NoteOptionalInsertKey> &
  Partial<Pick<NoteRead, NoteOptionalInsertKey>>;

type NoteUpdate = Partial<
  Omit<NoteRead, "body" | "bodyText" | "deletedAt"> & {
    body: WireStructuredDocument | null;
    bodyText: string | null;
    deletedAt: string | null;
  }
>;

/** Structural CRUD model bundle used by `bindCrud` unit tests. */
export type NoteCrudTypes = {
  modelName: "Note";
  tableName: "notes";
  dbTablePrimaryKey: "id";
  modelPrimaryKeyType: string;
  DBRead: NoteDbRead;
  DBInsert: NoteDbInsert;
  DBUpdate: NoteDbUpdate;
  Read: NoteRead;
  Insert: NoteInsert;
  Update: NoteUpdate;
};

const NoteDbReadSchema = z.object({
  id: z.uuid(),
  workspace_id: z.uuid(),
  parent_id: z.uuid(),
  author_id: z.uuid(),
  body: z.custom<WireStructuredDocument>().nullable(),
  body_text: z.string().nullable(),
  body_schema_version: z.number(),
  created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
  deleted_at: z.iso.datetime({ offset: true }).nullable(),
  is_pinned: z.boolean().optional(),
});

/** Structural parser registry for the `notes` test model. */
export const noteParsers = makeParserRegistry<NoteCrudTypes>().build({
  modelName: "Note",
  DBReadSchema: NoteDbReadSchema,
  fromDBReadToModelRead: (row): NoteRead => {
    return {
      id: row.id,
      workspaceId: row.workspace_id,
      parentId: row.parent_id,
      authorId: row.author_id,
      body: row.body ?? undefined,
      bodyText: row.body_text ?? undefined,
      bodySchemaVersion: row.body_schema_version,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at ?? undefined,
      isPinned: row.is_pinned,
    };
  },
  fromModelInsertToDBInsert: (model): NoteDbInsert => {
    return {
      ...(model.id === undefined ? {} : { id: model.id }),
      workspace_id: model.workspaceId,
      parent_id: model.parentId,
      author_id: model.authorId ?? TEST_AUTHOR_ID,
      body: model.body ?? null,
      body_text: model.bodyText ?? null,
      body_schema_version: model.bodySchemaVersion,
      deleted_at: model.deletedAt ?? null,
      ...(model.createdAt === undefined ? {} : { created_at: model.createdAt }),
      ...(model.updatedAt === undefined ? {} : { updated_at: model.updatedAt }),
      ...(model.isPinned === undefined ? {} : { is_pinned: model.isPinned }),
    };
  },
  fromModelUpdateToDBUpdate: (model): NoteDbUpdate => {
    return {
      id: model.id,
      workspace_id: model.workspaceId,
      parent_id: model.parentId,
      author_id: model.authorId,
      body: model.body,
      body_text: model.bodyText,
      body_schema_version: model.bodySchemaVersion,
      created_at: model.createdAt,
      updated_at: model.updatedAt,
      deleted_at: model.deletedAt,
      is_pinned: model.isPinned,
    };
  },
});

function _loadWireValuesFixture(): WireValuesFixture {
  const fixturePath = resolve(
    fileURLToPath(new URL(".", import.meta.url)),
    "../../../fixtures/wire.json",
  );
  return JSON.parse(readFileSync(fixturePath, "utf8")) as WireValuesFixture;
}

function _makeNoteRow(
  overrides: Readonly<Partial<NoteDbRead>> = {},
): NoteDbRead {
  return {
    id: TEST_COMMENT_ID,
    workspace_id: TEST_WORKSPACE_ID,
    parent_id: TEST_INDIVIDUAL_ID,
    author_id: TEST_AUTHOR_ID,
    body: null,
    body_text: "ok",
    body_schema_version: 1,
    created_at: TEST_BASE_TIMESTAMP,
    updated_at: TEST_BASE_TIMESTAMP,
    deleted_at: null,
    ...overrides,
  };
}

function _bindNoteCrud(host: SyncHost): SyncCrudFunctions<NoteCrudTypes> {
  return bindCrud<NoteCrudTypes>(
    {
      modelName: "Note",
      tableName: "notes",
      dbTablePrimaryKey: "id",
      parsers: noteParsers,
    },
    host,
  );
}

function _createNoteClient(
  host: SyncHost,
): ReturnType<typeof createModelCrudClient<NoteCrudTypes>> {
  return createModelCrudClient({
    modelName: "Note",
    parsers: noteParsers,
    crudFunctions: _bindNoteCrud(host),
  });
}

/** Loads and exercises the wire values in the notes CRUD tests. */
export const BindCrudWireFixture = {
  /** Loads the shared `packages/shared/sync/fixtures/wire.json` corpus. */
  loadWireValuesFixture: _loadWireValuesFixture,

  /** Returns a stored note, with the given columns in place of the usual ones. */
  makeNoteRow: _makeNoteRow,

  /** Binds the structural `Note` model to a `SyncHost`. */
  bindNoteCrud: _bindNoteCrud,

  /** Builds a `createModelCrudClient` wired to `bindNoteCrud`. */
  createNoteClient: _createNoteClient,
};
