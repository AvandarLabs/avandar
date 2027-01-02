import type { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import type { CsvFileDataset } from "$/models/datasets/CsvFileDataset/CsvFileDataset";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DuckDbDataType } from "$/models/datasets/DatasetColumn/DuckDbDataTypes";
import type { GoogleSheetsDataset } from "$/models/datasets/GoogleSheetsDataset/GoogleSheetsDataset";
import type { OpenDataDataset } from "$/models/datasets/OpenDataDataset/OpenDataDataset";
import type { PdfFileDataset } from "$/models/datasets/PdfFileDataset/PdfFileDataset";
import type { PostgresTableDataset } from "$/models/datasets/PostgresTableDataset/PostgresTableDataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { XlsxFileDataset } from "$/models/datasets/XlsxFileDataset/XlsxFileDataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type {
  LogicalDefinition,
  PrincipalKey,
} from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type {
  RelationCachePort,
  VirtualLocationSource,
} from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type {
  DatasetDuckDbLease,
  PublicSnapshotDuckDbOwner,
} from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  QueryRelationAssertion,
  ConceptRelationPlan,
  ConceptSpineRestriction,
} from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { UnknownObject } from "@avandar/utils";

/** A column whose stored name, type, or values differ from the source data. */
export type ColumnReplacement = {
  /** The original name of the column from the source data. */
  originalName: string;
  /** The new name of the column. */
  alias?: string;
  /**
   * The new data type of the column. For a converted column, the type its
   * values are cast to before they are converted.
   */
  dataType?: DuckDbDataType;
  /** Set for a converted column: its values are translated as it loads. */
  valueMapping?: ColumnConversion.T;
  /**
   * The cast for a converted column's `<column>_original` copy, when the
   * copy's stored type differs from the type the column loads as.
   */
  originalCopyDataType?: DuckDbDataType;
};

/**
 * Each of a query's datasets' renames, casts, and conversions, and the key
 * that names that projection, read from the dataset catalog before the
 * query loads its relations.
 */
export type LoadedColumnReplacements = {
  replacementsByDatasetId: Record<string, ColumnReplacement[]>;
  projectionKeyByDatasetId: Record<string, string>;
};

/** A dataset paired with the source record that says how to fetch it. */
export type RelationSource =
  | {
      sourceType: "csv_file";
      sourceDataset: CsvFileDataset.T;
      dataset: Dataset.T;
    }
  | {
      sourceType: "google_sheets";
      dataset: Dataset.T;
      sourceDataset: GoogleSheetsDataset.T;
    }
  | {
      sourceType: "open_data";
      dataset: Dataset.T;
      sourceDataset: OpenDataDataset.T;
    }
  | {
      sourceType: "virtual";
      sourceDataset: VirtualDataset.T;
      dataset: Dataset.T;
    }
  | {
      sourceType: "xlsx_file";
      dataset: Dataset.T;
      sourceDataset: XlsxFileDataset.T;
    }
  | {
      sourceType: "pdf_file";
      dataset: Dataset.T;
      sourceDataset: PdfFileDataset.T;
    }
  | {
      sourceType: "postgres_table";
      dataset: Dataset.T;
      sourceDataset: PostgresTableDataset.T;
    };

/**
 * One dataset's parquet bytes, ready to load into the queryable relation
 * cache.
 */
export type AcquiredRelationBytes = {
  datasetId: Dataset.Id;
  parquetBlob: Blob;
  /** The columns actually held in `parquetBlob`. */
  columns: readonly string[] | "all";
  /**
   * Epoch ms from which these rows are stale, so a live source is acquired
   * again; `undefined` for rows that never go stale.
   */
  staleAt: number | undefined;
  /**
   * The definition these rows were produced from, stored with them: a
   * virtual dataset's SQL, or undefined for a dataset with no defining text.
   */
  definition?: LogicalDefinition;
  /**
   * Every dataset a virtual dataset's rows were read from. Missing when one of
   * them could not be verified, so the rows serve only the running query.
   */
  locationSources?: readonly VirtualLocationSource[];
};

/** Per-dataset column sets a query needs, or `"all"` when unknown. */
export type NeededColumnsByDatasetId = Readonly<
  Record<string, readonly string[] | "all">
>;

/** Verified workspace session identity passed explicitly into runner policy. */
export type WorkspaceRunnerAuthorization = Readonly<{
  userId: User.Id;
  workspaceId: Workspace.Id;
  sessionGeneration: number;
  workspaceEpoch: number;
}>;

