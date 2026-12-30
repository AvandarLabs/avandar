import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { hasMissingRequiredHeaders } from "@/clients/DuckDbClient/parquetViewHelpers";
import { readStoredHeaders } from "@/clients/DuckDbClient/readStoredHeaders/readStoredHeaders";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { buildCollectAddressChainsResult } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/buildCollectAddressChainsResult";
import {
  assertAuthorizedCollectorDataset,
  assertCurrentPrincipalAndScope,
  assertValidCollectOptions,
  assertWorkspaceCollectorPolicy,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChainsPolicyHelpers";
import { readValidatedCollectorCatalog } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/readValidatedCollectorCatalog";
import {
  assertWorkspaceAuthorizationCurrent,
  LocationSnapshotObsoleteError,
  runWithLeasedScopeGuard,
} from "@/clients/qetl/QueryMediator/queryScopeGuards";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationSnapshotConsumptionProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { ValidatedCollectAddressChainsOptions } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChainsPolicyHelpers";
import type { ValidatedCollectorCatalog } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/readValidatedCollectorCatalog";
import type {
  CollectAddressChainsOptions,
  CollectAddressChainsResult,
  QetlRunnerOptions,
  QetlRunQuery,
  WorkspaceRunnerAuthorization,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";

const MISSING_STORED_HEADERS_ERROR_MESSAGE =
  "Required address columns are missing from the stored dataset file";
const LOCATION_SETTINGS_CHANGED_ERROR_MESSAGE =
  "Location settings changed while collecting addresses";
const DATASET_LOAD_ERROR_MESSAGE =
  "Failed to load dataset for address chain collection";
const STORED_HEADERS_ERROR_MESSAGE =
  "Failed to verify stored dataset headers for address chain collection";

/** Inputs passed from `QueryMediatorFactory` into `collectAddressChains`. */
export type CollectAddressChainsInput = Readonly<{
  runnerOptions: Readonly<QetlRunnerOptions>;
  runQuery: QetlRunQuery;
  collectOptions: Readonly<CollectAddressChainsOptions>;
}>;

type LeasedCollectionContext = Readonly<{
  runnerOptions: Readonly<QetlRunnerOptions>;
  runQuery: QetlRunQuery;
  auth: WorkspaceRunnerAuthorization;
  ticket: Readonly<LocationReadScopeTicket>;
  validatedOptions: ValidatedCollectAddressChainsOptions;
  catalog: ValidatedCollectorCatalog;
  datasetDuckDbLease: DatasetDuckDbLease;
}>;

function _normalizeDuckDbStepError(
  options: Readonly<{ error: unknown; fallbackMessage: string }>,
): Error {
  const { error, fallbackMessage } = options;
  if (error instanceof LocationSnapshotObsoleteError) {
    return new Error(LOCATION_SETTINGS_CHANGED_ERROR_MESSAGE);
  }
  if (
    error instanceof LocationReadScopeError ||
    error instanceof WorkspaceMembershipDeniedError ||
    error instanceof WorkspaceRelationsDeniedError ||
    (error instanceof Error &&
      error.message === MISSING_STORED_HEADERS_ERROR_MESSAGE)
  ) {
    return error;
  }
  return new Error(fallbackMessage);
}

function _assertLeaseCoversDataset(
  options: Readonly<{
    datasetDuckDbLease: DatasetDuckDbLease;
    datasetId: Dataset.Id;
  }>,
): void {
  const { datasetDuckDbLease, datasetId } = options;
  if (
    datasetDuckDbLease === undefined ||
    datasetDuckDbLease === null ||
    !(datasetDuckDbLease.datasetIds instanceof Set) ||
    !datasetDuckDbLease.datasetIds.has(datasetId)
  ) {
    throw new Error("DuckDB operation received an insufficient dataset lease");
  }
}

function _buildLeasedScopeGuard(context: LeasedCollectionContext) {
  const { datasetId } = context.validatedOptions;
  return {
    workspaceAuthorization: context.auth,
    ticketsByDatasetId: { [datasetId]: context.ticket },
    datasetIds: [datasetId],
    datasetDuckDbLease: context.datasetDuckDbLease,
  };
}

type VerifiedFoundSnapshot = Readonly<{
  rows: GeocodedAddress.T[];
  bindingProof: LocationSnapshotConsumptionProof;
  foundProof: LocationSnapshotConsumptionProof | undefined;
}>;

function _assertProofStillCurrent(
  proof: LocationSnapshotConsumptionProof | undefined,
): void {
  if (
    proof !== undefined &&
    !LocationSnapshots.isConsumptionProofCurrent(proof)
  ) {
    throw new Error(LOCATION_SETTINGS_CHANGED_ERROR_MESSAGE);
  }
}

async function _assertCatalogCoherent(
  options: Readonly<{
    context: LeasedCollectionContext;
    requireBindingProofCurrent: boolean;
  }>,
): Promise<ValidatedCollectorCatalog> {
  const { context, requireBindingProofCurrent } = options;
  const refreshedCatalog = await readValidatedCollectorCatalog({
    runnerOptions: context.runnerOptions,
    auth: context.auth,
    ticket: context.ticket,
    selectedNames: context.validatedOptions.addressColumnOriginalNames,
  });
  if (requireBindingProofCurrent) {
    _assertProofStillCurrent(context.catalog.bindingProof);
  }
  _assertProofStillCurrent(refreshedCatalog.bindingProof);
  if (
    refreshedCatalog.bindingRevision !== context.catalog.bindingRevision ||
    refreshedCatalog.matchesActiveBinding !==
      context.catalog.matchesActiveBinding
  ) {
    throw new Error(LOCATION_SETTINGS_CHANGED_ERROR_MESSAGE);
  }
  return refreshedCatalog;
}

async function _revalidatePostQueueContext(
  context: LeasedCollectionContext,
): Promise<LeasedCollectionContext> {
  const postQueueCatalog = await runWithLeasedScopeGuard({
    ..._buildLeasedScopeGuard(context),
    operation: () => {
      return _assertCatalogCoherent({
        context,
        requireBindingProofCurrent: false,
      });
    },
  });
  return { ...context, catalog: postQueueCatalog };
}

async function _loadDatasetViaInternalQuery(
  context: LeasedCollectionContext,
): Promise<void> {
  const { datasetId } = context.validatedOptions;
  try {
    await runWithLeasedScopeGuard({
      ..._buildLeasedScopeGuard(context),
      operation: async () => {
        await context.runQuery({
          rawSql: `SELECT 1 FROM ${quoteSqlIdentifier(datasetId)} LIMIT 0`,
          returnType: "js",
          datasetDuckDbLease: context.datasetDuckDbLease,
          neededColumnsByDatasetId: {
            [datasetId]: context.catalog.neededColumnsForLoad,
          },
        });
      },
    });
  } catch (error) {
    throw _normalizeDuckDbStepError({
      error,
      fallbackMessage: DATASET_LOAD_ERROR_MESSAGE,
    });
  }
}

async function _assertPhysicalStoredHeaders(
  context: LeasedCollectionContext,
): Promise<void> {
  const { addressColumnOriginalNames, datasetId } = context.validatedOptions;
  let storedHeaders: string[];
  try {
    storedHeaders = await runWithLeasedScopeGuard({
      ..._buildLeasedScopeGuard(context),
      operation: async () => {
        DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([datasetId]);
        return await DuckDbClient.withConnection((conn) => {
          return readStoredHeaders({
            client: DuckDbClient,
            conn,
            tableName: datasetId,
            datasetDuckDbLease: context.datasetDuckDbLease,
            sanitizeErrors: true,
          });
        });
      },
    });
  } catch (error) {
    throw _normalizeDuckDbStepError({
      error,
      fallbackMessage: STORED_HEADERS_ERROR_MESSAGE,
    });
  }
  if (
    hasMissingRequiredHeaders({
      requiredHeaders: addressColumnOriginalNames,
      storedHeaders,
    })
  ) {
    throw new Error(MISSING_STORED_HEADERS_ERROR_MESSAGE);
  }
}

async function _readVerifiedFoundSnapshot(
  context: LeasedCollectionContext,
): Promise<VerifiedFoundSnapshot> {
  return await runWithLeasedScopeGuard({
    ..._buildLeasedScopeGuard(context),
    operation: async () => {
      const currentCatalog = await _assertCatalogCoherent({
        context,
        requireBindingProofCurrent: true,
      });
      if (
        !currentCatalog.matchesActiveBinding ||
        currentCatalog.binding === null
      ) {
        _assertProofStillCurrent(currentCatalog.bindingProof);
        return {
          rows: [],
          bindingProof: currentCatalog.bindingProof,
          foundProof: undefined,
        };
      }
      const { rows, proof: foundProof } =
        await CatalogReads.readFoundLocationsWithProof(
          context.ticket,
          currentCatalog.binding,
        );
      if (foundProof === undefined) {
        throw new Error(LOCATION_SETTINGS_CHANGED_ERROR_MESSAGE);
      }
      _assertProofStillCurrent(currentCatalog.bindingProof);
      _assertProofStillCurrent(foundProof);
      await _assertCatalogCoherent({
        context,
        requireBindingProofCurrent: true,
      });
      _assertProofStillCurrent(currentCatalog.bindingProof);
      _assertProofStillCurrent(foundProof);
      return { rows, bindingProof: currentCatalog.bindingProof, foundProof };
    },
  });
}

async function _runLeasedCollection(
  context: LeasedCollectionContext,
): Promise<CollectAddressChainsResult> {
  const { auth, datasetDuckDbLease, runnerOptions, ticket, validatedOptions } =
    context;
  const { addressColumnOriginalNames, countryName, datasetId } =
    validatedOptions;
  _assertLeaseCoversDataset({ datasetDuckDbLease, datasetId });
  assertCurrentPrincipalAndScope({ runnerOptions, auth, ticket });
  await assertAuthorizedCollectorDataset({ runnerOptions, auth, datasetId });
  assertCurrentPrincipalAndScope({ runnerOptions, auth, ticket });

  const activeContext = await _revalidatePostQueueContext(context);
  await _loadDatasetViaInternalQuery(activeContext);
  await _assertPhysicalStoredHeaders(activeContext);

  const distinctAddresses = await runWithLeasedScopeGuard({
    ..._buildLeasedScopeGuard(activeContext),
    operation: async () => {
      return await DuckDbClient.readDistinctAddresses({
        tableName: datasetId,
        addressColumnOriginalNames,
        datasetDuckDbLease,
      });
    },
  });
  const foundSnapshot = await _readVerifiedFoundSnapshot(activeContext);
  assertCurrentPrincipalAndScope({ runnerOptions, auth, ticket });
  _assertProofStillCurrent(foundSnapshot.bindingProof);
  _assertProofStillCurrent(foundSnapshot.foundProof);
  return buildCollectAddressChainsResult({
    distinctAddresses,
    foundLocations: foundSnapshot.rows,
    countryName,
    onlyMissing: validatedOptions.onlyMissing,
    limit: validatedOptions.limit,
  });
}

async function _prepareAuthorizedCollection(
  options: CollectAddressChainsInput,
) {
  const { runnerOptions, collectOptions } = options;
  const auth = assertWorkspaceCollectorPolicy(runnerOptions);
  const platform = await waitForPlatform();
  assertWorkspaceAuthorizationCurrent(auth);
  LocationReadScope.recordPlatform(platform);

  await assertAuthorizedCollectorDataset({
    runnerOptions,
    auth,
    datasetId: collectOptions.datasetId,
  });
  const validatedOptions = assertValidCollectOptions(collectOptions);
  const ticket = LocationReadScope.capture({
    userId: auth.userId,
    workspaceId: auth.workspaceId,
    datasetId: validatedOptions.datasetId,
    platform,
  });
  assertCurrentPrincipalAndScope({ runnerOptions, auth, ticket });
  return { auth, ticket, validatedOptions };
}

/**
 * Collects authorized lookup chains and full physical, distinct, and missing
 * address totals for one workspace dataset under a single coordinated DuckDB
 * lease, validating catalog inputs, physical Parquet headers, snapshot
 * revisions, and active workspace principal before returning.
 *
 * Called by `QueryMediatorFactory` for `IQueryMediator.collectAddressChains`.
 */
export async function collectAddressChains(
  options: CollectAddressChainsInput,
): Promise<CollectAddressChainsResult> {
  const { runnerOptions, runQuery } = options;
  const { auth, ticket, validatedOptions } =
    await _prepareAuthorizedCollection(options);
  const catalog = await readValidatedCollectorCatalog({
    runnerOptions,
    auth,
    ticket,
    selectedNames: validatedOptions.addressColumnOriginalNames,
  });
  const expandedLeaseIds =
    (await runnerOptions.getDuckDbLeaseDatasetIds?.([
      validatedOptions.datasetId,
    ])) ?? [];
  assertCurrentPrincipalAndScope({ runnerOptions, auth, ticket });
  const leaseDatasetIds = Array.from(
    new Set([...expandedLeaseIds, validatedOptions.datasetId]),
  );

  return await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: leaseDatasetIds,
    operation: async (datasetDuckDbLease) => {
      return await _runLeasedCollection({
        runnerOptions,
        runQuery,
        auth,
        ticket,
        validatedOptions,
        catalog,
        datasetDuckDbLease,
      });
    },
  });
}
