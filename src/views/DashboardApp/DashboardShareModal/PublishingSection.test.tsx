import { describe, expect, it, vi } from "vitest";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { MapPublishDependenciesError } from "@/clients/dashboards/DashboardClient/MapPublishDependenciesError";
import { MapSnapshotPublishError } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import { fireEvent, render, screen } from "@/test-utils";
import { PublishingSection } from "@/views/DashboardApp/DashboardShareModal/PublishingSection";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { useDashboardPublishingControl } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useDashboardPublishingControl";

vi.mock(
  "@/views/DashboardApp/DashboardShareModal/PublishDashboardStatus/PublishDashboardStatus",
  () => {
    return {
      PublishDashboardStatus: () => {
        return null;
      },
    };
  },
);

vi.mock(
  "@/views/DashboardApp/DashboardShareModal/VanitySlugField/VanitySlugField",
  () => {
    return {
      VanitySlugField: () => {
        return <div>Custom URL (optional)</div>;
      },
    };
  },
);

vi.mock(
  "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection",
  () => {
    return {
      PublishSliceSection: () => {
        return <div>Data scope</div>;
      },
    };
  },
);

vi.mock(
  "@/views/DashboardApp/DashboardShareModal/DashboardMapAudienceAlert/DashboardMapAudienceAlert",
  () => {
    return {
      DashboardMapAudienceAlert: () => {
        return null;
      },
    };
  },
);

vi.mock(
  "@/views/DashboardApp/DashboardShareModal/PublishMapLayersPreview/PublishMapLayersPreview",
  () => {
    return {
      PublishMapLayersPreview: () => {
        return <div>Map layers preview</div>;
      },
    };
  },
);

function _makePublishing(
  visibility: Dashboard.Visibility = "draft",
): ReturnType<typeof useDashboardPublishingControl> {
  return {
    currentDashboard: { id: "dash-1", visibility } as Dashboard.T,
    targetVisibility: visibility === "draft" ? "workspace" : visibility,
    actionKind: "publish_workspace",
    isBusy: false,
    shareUrls: {
      vanity: "https://example.test/d/first-dash",
      canonical: "https://example.test/d/dash-1",
      pathPrefix: "https://example.test/d/",
    },
    slugInput: "first-dash",
    normalisedSlug: "first-dash",
    hasPendingSlugCheck: false,
    isSlugAccepted: true,
    isSlugRejected: false,
    slugErrorMessage: undefined,
    onSlugInputChange: vi.fn(),
    publishSettings: PublishSettings.makeEmpty(),
    settingsStatus: "ready",
    sliceDatasets: [],
    hasConfiguredDatasets: false,
    publishPlan: undefined,
    chartPublishPlan: undefined,
    isPublishPlanLoading: false,
    publishPreviewIssue: undefined,
    mapEditorColumnsStatus: "ready",
    onRetryMapEditorColumns: vi.fn(),
    onRetryPublishPreview: vi.fn(),
    onPublishSettingsChange: vi.fn(),
    onGeneralAccessChange: vi.fn(),
    onPrimaryAction: vi.fn(),
  } as ReturnType<typeof useDashboardPublishingControl>;
}

describe("PublishingSection", () => {
  it("hides data scope inside a collapsed Advanced options accordion", async () => {
    render(<PublishingSection publishing={_makePublishing()} />);

    expect(
      screen.getByRole("button", { name: "Advanced options" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Data scope")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));

    expect(await screen.findByText("Data scope")).toBeInTheDocument();
  });

  it("shows a data warning before the author opens Advanced options", () => {
    render(
      <PublishingSection
        publishing={{
          ..._makePublishing("public"),
          publishPlan: {
            blockers: [],
            datasets: [],
            warnings: [
              {
                kind: "held_back_columns",
                blockId: "chart",
                chartName: "Cases by county",
                datasetId: "00000000-0000-4000-8000-000000000001" as Dataset.Id,
                datasetName: "Cases",
                columnNames: ["county"],
              },
            ],
          },
        }}
      />,
    );

    expect(
      screen.getByText(
        '"Cases by county" uses county from "Cases". People who open the published dashboard won\'t see that data.',
      ),
    ).toBeInTheDocument();
  });

  it.each([
    [
      { kind: "chart_data" } as const,
      "We couldn't load the data needed to check what this dashboard will publish.",
    ],
    [
      {
        kind: "map_data",
        error: new Error("internal map request details"),
      } as const,
      "A map could not be prepared for publishing. Open it in Maps to check its layers.",
    ],
    [
      {
        kind: "map_data",
        error: new MapSnapshotPublishError({
          reason: "filtersNoLongerApply",
          mapId: "00000000-0000-4000-8000-000000000002" as AvaMap.Id,
          mapName: "Coverage",
          layerNames: ["County"],
        }),
      } as const,
      'The map "Coverage" has filters that no longer match its data. Open the map and fix them before publishing.',
    ],
    [
      {
        kind: "map_data",
        error: new MapPublishDependenciesError({
          mapId: "00000000-0000-4000-8000-000000000002" as AvaMap.Id,
          mapName: "Coverage",
          layerNames: ["County"],
        }),
      } as const,
      "The map \"Coverage\" can't be published because we can't check which data it uses. Open the map, then choose different data for these layers or remove them, even if they are hidden: County.",
    ],
  ])(
    "shows actionable preview feedback for %j",
    (publishPreviewIssue, message) => {
      const onRetryPublishPreview = vi.fn();
      render(
        <PublishingSection
          publishing={{
            ..._makePublishing("public"),
            publishPreviewIssue,
            onRetryPublishPreview,
          }}
        />,
      );

      expect(screen.getByText(message)).toBeInTheDocument();
      expect(
        screen.queryByText(/internal map request details/u),
      ).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(onRetryPublishPreview).toHaveBeenCalledTimes(1);
    },
  );

  it("does not show a direct link before the dashboard is published", () => {
    render(<PublishingSection publishing={_makePublishing("draft")} />);

    expect(screen.queryByText("Direct link")).toBeNull();
  });

  it("does not show a Direct link row after publish", () => {
    render(<PublishingSection publishing={_makePublishing("workspace")} />);

    expect(screen.queryByText("Direct link")).toBeNull();
  });

  it("keeps the standalone custom URL field before publish", () => {
    render(<PublishingSection publishing={_makePublishing("draft")} />);

    expect(screen.getByText("Custom URL (optional)")).toBeInTheDocument();
  });

  it("hides the standalone custom URL field after publish", () => {
    render(<PublishingSection publishing={_makePublishing("workspace")} />);

    expect(screen.queryByText("Custom URL (optional)")).toBeNull();
  });

  it("previews the published map layers for a public publish", async () => {
    render(<PublishingSection publishing={_makePublishing("public")} />);

    fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));

    expect(await screen.findByText("Map layers preview")).toBeInTheDocument();
  });

  it("does not preview map layers for a workspace publish", async () => {
    render(<PublishingSection publishing={_makePublishing("workspace")} />);

    fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));

    expect(await screen.findByText("Data scope")).toBeInTheDocument();
    expect(screen.queryByText("Map layers preview")).toBeNull();
  });
});
