/** SQL facts consumed by client discovery, independent of the schema reader. */
export type SchemaColumn = {
  name: string;
  type: string;
  nullable: boolean;
  defaultSql?: string;
  generatedSql?: string;
};
/** Foreign-key facts retained for local references and scope inference. */
export type SchemaForeignKey = {
  columns: string[];
  schema: string;
  table: string;
  references: string[];
  onDelete: string;
  onUpdate: string;
};
/** SQL relation facts used to validate a registered client. */
export type SchemaRelation = {
  name: string;
  columns: SchemaColumn[];
  primaryKey: string[];
  uniqueKeys: string[][];
  foreignKeys: SchemaForeignKey[];
  grants: {
    select: string[];
    insert: string[];
    update: string[];
    delete: boolean;
  };
  /**
   * Column that a trigger sets to the time of every update. It is null for a
   * table without that trigger, even if a column looks like a change time.
   */
  changeTimeColumn: string | null;
};
/** Checked-in schema metadata consumed by catalog collection. */
export type SchemaFacts = {
  tables: SchemaRelation[];
  views: SchemaRelation[];
  enums: Partial<Record<string, string[]>>;
};
/** Client factory metadata registered during isolated discovery builds. */
export type ClientSpec = {
  modelName: string;
  tableName: string;
  dbTablePrimaryKey: string;
  parsers: { readonly dbKeys: readonly string[] };
  queries?: unknown;
  mutations?: unknown;
  /**
   * Which rows a local database holds when a required `workspace_id`, or the
   * one of a parent, does not say it. `account` holds them for the person.
   * `workspace` is for an optional `workspace_id`: a row that has none stays
   * on the server.
   */
  syncScope?: "account" | "workspace";
  serverOnly?:
    | { table: string }
    | { columns: Readonly<Record<string, string>> };
};
/** Column permissions understood by local sync validation. */
export type ColumnWritePolicy =
  | "read_only"
  | "insert_optional"
  | "insert_required"
  | "insert_optional_updatable"
  | "insert_required_updatable"
  /** Can be changed on a row that exists, but not set on a new one. */
  | "update_only";
/** Readable column metadata used by generated local tables. */
export type CatalogColumn = SchemaColumn & {
  columnType:
    | "uuid"
    | "text"
    | "integer"
    | "real"
    | "boolean"
    | "timestamp"
    | "json";
  writePolicy: ColumnWritePolicy;
  enumValues?: string[];
  defaultValue?:
    | { kind: "literal"; value: unknown }
    | { kind: "submitted_at" | "person_id" | "generated_uuid" };
};
/** The account or workspace boundary of a local relation. */
export type CatalogScope =
  | { column: "workspace_id"; through?: string[] }
  | { account: true };
/** One discovered relation and its local read and write contract. */
export type CatalogTable = {
  name: string;
  modelName: string;
  primaryKey: string;
  uniqueKeys: string[][];
  foreignKeys: SchemaForeignKey[];
  columns: CatalogColumn[];
  scope: CatalogScope;
  writable: boolean;
  deletable: boolean;
  /** Column that holds the time of the last change, if the client reads one. */
  changeTimeColumn: string | null;
  standard: boolean;
};
/** Canonical client contracts consumed by local schema generators. */
export type Catalog = {
  contract: 1;
  tables: CatalogTable[];
  views: CatalogTable[];
  commands: unknown[];
  live: unknown[];
};
