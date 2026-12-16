import type { TransformedColumnDescription } from "@etl/EtlEngine/transformedCsvsToParquetBlobs";
import type { DuckDbSniffableDataType } from "@etl/NodeDuckDb/DuckDbSniffableDataType";

/**
 * One listing usually added together with another, in the same drive,
 * written to the listing's `companion_listings`. The catalog shows it as
 * "recommended" beside the listing that names it.
 *
 * A companion is named by its API identity rather than its listing id,
 * because it may be written later in the run, in another scope, or in a
 * later run. For example, a GHO indicator names the dimension listing that
 * holds the country names for its `SpatialDim` codes.
 */
export type ListingCompanion = {
  /** Why it is recommended. `lookup`: it names the codes a column holds. */
  kind: "lookup";
  /** The companion's `external_dataset_id`, in this listing's drive. */
  externalDatasetId: string;
  /** The companion's `api_resource_id`, in this listing's drive. */
  apiResourceId: string;
  /** Column pairs that join this listing to the companion. */
  joinOn: ReadonlyArray<{ column: string; companionColumn: string }>;
};

/**
 * How to read a listing's freshness token with one GET, written to the
 * listing's `api_freshness_probe`. The edge function's freshness check and
 * the Parquet copy builder both run it through `readFreshnessProbeToken`.
 *
 * Structurally identical to `FreshnessProbe` in
 * `shared/connectors/open-data/`, which this package cannot import: keep the
 * two in step.
 *
 * - `json-paths`: the values at these paths into the JSON body, in order,
 *   joined by `|`. A path is a list of keys and indexes.
 * - `body-sha256`: the SHA-256 of the whole body.
 */
export type FreshnessProbe = {
  /** An `https` URL under the listing's `api_base_url`. */
  url: string;
  token:
    | {
        kind: "json-paths";
        paths: ReadonlyArray<ReadonlyArray<string | number>>;
      }
    | { kind: "body-sha256" };
};

/** The descriptive listing fields every relation carries or may carry. */
export type RelationDescription = Readonly<{
  /** The connection's id in the source, written to `external_dataset_id`. */
  externalDatasetId: string;
  displayName: string;
  organization1Name: string;
  /** Organization level 2, inside level 1, such as an agency. */
  organization2Name?: string;
  /** Organization level 3, inside level 2. */
  organization3Name?: string;
  /** Organization level 4, inside level 3. */
  organization4Name?: string;
  /** Subject areas the source files the dataset under. */
  domains?: readonly string[];
  /** The source's free-form keywords. */
  tags?: readonly string[];
  /**
   * What the source record says that no listing column holds, written to
   * `additional_source_metadata`: the record without the paths the field
   * mappings consume (`CatalogFieldMapper.omitMappedPaths`) and without the
   * fields the pipeline maps in code. Must survive `JSON.stringify`.
   */
  additionalSourceMetadata?: unknown;
  /**
   * The connection's source modification time, written to
   * `date_of_last_update`.
   */
  sourceUpdatedAt: Date | undefined;
  externalServiceName?: string;
  /** The page a person opens to see the asset at its source. */
  sourceUrl?: string;
  /** Where the asset's bytes can be downloaded, when the source says. */
  sourceDownloadUrl?: string;
  /**
   * The source's own name for the kind of asset this is, such as Socrata's
   * `map` or `file`. Written to `source_asset_type`.
   */
  sourceAssetType?: string;
  canonicalUrls?: readonly string[];
  license?: string;
  updateFrequency?: string;
  description?: string;
  notes?: string;
  metadata?: Readonly<Record<string, unknown>>;
  coverageStartDate?: Date;
  coverageEndDate?: Date;
  /**
   * The size in bytes the source reports for this relation's data, such
   * as a CKAN resource's `size`. Summed into the crawl's
   * `sourceBytesReported`.
   */
  sourceSizeBytes?: number;
  /**
   * Listings usually added with this one, written to `companion_listings`.
   * Only an `api_resource` relation's are written.
   */
  companions?: readonly ListingCompanion[];
  /**
   * How to read this relation's freshness token, written to
   * `api_freshness_probe`. Only an `api_resource` relation's is written.
   */
  freshnessProbe?: FreshnessProbe;
}>;

/** One column of an API relation, written to the relation columns table. */
export type RelationColumn = Readonly<{
  name: string;
  originalDataType: string;
  castDataType: DuckDbSniffableDataType;
}>;

/** A drive-index relation: a listing that points at an API, with no blob. */
export type ApiResourceRelation = RelationDescription &
  Readonly<{
    kind: "api_resource";
    apiResourceId: string;
    /**
     * The format the resource is read as, such as `CSV`, or `undefined` for
     * an asset with none, such as a map. A relation with no format is not
     * workspace-loadable.
     */
    apiResourceFormat: string | undefined;
    /**
     * `false` when this pipeline cannot load this asset whatever its format,
     * such as a map, or a file whose columns could not be read. Omit it to
     * let the format decide, through the engine's `workspaceLoadability`
     * rules. `true` never overrides an unloadable format.
     */
    isWorkspaceLoadable?: boolean;
    /**
     * Written together with the relation's row. Empty when the pipeline
     * cannot learn the columns: they are filled in when the listing's types
     * are verified. A column whose type the pipeline
     * does not know is `VARCHAR`, with an `originalDataType` of the source's
     * own type label or `UNKNOWN_ORIGINAL_DATA_TYPE`.
     */
    columns: readonly RelationColumn[];
    /**
     * When the pipeline read the columns' real types from the source's data,
     * such as from a file's Parquet footer. Leave it unset when the types
     * are not verified: the app verifies them from a sample later.
     */
    columnTypesVerifiedAt?: Date;
  }>;

/** A prebuilt relation: a CSV the engine converts to a Parquet object. */
export type PipelineParquetRelation = RelationDescription &
  Readonly<{
    kind: "pipeline_parquet";
    /** The object name and `parquet_file_name` stem, e.g. `WDICSV`. */
    tableBaseName: string;
    /** The CSV on disk. It must be named `<tableBaseName>.csv`. */
    csvPath: string;
    /** Casts for the CSV to Parquet conversion. Empty means infer them. */
    csvColumns: readonly TransformedColumnDescription[];
  }>;

/** One listing a pipeline's `transform` returns. */
export type Relation = ApiResourceRelation | PipelineParquetRelation;
