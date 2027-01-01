import { I18nProvider } from "@lingui/react";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { PublishPreviewStaleError } from "@/clients/dashboards/DashboardClient/PublishPreviewStaleError";
import { PublishSettingsConflictError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsConflictError";
import { MapPublishInputError } from "@/clients/maps/MapSnapshot/MapPublishInputError";
import { MapSnapshotPublishError } from "@/clients/maps/MapSnapshot/MapSnapshotPublishError";
import { IncompleteLocationSourcesError } from "@/clients/qetl/QueryMediator/datasetLocations/assertCompleteLocationSources/assertCompleteLocationSources";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { i18n } from "@/i18n/i18n";
import { notifyError } from "@/utils/notifications/notify";
import { usePublishDashboardMutation } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/usePublishDashboardMutation/usePublishDashboardMutation";
import { useUnpublishDashboardMutation } from "../useUnpublishDashboardMutation";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

const INCOMPLETE_LOCATIONS_COPY =
  "Nothing new was published because locations for some of the data this dashboard uses could not be read. Check your internet connection, then publish again. If it still fails, check the location settings for that data.";

const invalidate = vi.hoisted(() => {
  return vi.fn().mockResolvedValue(undefined);
});
vi.mock("@tanstack/react-router", () => {
  return {
    useRouter: () => {
      return { invalidate };
    },
  };
});

const { logEventMock } = vi.hoisted(() => {
  return { logEventMock: vi.fn() };
});

let unpublishOnSuccess: ((updatedDashboard: Dashboard.T) => void) | undefined;
let publishOnSuccess: ((updatedDashboard: Dashboard.T) => void) | undefined;
let publishOnError: ((error: Error) => void) | undefined;

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      useUnpublishDashboard: (options: {
        onSuccess: (updatedDashboard: Dashboard.T) => void;
      }) => {
        unpublishOnSuccess = options.onSuccess;
        return [vi.fn(), false] as const;
      },
      usePublishDashboard: (options: {
        onSuccess: (updatedDashboard: Dashboard.T) => void;
        onError: (error: Error) => void;
      }) => {
        publishOnSuccess = options.onSuccess;
        publishOnError = options.onError;
        return [vi.fn(), false] as const;
      },
    },
  };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return {
    AnalyticsClient: { logEvent: logEventMock },
  };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn(), notifySuccess: vi.fn() };
});

