/**
 * Integration tests covering warm offline fallback vs unsafe failures, zero-PII
 * error normalization, stale-scope rejection, cancellation, corrupt rows,
 * duplicate keys, and page-two failures across runner and component paths.
 */

import { afterEach, describe, expect, it } from "vitest";
import { HttpClientError } from "$/utils/HttpClientFactory/HttpClientError";
import {
  CATALOG_DATASET_1,
  CATALOG_USER_A,
  CATALOG_WORKSPACE_1,
  catchRejection,
  createDeferred,
  createLocationCatalogHarness,
  makeCatalogBinding,
  makeCatalogDbRow,
  parseDbRows,
} from "@/clients/__tests__/locationCatalog.fixtures";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { FICTION } from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  CatalogEntryMode,
  LocationCatalogHarness,
} from "@/clients/__tests__/locationCatalog.fixtures";

const ROW_1 = makeCatalogDbRow({
  id: "c2700001-0000-4000-8000-000000000001",
  addressKey: "10 downing st",
});
const ROW_2 = makeCatalogDbRow({
  id: "c2700002-0000-4000-8000-000000000002",
  addressKey: "221b fiction lane",
});

const MODES: readonly CatalogEntryMode[] = ["runner", "component"];

let harness: LocationCatalogHarness | undefined;

afterEach(async () => {
  await harness?.cleanup();
  harness = undefined;
});

function _makeCodedError(
  options: Readonly<{ message: string; code?: string; status?: number }>,
): Error {
  return Object.assign(new Error(options.message), {
    ...(options.code !== undefined ? { code: options.code } : {}),
    ...(options.status !== undefined ? { status: options.status } : {}),
  });
}

