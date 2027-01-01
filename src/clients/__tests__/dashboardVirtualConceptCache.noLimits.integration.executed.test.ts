/**
 * Publishing a map of a virtual dataset that reads a concept, on a page
 * without limits, while an older copy of the dataset's rows is cached.
 */

import { describe, expect, it, vi } from "vitest";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import {
  getConceptsMock,
  uploadMock,
} from "./dashboardVirtualConceptCacheMocks";
import {
  dashboard,
  publish,
  secondary,
  withWarmVirtual,
} from "./dashboardVirtualConceptCacheTestHelpers";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";

const NO_LIMITS: PublishSettings.T = { version: 1, slices: {} };

describe.each(["queryable", "storage"] as const)(
  "publishing without limits with a warm %s tier",
  (tier) => {
    it.each([
      { history: "on its own", isAfterLimitedPublish: false },
      { history: "after a limited publish", isAfterLimitedPublish: true },
    ])(
      "uploads the concept's current rows $history",
      async ({ isAfterLimitedPublish }) => {
        await withWarmVirtual({
          tier,
          run: async () => {
            if (isAfterLimitedPublish) {
              await publish();
              uploadMock.mockClear();
            }
            await publish(NO_LIMITS);
          },
        });

        expect(uploadMock).toHaveBeenCalledOnce();
        const snapshot = MapSnapshotJson.fromJson(
          await uploadMock.mock.calls[0]![1].text(),
        );
        expect(snapshot.layers[0]!.featureCollection.features).toMatchObject([
          {
            geometry: { type: "Point", coordinates: [-73, 40] },
            properties: { notes: "A note" },
          },
        ]);
      },
    );

    it("takes no concept lease for a physical dataset that must have complete locations", async () => {
      await withWarmVirtual({
        tier,
        run: async () => {
          const result = await WorkspaceQuerySession.runQuery({
            rawSql: `SELECT notes FROM "${secondary.dataset.id}"`,
            workspaceId: dashboard.workspaceId,
            requireCompleteLocationSources: true,
          });
          expect(result.data).toEqual([{ notes: "B note" }]);
        },
      });
      expect(getConceptsMock).not.toHaveBeenCalled();
    });
  },
);

await vi.hoisted(async () => {
  await import("./dashboardVirtualConceptCacheMocks");
});
