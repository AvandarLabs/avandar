import type {
  LocalModelCrudClient,
  ModelCrudClient,
} from "@clients/ModelCrudClient/ModelCrudClient.types.ts";

type Note = { id: string; text: string };
type NoteUpdate = Partial<Note>;
type NoteSpec = {
  modelName: "Note";
  modelPrimaryKeyType: string;
  DBRead: Note;
  DBInsert: Note;
  DBUpdate: NoteUpdate;
  Read: Note;
  Insert: Note;
  Update: NoteUpdate;
};

type FirstParam<
  Client extends ModelCrudClient<NoteSpec> | LocalModelCrudClient<NoteSpec>,
  Method extends "insert" | "update" | "delete" | "bulkDelete",
> = Parameters<Client[Method]>[0];

type InsertParams = FirstParam<ModelCrudClient<NoteSpec>, "insert">;
type LocalInsertParams = FirstParam<LocalModelCrudClient<NoteSpec>, "insert">;
type UpdateParams = FirstParam<ModelCrudClient<NoteSpec>, "update">;
type DeleteParams = FirstParam<ModelCrudClient<NoteSpec>, "delete">;
type BulkParams = FirstParam<ModelCrudClient<NoteSpec>, "bulkDelete">;
type LocalUpdateParams = FirstParam<LocalModelCrudClient<NoteSpec>, "update">;
type LocalDeleteParams = FirstParam<LocalModelCrudClient<NoteSpec>, "delete">;

type Accepts<Params, Value extends Params> = Value;

/** An update names the record that the person saw. */
type UpdateFrom = Accepts<UpdateParams, { from: Note; data: NoteUpdate }>;
/** A delete names the record that the person saw. */
type DeleteFrom = Accepts<DeleteParams, { from: Note }>;
/** A delete of many records names each record that the person saw. */
type BulkDeleteFrom = Accepts<BulkParams, { from: Note[] }>;
/** An ID is enough for an update that nobody else can interfere with. */
type LocalUpdate = Accepts<LocalUpdateParams, { id: string; data: NoteUpdate }>;
/** An ID is enough for a delete that nobody else can interfere with. */
type LocalDelete = Accepts<LocalDeleteParams, { id: string }>;

/** An insert may replace a record that nobody else can change. */
type LocalUpsert = Accepts<LocalInsertParams, { data: Note; upsert: true }>;
/** Whether an insert of a shared record offers to replace one. */
type OffersUpsert = "upsert" extends keyof InsertParams ? true : false;
type NoUpsert = Accepts<false, OffersUpsert>;

// @ts-expect-error An ID does not say what the person saw.
type UpdateById = Accepts<UpdateParams, { id: string; data: NoteUpdate }>;

// @ts-expect-error An ID alone is not the record that the person saw.
type UpdateFromId = Accepts<UpdateParams, { from: { id: string }; data: Note }>;

// @ts-expect-error An ID does not say what the person saw.
type DeleteById = Accepts<DeleteParams, { id: string }>;

// @ts-expect-error IDs do not say what the person saw.
type BulkDeleteByIds = Accepts<BulkParams, { ids: string[] }>;

/** Compile-time checks of how a client names the record to change. */
export type ModelCrudClientTypeAssertions =
  | UpdateFrom
  | DeleteFrom
  | BulkDeleteFrom
  | LocalUpdate
  | LocalDelete
  | LocalUpsert
  | NoUpsert
  | UpdateById
  | UpdateFromId
  | DeleteById
  | BulkDeleteByIds;
