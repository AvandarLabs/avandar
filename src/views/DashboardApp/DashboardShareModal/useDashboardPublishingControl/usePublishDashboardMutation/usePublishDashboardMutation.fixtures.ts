/** A dashboard double and each publication failure with the copy it shows. */
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { MapPublishDependenciesError } from "@/clients/dashboards/DashboardClient/MapPublishDependenciesError";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { PublishPreviewStaleError } from "@/clients/dashboards/DashboardClient/PublishPreviewStaleError";
import { PublishSettingsConflictError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsConflictError";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** A dashboard with no content and the given visibility. */
export function makeDashboard(visibility: Dashboard.Visibility): Dashboard.T {
  return createPartialDoubleForTest<Dashboard.T>({
    id: "11111111-2222-4333-8444-555555555555",
    workspaceId: "ws-1",
    name: "Q3 Revenue",
    slug: undefined,
    visibility,
    isPublic: visibility === "public",
    isRestricted: false,
    config: { content: [], root: {}, zones: {} },
  });
}

/** Each error a publish can fail with, paired with the message shown. */
export const PUBLICATION_FAILURE_CASES: ReadonlyArray<[Error, string]> = [
  [
    new MapPublishInputError({
      mapId: "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id,
      mapName: "Coverage",
      cause: new Error("Internal map request details"),
    }),
    "We couldn't load what the map \"Coverage\" needs to publish. Open it in Maps to check its layers. Please try again. The published dashboard has not changed, so your new choices don't apply to it yet.",
  ],
  [
    new MapPublishInputError({
      mapId: "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id,
      cause: new Error("Internal map request details"),
    }),
    "A map could not be prepared for publishing. Open it in Maps to check its layers. Please try again. The published dashboard has not changed, so your new choices don't apply to it yet.",
  ],
  [
    new MapPublishDependenciesError({
      mapId: "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id,
      mapName: "Coverage",
      layerNames: ["County", "Clinics"],
      cause: new Error("Internal query details"),
    }),
    'The map "Coverage" can\'t be published because we can\'t check which data it uses. Open the map, then choose different data for these layers or remove them, even if they are hidden: County, Clinics. Please try again. The published dashboard has not changed, so your new choices don\'t apply to it yet.',
  ],
  [
    new PublishBlockedError([
      {
        kind: "map_shows_held_back_data",
        datasetId: "00000000-0000-4000-8000-000000000001" as Dataset.Id,
        datasetName: "Cases",
        mapName: "Coverage",
        reason: "columns",
        columnNames: ["county"],
      },
    ]),
    'The map "Coverage" shows county from "Cases", which you chose not to publish. Let the map use a dataset that holds only what may be public, take it off this dashboard, or change what you publish from "Cases". Please try again. The published dashboard has not changed, so your new choices don\'t apply to it yet.',
  ],
  [
    new Error("upload unavailable"),
    "Please try again. The published dashboard has not changed, so your new choices don't apply to it yet.",
  ],
  [
    new PublishSettingsConflictError(makeDashboard("public").id),
    "Someone else changed what this dashboard publishes, or your access changed. Close this window, open it again, and check the choices.",
  ],
  [
    new PublishPreviewStaleError(makeDashboard("public").id),
    "This dashboard changed after you opened this window. Close this window, open it again, and review what will be published.",
  ],
  [
    new PublishBlockedError([
      {
        kind: "no_columns_selected",
        datasetId: "00000000-0000-4000-8000-000000000001" as Dataset.Id,
        datasetName: "Cases",
      },
    ]),
    'Choose at least one column to publish from "Cases".',
  ],
];
