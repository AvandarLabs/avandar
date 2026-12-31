/** A note model and its local client, shared by the local client's tests. */
import { makeParserRegistry } from "@avandar/clients";
import { identity } from "@avandar/utils";
import { createLocalCrudClient } from "@sync/src/createLocalCrudClient.ts";
import { z } from "zod";
import type { LocalStore } from "@sync/src/LocalStore.types.ts";

const PROJECT = "project-1";
/** One person of the project. */
export const ANA = {
  /** Their project. */
  project: PROJECT,
  /** Their ID. */
  person: "ana",
};
/** Another person of the project. */
export const BEN = {
  /** Their project. */
  project: PROJECT,
  /** Their ID. */
  person: "ben",
};
/** The workspace of a new note. */
export const WORKSPACE_A = "22222222-2222-4222-8222-222222222221";
/** Another workspace. */
export const WORKSPACE_B = "22222222-2222-4222-8222-222222222222";
/** The ID of a new note. */
export const NOTE_ID = "11111111-1111-4111-8111-111111111111";
/** The ID of a second note. */
export const SECOND_NOTE_ID = "11111111-1111-4111-8111-111111111112";

const NoteSchema = z.object({
  id: z.string(),
  userId: z.string(),
  workspaceId: z.string(),
  text: z.string(),
  title: z.string().optional(),
  attachment: z.union([z.instanceof(Blob), z.undefined()]),
  thumbnail: z.union([z.instanceof(Blob), z.undefined()]),
});

/** A stored note. */
export type NoteRow = z.infer<typeof NoteSchema>;

type NoteModel = {
  modelName: "Note";
  modelPrimaryKeyType: string;
  DBRead: NoteRow;
  DBInsert: NoteRow;
  DBUpdate: Partial<NoteRow>;
  Read: NoteRow;
  Insert: NoteRow;
  Update: Partial<NoteRow>;
};

/** The parsers of the note model. */
export const NoteParsers = makeParserRegistry<NoteModel>().build({
  modelName: "Note",
  DBReadSchema: NoteSchema,
  fromDBReadToModelRead: identity,
  fromModelInsertToDBInsert: identity,
  fromModelUpdateToDBUpdate: identity,
});

/** Returns a note of Ana in the first workspace. */
export function createNote(overrides: Partial<NoteRow> = {}): NoteRow {
  return {
    id: NOTE_ID,
    userId: ANA.person,
    workspaceId: WORKSPACE_A,
    text: "hello",
    attachment: undefined,
    thumbnail: undefined,
    ...overrides,
  };
}

/** Creates the local client of the note model over a store. */
export function createNoteClient(
  store: LocalStore,
): ReturnType<typeof _createClient> {
  return _createClient(store);
}

function _createClient(store: LocalStore) {
  return createLocalCrudClient(
    {
      modelName: "Note",
      parsers: NoteParsers,
      key: "id",
      personColumn: "userId",
      workspaceColumn: "workspaceId",
      byteFields: ["attachment", "thumbnail"],
      queries: ({ records }) => {
        return {
          list: async (options: { workspace?: string } = {}) => {
            return (await records.list(options)).map((row) => {
              return NoteParsers.fromDBReadToModelRead(row);
            });
          },
        };
      },
      mutations: ({ records }) => {
        return {
          clear: () => {
            return records.clear();
          },
          change: (options: { id: string; data: Partial<NoteRow> }) => {
            return records.update(options);
          },
        };
      },
    },
    store,
  );
}