function makeDashboard(visibility: Dashboard.Visibility): Dashboard.T {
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

function TestWrapper({ children }: Readonly<{ children: ReactNode }>) {
  return <I18nProvider i18n={i18n}>{children}</I18nProvider>;
}

describe("usePublishDashboardMutation", () => {
  beforeEach(() => {
    logEventMock.mockClear();
    invalidate.mockClear();
    vi.mocked(notifyError).mockClear();
    unpublishOnSuccess = undefined;
    publishOnSuccess = undefined;
    publishOnError = undefined;
  });

  it.each(["stale", "success", "ordinary"])(
    "refreshes the edit route for %s",
    (outcome) => {
      renderHook(
        () => {
          return usePublishDashboardMutation({
            currentDashboard: makeDashboard("draft"),
            onPublished: vi.fn(),
            onShareableLimitReached: vi.fn(),
          });
        },
        { wrapper: TestWrapper },
      );
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      if (outcome === "stale") {
        publishOnError?.(
          new PublishPreviewStaleError(makeDashboard("draft").id),
        );
      } else if (outcome === "success") {
        publishOnSuccess?.(makeDashboard("public"));
      } else {
        publishOnError?.(new Error("upload unavailable"));
      }
      if (outcome === "ordinary") {
        expect(invalidate).not.toHaveBeenCalled();
      } else {
        expect(invalidate).toHaveBeenCalledOnce();
        const firstCall = invalidate.mock.calls[0]?.[0] as {
          filter: (match: { routeId: string }) => boolean;
        };
        const { filter } = firstCall;
        expect(
          filter({
            routeId: "/_auth/$workspaceSlug/dashboards/edit/$dashboardId",
          }),
        ).toBe(true);
        expect(filter({ routeId: "/other" })).toBe(false);
      }
      consoleError.mockRestore();
    },
  );

  it("refreshes the edit route after unpublishing", () => {
    renderHook(
      () => {
        return useUnpublishDashboardMutation({
          currentDashboard: makeDashboard("public"),
          onUnpublished: vi.fn(),
        });
      },
      { wrapper: TestWrapper },
    );
    unpublishOnSuccess?.(makeDashboard("draft"));
    expect(invalidate).toHaveBeenCalledOnce();
    const firstCall = invalidate.mock.calls[0]?.[0] as {
      filter: (match: { routeId: string }) => boolean;
    };
    const { filter } = firstCall;
    expect(
      filter({ routeId: "/_auth/$workspaceSlug/dashboards/edit/$dashboardId" }),
    ).toBe(true);
    expect(filter({ routeId: "/other" })).toBe(false);
  });

  it("names the map whose filters no longer apply when a publish is refused", () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {
        return undefined;
      });
    _renderPublishMutation(makeDashboard("draft"));

    publishOnError?.(
      new MapSnapshotPublishError({
        reason: "filtersNoLongerApply",
        mapId: "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id,
        mapName: "Coverage risk",
        layerNames: ["Cases"],
      }),
    );

    expect(notifyError).toHaveBeenCalledWith({
      title: "Could not publish dashboard",
      message:
        'The map "Coverage risk" has filters that no longer match its data. Open the map and fix them before publishing.',
    });
    consoleErrorSpy.mockRestore();
  });

  it("tells a publisher who cannot edit a map to ask its editor", () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {
        return undefined;
      });
    _renderPublishMutation(makeDashboard("draft"));

    publishOnError?.(
      new MapSnapshotPublishError({
        reason: "cannotEditMap",
        mapId: "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id,
        mapName: "Coverage risk",
        layerNames: [],
      }),
    );

    expect(notifyError).toHaveBeenCalledWith({
      title: "Could not publish dashboard",
      message:
        'Only someone who can edit the map "Coverage risk" can publish it. Ask an editor of the map to publish this dashboard.',
    });
    consoleErrorSpy.mockRestore();
  });

  it("names the map and layers to recolor when a map is colored by a private column", () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {
        return undefined;
      });
    renderHook(
      () => {
        return usePublishDashboardMutation({
          currentDashboard: makeDashboard("draft"),
          onPublished: vi.fn(),
          onShareableLimitReached: vi.fn(),
        });
      },
      { wrapper: TestWrapper },
    );

    publishOnError?.(
      new MapSnapshotPublishError({
        reason: "colorsByPrivateColumn",
        mapId: "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id,
        mapName: "Coverage risk",
        layerNames: ["Cases", "Clinics"],
      }),
    );

    expect(notifyError).toHaveBeenCalledWith({
      title: "Could not publish dashboard",
      message:
        'The map "Coverage risk" is colored by a column that is never published, such as an exact location or a place\'s ID. Before publishing, open the map and choose another color column for: Cases, Clinics.',
    });
    consoleErrorSpy.mockRestore();
  });

  function _renderPublishMutation(dashboard: Dashboard.T): void {
    renderHook(
      () => {
        return usePublishDashboardMutation({
          currentDashboard: dashboard,
          onPublished: vi.fn(),
          onShareableLimitReached: vi.fn(),
        });
      },
      { wrapper: TestWrapper },
    );
  }

  it("names the map and layers to change when a hidden column sets both size and color", () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {
        return undefined;
      });
    _renderPublishMutation(makeDashboard("draft"));

    publishOnError?.(
      new MapSnapshotPublishError({
        reason: "sizesAndColorsByHiddenColumn",
        mapId: "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id,
        mapName: "Coverage risk",
        layerNames: ["Cases", "Clinics"],
      }),
    );

    expect(notifyError).toHaveBeenCalledWith({
      title: "Could not publish dashboard",
      message:
        'The map "Coverage risk" uses the same column for symbol size and color, but the popup leaves that column out, so publishing would reveal its values. Before publishing, open the map and use different columns for size and color, or include the column in the popup if its values can be public. Layers to change: Cases, Clinics.',
    });
    consoleErrorSpy.mockRestore();
  });

  it.each([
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
  ])("explains a publication failure (%s)", (error, message) => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    _renderPublishMutation(makeDashboard("public"));

    publishOnError?.(error);

    expect(notifyError).toHaveBeenCalledWith({
      title: "Could not publish dashboard",
      message,
    });
    consoleError.mockRestore();
  });

  it.each(["draft", "public"] as const)(
    "says why incomplete locations stopped a %s publish",
    (visibility) => {
      const error = new IncompleteLocationSourcesError();
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      _renderPublishMutation(makeDashboard(visibility));

      publishOnError?.(error);

      expect(notifyError).toHaveBeenCalledExactlyOnceWith({
        title: "Could not publish dashboard",
        message: INCOMPLETE_LOCATIONS_COPY,
      });
      expect(consoleError).toHaveBeenCalledWith(error);
      consoleError.mockRestore();
    },
  );

  it("reports only the map guidance when publishing a draft", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    _renderPublishMutation(makeDashboard("draft"));
    publishOnError?.(
      new MapPublishInputError({
        mapId: "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id,
      }),
    );

    expect(notifyError).toHaveBeenCalledWith({
      title: "Could not publish dashboard",
      message:
        "A map could not be prepared for publishing. Open it in Maps to check its layers.",
    });
    consoleError.mockRestore();
  });

  it("announces dashboard.published on the first publish from draft", () => {
    const listener = vi.fn();
    const unsubscribe = NuxEvents.subscribe(listener);
    const draft = makeDashboard("draft");
    const published = makeDashboard("workspace");

    _renderPublishMutation(draft);

    publishOnSuccess?.(published);

    expect(listener).toHaveBeenCalledWith({
      name: "dashboard.published",
      payload: { dashboardId: published.id },
    });
    unsubscribe();
  });

  it("does not announce dashboard.published when republishing", () => {
    const listener = vi.fn();
    const unsubscribe = NuxEvents.subscribe(listener);
    const workspace = makeDashboard("workspace");
    const republished = { ...workspace, slug: "q3-revenue" };

    _renderPublishMutation(workspace);

    publishOnSuccess?.(republished);

    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });
});
