/**
 * Addresses go from the workspace's collecting read to the start request
 * exactly as they were collected, including a leading byte order mark
 * (U+FEFF), which makes an address different from the one without it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {};
      },
    },
  };
});

vi.mock(
  "@/clients/qetl/assertWorkspaceMembership/assertWorkspaceMembership",
  () => {
    return {
      assertWorkspaceMembership: async () => {
        return "11111111-1111-4111-8111-111111111111";
      },
    };
  },
);

vi.mock(
  "@/clients/qetl/assertWorkspaceRelations/assertWorkspaceRelations",
  () => {
    return {
      assertWorkspaceRelations: async (options: {
        referencedDatasetIds: readonly string[];
      }) => {
        return options.referencedDatasetIds;
      },
    };
  },
);

vi.mock("@/clients/qetl/QueryMediator/QueryMediator", () => {
  return { QueryMediatorFactory: { create: vi.fn() } };
});

import { JOB_1_ID } from "@/clients/jobs/BackgroundJobClient/__tests__/BackgroundJobClient.fixtures";
import { createExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { buildCollectAddressChainsResult } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/buildCollectAddressChainsResult";
import { QueryMediatorFactory } from "@/clients/qetl/QueryMediator/QueryMediator";
import {
  LOCATED_ID,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import {
  makeWindowSettings,
  openTestWindow,
  resetTestWindow,
} from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.fixtures";
import type { CollectAddressChainsOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";

const MARK = "\uFEFF";
const PLAIN_KEY = "alpha, beta";

/** Answers the collecting read as the query engine does for stored `parts`. */
function _collectStoredParts(
  storedParts: ReadonlyArray<{ parts: string[]; rowCount: number }>,
): void {
  const collectAddressChains = async (options: CollectAddressChainsOptions) => {
    return buildCollectAddressChainsResult({
      distinctAddresses: {
        rowCount: 4,
        addresses: storedParts.map(({ parts, rowCount }) => {
          const addressText = parts.join(", ");
          return {
            addressKey: addressText.toLowerCase(),
            addressText,
            parts,
            rowCount,
          };
        }),
      },
      foundLocations: [],
      countryName: options.countryName,
      onlyMissing: options.onlyMissing,
      limit: options.limit,
    });
  };
  vi.mocked(QueryMediatorFactory.create).mockReturnValue({
    collectAddressChains,
  } as never);
}

afterEach(() => {
  resetTestWindow();
});

describe("addresses from collection to the start request", () => {
  it.each([
    { place: "every part", second: `${MARK}Beta` },
    { place: "only the first part", second: "Beta" },
  ])(
    "keeps keys, texts, levels and counts with a leading mark on $place",
    async ({ second }) => {
      const markedText = `${MARK}Alpha, ${second}`;
      const markedKey = markedText.toLowerCase();
      _collectStoredParts([
        { parts: ["Alpha", "Beta"], rowCount: 1 },
        { parts: [`${MARK}Alpha`, second], rowCount: 2 },
      ]);
      const fetchImpl = vi.fn<typeof fetch>(async () => {
        return Response.json(JOB_1_ID);
      });
      const { services } = await openTestWindow({ fetchImpl });

      const collected = await services.collectAddressChains({
        workspaceId: WORKSPACE_ID,
        datasetId: LOCATED_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "Peru",
        onlyMissing: false,
      });
      await services.startRun({
        datasetId: LOCATED_ID,
        chains: collected.chains,
        expectedBinding: createExpectedGeocodeBinding(makeWindowSettings()),
      });

      const sent = JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body));
      expect(sent.p_chains).toStrictEqual([
        {
          addressKey: PLAIN_KEY,
          addressText: "Alpha, Beta",
          levels: [
            { level: 0, text: "Alpha, Beta, Peru" },
            { level: 1, text: "Beta, Peru" },
          ],
        },
        {
          addressKey: markedKey,
          addressText: markedText,
          levels: [
            { level: 0, text: `${markedText}, Peru` },
            { level: 1, text: `${second}, Peru` },
          ],
        },
      ]);
      expect(collected).toMatchObject({
        rowCountByAddressKey: { [PLAIN_KEY]: 1, [markedKey]: 2 },
        rowCount: 4,
        distinctAddressCount: 2,
        missingAddressCount: 2,
      });
    },
  );
});
