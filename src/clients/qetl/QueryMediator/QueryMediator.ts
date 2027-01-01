import { createModuleFactory } from "@avandar/modules";
import { collectAddressChains } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains";
import { createQetlQueryRunner } from "@/clients/qetl/QueryMediator/queryRunner";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { PrincipalKey } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { RelationCachePort } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type {
  DatasetDuckDbLease,
  PublicSnapshotDuckDbOwner,
} from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type {
  QueryRelationAssertion,
  ConceptSpineRestriction,
} from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type {
  CollectAddressChainsOptions,
  CollectAddressChainsResult,
  LocationSourcesReadListener,
  DatasetColumnSource,
  NeededColumnsByDatasetId,
  QetlRunnerOptions,
  RelationFetchedListener,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { BuilderModule, Module, StateOfModule } from "@avandar/modules";

/** Public type for i query mediator. */
export type IQueryMediator = Module<
  "QueryMediator",
  {
    /** Get the necessary relation to answer the given SQL query. */
    getQueryDependencies: (rawSql: string) => Promise<Dataset.Id[]>;
    /** Verify expanded dataset dependencies belong to the active workspace. */
    assertQueryDependencies?: QetlRunnerOptions["assertQueryDependencies"];
    /**
     * Explicit verified workspace/user pair and generation for workspace runs.
     */
    workspaceAuthorization?: QetlRunnerOptions["workspaceAuthorization"];
    /**
     * Plan the concept relations the query names, refusing any the caller may
     * not read. Optional: a session with no ontology access supplies none.
     */
    planConceptRelations?: QetlRunnerOptions["planConceptRelations"];
    /** Expand direct dependencies to every dataset lease the query may need. */
    getDuckDbLeaseDatasetIds?: (
      queryDependencies: readonly Dataset.Id[],
    ) => Promise<Dataset.Id[]>;
    /** Concept spines covered while a guarded query loads virtual datasets. */
    getDuckDbLeaseConceptIds?: QetlRunnerOptions["getDuckDbLeaseConceptIds"];
    /** Selects the ownership policy for final DuckDB reads. */
    duckDbReadMode?: "public" | "workspace";
    /** Identifies the public snapshot expected to own final read tables. */
    publicSnapshotDuckDbOwner?: PublicSnapshotDuckDbOwner;
    /**
     * Where a relation's column names and types come from: the dataset column
     * catalog (the default), or the relation's own Parquet.
     */
    datasetColumnSource?: DatasetColumnSource;

    /** The storage tier this session reads and writes. */
    relationCache: RelationCachePort;
    /** The principal every entry in that tier is scoped to. */
    principalKey: PrincipalKey;
    /** Prepares ownership state after the query's dataset leases are held. */
    prepareDuckDbDatasets?: (
      params: Readonly<{
        datasetIds: readonly Dataset.Id[];
        datasetDuckDbLease: DatasetDuckDbLease;
      }>,
    ) => Promise<void>;
  },
  {
    /**
     * Runs an OLAP query. Use `returnType: "parquet"` to materialize the full
     * result set as a Parquet blob.
     */
    runQuery: {
      <RowObject extends UnknownRow = UnknownRow>(params: {
        rawSql: string;
        returnType?: "js";
        signal?: AbortSignal;
        neededColumnsByDatasetId?: NeededColumnsByDatasetId;
        conceptSpineRestrictions?: readonly ConceptSpineRestriction[];
        assertQueryRelations?: QueryRelationAssertion;
        requireCompleteLocationSources?: boolean;
        onLocationSourcesRead?: LocationSourcesReadListener;
        onRelationFetched?: RelationFetchedListener;
      }): Promise<QueryResult.T<RowObject>>;
      (params: {
        rawSql: string;
        returnType: "parquet";
        signal?: AbortSignal;
        neededColumnsByDatasetId?: NeededColumnsByDatasetId;
        conceptSpineRestrictions?: readonly ConceptSpineRestriction[];
        assertQueryRelations?: QueryRelationAssertion;
        requireCompleteLocationSources?: boolean;
        onLocationSourcesRead?: LocationSourcesReadListener;
        onRelationFetched?: RelationFetchedListener;
      }): Promise<Blob>;
    };
    /**
     * Collects authorized lookup chains and full physical, distinct, and
     * missing address totals from a dataset's registered Parquet file.
     */
    collectAddressChains: (
      options: Readonly<CollectAddressChainsOptions>,
    ) => Promise<CollectAddressChainsResult>;
  }
>;

/**
 * This is the powerhouse of Avandar. It powers our Qetl architecture for
 * on-demand ETL queries.
 *
 * Based heavily on Baldacci et. al. (2017)
 * "Qetl: An approach to on-demand ETL from non-owned data sources."
 *
 * In this implementation the relation cache has two tiers. The
 * `QueryableRelationCache` is a local DuckDB database, and it is the only tier
 * queries actually read from. Above it sits the `StorageRelationCache`, backed
 * by IndexedDB, which has more capacity but is never queried: it is an on-disk
 * cache that makes loading a relation into the queryable tier cheap and cuts
 * the number of network requests.
 *
 * Future work will allow this to be abstracted to any database, so that
 * SQLite WASM can be used for transactional Qetl.
 *
 * TODO(jpsyx): this is **far** from a real Qetl implementation. Currently
 * it only operates on full datasets rather than doing any filtering of data,
 * relation management, relation loading, or any other optimizations.
 */
export const QueryMediatorFactory = createModuleFactory("QueryMediator", {
  defaultState: {
    assertQueryDependencies: undefined,
    workspaceAuthorization: undefined,
    planConceptRelations: undefined,
    getDuckDbLeaseDatasetIds: undefined,
    getDuckDbLeaseConceptIds: undefined,
    duckDbReadMode: undefined,
    publicSnapshotDuckDbOwner: undefined,
    datasetColumnSource: undefined,
    prepareDuckDbDatasets: undefined,
  },
  builder: (
    module: BuilderModule<StateOfModule<IQueryMediator>>,
  ): Pick<IQueryMediator, "runQuery" | "collectAddressChains"> => {
    const runnerOptions = module.getState();
    const runQuery = createQetlQueryRunner(runnerOptions);
    return {
      runQuery,
      collectAddressChains: (
        collectOptions: Readonly<CollectAddressChainsOptions>,
      ): Promise<CollectAddressChainsResult> => {
        return collectAddressChains({
          runnerOptions,
          runQuery,
          collectOptions,
        });
      },
    };
  },
});