/** The per-workspace or per-snapshot policy a query runner is built from. */
export type QetlRunnerOptions = {
  getQueryDependencies: (rawSql: string) => Promise<Dataset.Id[]>;
  /**
   * Verifies that expanded dataset dependencies (such as concept contributors)
   * belong to the active workspace before loading or querying them.
   */
  assertQueryDependencies?: (
    datasetIds: readonly Dataset.Id[],
  ) => Promise<Dataset.Id[]>;
  /**
   * Explicit verified workspace and user pair from the workspace session
   * entry, bound to the session generation at creation. Omitted on public
   * snapshot sessions.
   */
  workspaceAuthorization?: WorkspaceRunnerAuthorization;
  /**
   * Plans the concept relations one statement names, and refuses the statement
   * when it names one the caller may not read.
   *
   * Optional because only a session with ontology access can answer it. A
   * session that supplies none (the public snapshot path, which has no ontology
   * and stores raw SQL naming `concept_<uuid>` that nothing on that path can
   * interpret) leaves a concept reference unresolved, so the query fails on a
   * missing table rather than answering from whatever happens to be in the
   * catalog.
   *
   * `conceptSpineRestrictions` is the caller's, passed through unchanged:
   * empty unless the caller narrowed a concept to some of its records.
   */
  planConceptRelations?: (
    options: Readonly<{
      rawSql: string;
      conceptSpineRestrictions: readonly ConceptSpineRestriction[];
    }>,
  ) => Promise<ConceptRelationPlan[]>;
  getDuckDbLeaseDatasetIds?: (
    queryDependencies: readonly Dataset.Id[],
  ) => Promise<Dataset.Id[]>;
  /** Concept spines covered while a guarded query acquires virtual datasets. */
  getDuckDbLeaseConceptIds?: (
    queryDependencies: readonly Dataset.Id[],
  ) => Promise<readonly Concept.Id[]>;
  duckDbReadMode?: "public" | "workspace";
  publicSnapshotDuckDbOwner?: PublicSnapshotDuckDbOwner;
  /**
   * Where a relation's query-facing column names and types come from.
   *
   * `catalog`, the default, reads the dataset's `dataset_columns` rows: they
   * map a query's column names to Parquet headers, and they rename and cast
   * columns as a relation loads into DuckDB. `stored` trusts the relation's
   * own Parquet: query names are its headers, and nothing is renamed or cast.
   * A published dashboard snapshot is `stored`, because its Parquet is written
   * with the names its queries use, and its visitor may hold no grant on
   * `dataset_columns`.
   */
  datasetColumnSource?: DatasetColumnSource;
  /**
   * The storage tier this session may read and write, and the principal every
   * entry in it is scoped to.
   *
   * These replace the old `insertToStorageCache` callback, which only wrote.
   * Reading went to `LocalDataset` unconditionally, so a public snapshot query
   * probed the **workspace** store: it wrote its bytes to `LocalPublicDataset`
   * and then never read them back. Holding a port instead means a session can
   * only reach its own tier, and the public implementation refuses a
   * workspace-form principal structurally rather than by a predicate someone
   * has to remember to write.
   */
  relationCache: RelationCachePort;
  principalKey: PrincipalKey;
  prepareDuckDbDatasets?: (
    params: Readonly<{
      datasetIds: readonly Dataset.Id[];
      datasetDuckDbLease: DatasetDuckDbLease;
    }>,
  ) => Promise<void>;
};

/** Where a Qetl session takes a relation's column names and types from. */
export type DatasetColumnSource = "catalog" | "stored";

/** Datasets grouped by their source type. */
export type DatasetsBySourceType = Record<Dataset.T["sourceType"], Dataset.T[]>;

/** Datasets keyed by their ID. */
export type DatasetsById = Record<Dataset.Id, Dataset.T | undefined>;

/**
 * Called at least once for each dataset a query loads, as soon as its
 * relation is in hand: at once for one DuckDB already serves, after the
 * storage tier's bytes are read, or after its source returns them. A
 * virtual dataset's nested query reports its own datasets through the same
 * callback, so a dataset is reported again from a nested query that reads
 * the same dataset. A listener that throws is logged and ignored. Lets a
 * caller show progress across a query that reads many datasets.
 */
export type RelationFetchedListener = (datasetId: Dataset.Id) => void;