describe.each(MODES)(
  "locationCatalog fallback and error safety (%s)",
  (mode) => {
    it("reuses warm snapshots solely for identified transient initial transport loss and fails cold without cache", async () => {
      harness = createLocationCatalogHarness({ staleTime: 0 });
      const binding = makeCatalogBinding();

      harness.setOnline(false);
      harness.setBindingResult(async () => {
        throw new TypeError(`Failed to fetch ${FICTION.addressText}`);
      });
      const coldErr = await catchRejection(harness.readBinding(mode));
      expect((coldErr as Error).message).toBe(
        "Failed to read location settings",
      );
      harness.assertNoMarkersInError(coldErr);

      harness.setOnline(true);
      harness.setBindingResult(async () => {
        return binding;
      });
      harness.setFoundClientOptions({ pages: [[ROW_1, ROW_2], []] });
      expect(await harness.readBinding(mode)).toEqual(binding);
      const warmFound = await harness.readFound(mode);
      expect(warmFound).toEqual(parseDbRows([ROW_1, ROW_2]));

      harness.setOnline(false);
      harness.setBindingResult(async () => {
        throw new TypeError(`Failed to fetch ${FICTION.addressText}`);
      });
      harness.setFoundClientOptions({
        webError: new TypeError(`Failed to fetch ${FICTION.matchedLabel}`),
      });
      expect(await harness.readBinding(mode)).toEqual(binding);
      expect(await harness.readFound(mode)).toEqual(warmFound);

      harness.setOnline(true);
      harness.setBindingResult(async () => {
        throw new HttpClientError({ kind: "network", method: "GET" });
      });
      harness.setFoundClientOptions({
        webError: new DOMException(
          `Timeout ${FICTION.addressText}`,
          "TimeoutError",
        ),
      });
      expect(await harness.readBinding(mode)).toEqual(binding);
      expect(await harness.readFound(mode)).toEqual(warmFound);

      // Explicit invalidation retires warm fallback so offline loss fails cold.
      await harness.queryClient.invalidateQueries({
        queryKey: DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
          datasetId: CATALOG_DATASET_1,
        }),
        refetchType: "none",
      });
      harness.setOnline(false);
      harness.setBindingResult(async () => {
        throw new TypeError(`Failed to fetch ${FICTION.addressText}`);
      });
      const postInvBindingErr = await catchRejection(harness.readBinding(mode));
      expect((postInvBindingErr as Error).message).toBe(
        "Failed to read location settings",
      );
      harness.assertNoMarkersInError(postInvBindingErr);

      // Re-warm and explicitly invalidate only found locations -> cold failure
      // offline.
      harness.setOnline(true);
      harness.setBindingResult(async () => {
        return binding;
      });
      harness.setFoundClientOptions({ pages: [[ROW_1, ROW_2], []] });
      expect(await harness.readFound(mode)).toEqual(warmFound);
      await harness.queryClient.invalidateQueries({
        queryKey: GeocodedAddressClient.QueryKeys.getAllByDatasetId({
          datasetId: CATALOG_DATASET_1,
        }),
        refetchType: "none",
      });
      harness.setOnline(false);
      harness.setFoundClientOptions({
        webError: new TypeError(`Failed to fetch ${FICTION.matchedLabel}`),
      });
      const postInvFoundErr = await catchRejection(harness.readFound(mode));
      expect((postInvFoundErr as Error).message).toBe(
        "Failed to read found locations",
      );
      harness.assertNoMarkersInError(postInvFoundErr);
    });

    it.each([
      {
        label: "42501 permission denied",
        error: _makeCodedError({
          message: `denied ${FICTION.addressText}`,
          code: "42501",
        }),
      },
      {
        label: "PGRST301 JWT expired",
        error: _makeCodedError({ message: "jwt", code: "PGRST301" }),
      },
      {
        label: "PGRST302 JWT missing",
        error: _makeCodedError({ message: "jwt", code: "PGRST302" }),
      },
      {
        label: "PGRST303 JWT invalid",
        error: _makeCodedError({ message: "jwt", code: "PGRST303" }),
      },
      {
        label: "HTTP 401 unauthorized",
        error: _makeCodedError({ message: "unauth", status: 401 }),
      },
      {
        label: "HTTP 403 forbidden",
        error: _makeCodedError({ message: "forbidden", status: 403 }),
      },
      {
        label: "AbortError cancellation",
        error: new DOMException(`aborted ${FICTION.addressText}`, "AbortError"),
      },
      {
        label: "generic Error mimicking Failed to fetch",
        error: new Error("Failed to fetch"),
      },
      {
        label: "unspecified CRUD error",
        error: new Error(`CRUD failure ${FICTION.matchedLabel}`),
      },
    ])(
      "discards prior good data and exposes fixed safe error on unsafe failure: $label",
      async ({ error }) => {
        harness = createLocationCatalogHarness({ staleTime: 0 });
        const binding = makeCatalogBinding();
        harness.setBindingResult(async () => {
          return binding;
        });
        harness.setFoundClientOptions({ pages: [[ROW_1]] });
        expect(await harness.readFound(mode)).toEqual(parseDbRows([ROW_1]));

        harness.setOnline(false);
        harness.setFoundClientOptions({ webError: error });
        const foundErr = await catchRejection(harness.readFound(mode));
        expect((foundErr as Error).message).toBe(
          "Failed to read found locations",
        );
        harness.assertNoMarkersInError(foundErr);
        expect(
          harness.queryClient.getQueryData(
            GeocodedAddressClient.QueryKeys.getAllByDatasetId({
              datasetId: CATALOG_DATASET_1,
            }),
          ),
        ).toBeUndefined();

        harness.setBindingResult(async () => {
          throw error;
        });
        const bindingErr = await catchRejection(harness.readBinding(mode));
        expect((bindingErr as Error).message).toBe(
          "Failed to read location settings",
        );
        harness.assertNoMarkersInError(bindingErr);
        expect(
          harness.queryClient.getQueryData(
            DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
              datasetId: CATALOG_DATASET_1,
            }),
          ),
        ).toBeUndefined();
      },
    );

    it("discards prior good data on corrupted rows, duplicate key, page-two failure, cancellation, stale scope, and denial", async () => {
      harness = createLocationCatalogHarness({ staleTime: 0 });
      const binding = makeCatalogBinding();
      harness.setBindingResult(async () => {
        return binding;
      });
      const warm = async () => {
        harness!.setOnline(true);
        harness!.setFoundClientOptions({ pages: [[ROW_1, ROW_2], []] });
        expect(await harness!.readFound(mode)).toEqual(
          parseDbRows([ROW_1, ROW_2]),
        );
      };

      await warm();
      harness.setFoundClientOptions({
        pages: [
          [{ ...ROW_1, status: "corrupt", address_text: FICTION.addressText }],
        ],
      });
      const corruptErr = await catchRejection(harness.readFound(mode));
      expect((corruptErr as Error).message).toBe(
        "Failed to read found locations",
      );
      harness.assertNoMarkersInError(corruptErr);

      await warm();
      harness.setFoundClientOptions({
        pages: [[ROW_1, { ...ROW_2, address_key: ROW_1.address_key }]],
      });
      const dupErr = await catchRejection(harness.readFound(mode));
      expect((dupErr as Error).message).toBe(
        "Found location rows contain duplicate address keys",
      );
      harness.assertNoMarkersInError(dupErr);

      await warm();
      harness.setOnline(false);
      harness.setFoundClientOptions({
        pageSize: 2,
        onPage: (lastId) => {
          if (lastId === undefined) {
            return [ROW_1, ROW_2];
          }
          throw new DOMException(
            `Page 2 timeout ${FICTION.addressText}`,
            "TimeoutError",
          );
        },
      });
      const page2Err = await catchRejection(harness.readFound(mode));
      expect((page2Err as Error).message).toBe(
        "Failed to read found locations",
      );
      harness.assertNoMarkersInError(page2Err);

      // External cancelQueries discards stale data rather than reverting to it.
      await warm();
      const cancelStarted = createDeferred<void>();
      const cancelHold = createDeferred<unknown[]>();
      harness.setFoundClientOptions({
        onPage: () => {
          cancelStarted.resolve();
          return cancelHold.promise;
        },
      });
      const pendingCancel = catchRejection(harness.readFound(mode));
      await cancelStarted.promise;
      await harness.queryClient.cancelQueries({
        queryKey: GeocodedAddressClient.QueryKeys.getAllByDatasetId({
          datasetId: CATALOG_DATASET_1,
        }),
      });
      cancelHold.resolve([ROW_1]);
      await pendingCancel;
      expect(
        harness.queryClient.getQueryData(
          GeocodedAddressClient.QueryKeys.getAllByDatasetId({
            datasetId: CATALOG_DATASET_1,
          }),
        ),
      ).toBeUndefined();

      // Stale scope ticket rejects before any warm hit.
      await warm();
      const staleTicket = LocationReadScope.capture({
        userId: CATALOG_USER_A,
        workspaceId: CATALOG_WORKSPACE_1,
        datasetId: CATALOG_DATASET_1,
      });
      LocationReadScope.revoke(CATALOG_DATASET_1);
      await expect(
        CatalogReads.readFoundLocations(staleTicket, binding),
      ).rejects.toBeInstanceOf(LocationReadScopeError);

      // Authorization denial with prior good data rejects and clears cache.
      await warm();
      harness.setAllowedDatasets([]);
      await expect(harness.readFound(mode)).rejects.toBeInstanceOf(
        WorkspaceRelationsDeniedError,
      );
      expect(
        harness.queryClient.getQueryData(
          GeocodedAddressClient.QueryKeys.getAllByDatasetId({
            datasetId: CATALOG_DATASET_1,
          }),
        ),
      ).toBeUndefined();
    });
  },
);