/**
 * Receives, once a query has succeeded, a check that throws once the location
 * sources that query or any query nested in it read are no longer current.
 */
export type LocationSourcesReadListener = (
  assertSourcesCurrent: () => void,
) => void;

/** Options for one Qetl query. */
export type RunQetlQueryOptions = {
  rawSql: string;
  returnType?: "parquet" | "js";
  datasetDuckDbLease?: DatasetDuckDbLease;
  signal?: AbortSignal;
  /**
   * The columns each dataset must hold, when the caller already knows them.
   *
   * `getNeededColumnsFromQuery` infers this from the statement, but it can
   * only do so for a plain read: a `CREATE TABLE AS SELECT` has no top-level
   * select list to read, so it fails wide to `"all"` and the query downloads
   * every column of every relation it names. Individual generation is exactly
   * that shape and knows its answer exactly (an identifier column and a label
   * column per contributing dataset), so it states it rather than paying for
   * columns nothing reads.
   *
   * Named datasets not listed here still fall back to inference, and a listed
   * set that is too narrow fails the query on a missing column rather than
   * answering from partial data, so this is a caller assertion and not a hint.
   */
  neededColumnsByDatasetId?: NeededColumnsByDatasetId;
  /**
   * Narrows the spine of each concept the statement names to the records
   * listed, so the query computes values for those records only. Travels as
   * data to the concept planner, never into the SQL.
   */
  conceptSpineRestrictions?: readonly ConceptSpineRestriction[];
  /** Checks this query's resolved plans and those of its nested queries. */
  assertQueryRelations?: QueryRelationAssertion;
  derivedDatasetId?: Dataset.Id;
  isNestedQuery?: boolean;
  /**
   * Fails the query, and each query nested in it, unless every dataset read
   * has complete location columns or no location settings. Virtual datasets
   * are materialized again rather than served from cache.
   */
  requireCompleteLocationSources?: boolean;
  onLocationSourcesRead?: LocationSourcesReadListener;
  /** Reports each dataset as its relation is in hand. */
  onRelationFetched?: RelationFetchedListener;
};

/** The overloaded `runQuery` a Qetl client exposes. */
export type QetlRunQuery = {
  (
    options: Readonly<RunQetlQueryOptions & { returnType: "parquet" }>,
  ): Promise<Blob>;
  <RowObject extends UnknownObject = UnknownRow>(
    options: Readonly<RunQetlQueryOptions & { returnType?: "js" }>,
  ): Promise<QueryResult.T<RowObject>>;
};

/** Options for the part of a Qetl query that runs under a held lease. */
export type RunLeasedQueryOptions = {
  datasetDuckDbLease: DatasetDuckDbLease;
  queryDependencies: readonly Dataset.Id[];
  /** Concept relations to register once the datasets they read are loaded. */
  conceptRelations: readonly ConceptRelationPlan[];
  rawSql: string;
  returnType: "parquet" | "js";
  signal?: AbortSignal;
  /** The caller's stated column sets, overriding inference per dataset. */
  neededColumnsByDatasetId?: NeededColumnsByDatasetId;
  /** Requires virtual sources to execute under this query's assertion. */
  assertQueryRelations?: QueryRelationAssertion;
  derivedDatasetId?: Dataset.Id;
  isNestedQuery?: boolean;
  requireCompleteLocationSources?: boolean;
  onLocationSourcesRead?: LocationSourcesReadListener;
  /** The caller's progress callback, passed down to relation loading. */
  onRelationFetched?: RelationFetchedListener;
  /** Verified per-dataset location read scope tickets for workspace queries. */
  locationReadScopeTicketsByDatasetId?: Readonly<
    Record<string, LocationReadScopeTicket>
  >;
};

/**
 * Options for collecting authorized lookup chains and full address totals for
 * one dataset's selected stored address columns.
 */
export type CollectAddressChainsOptions = {
  datasetId: Dataset.Id;
  addressColumnOriginalNames: readonly string[];
  countryName: string;
  onlyMissing: boolean;
  limit?: number;
};

/**
 * Authorized lookup chains and full physical, distinct, and missing address
 * totals collected from one dataset's registered Parquet file.
 */
export type CollectAddressChainsResult = {
  chains: GeocodeChain[];
  rowCountByAddressKey: Record<string, number>;
  rowCount: number;
  distinctAddressCount: number;
  missingAddressCount: number;
  /** The version of the found locations subtracted, when any were read. */
  foundEpoch?: number;
};
