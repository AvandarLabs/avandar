import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { PublishSettingsConflictError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsConflictError";
import { PublishSettingsUnreadableError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsUnreadableError";
import { useDashboardPublishingControl } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useDashboardPublishingControl";
import { PublishingControlTestWrapper } from "./PublishingControlTestWrapper";
import { createTestDashboard } from "./useDashboardPublishingControl.testFixtures";
import type { PublishDashboardParams } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { SavedPublishSettings } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  SlugValidationVariables,
  SlugVerdict,
} from "./useDashboardPublishingControl.testFixtures";

const publish = vi.fn<(params: PublishDashboardParams) => void>();
const SETTINGS_DATASET_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const STORED_SETTINGS: PublishSettings.T = {
  version: 1,
  slices: {
    [SETTINGS_DATASET_ID]: {
      mode: "custom",
      columns: ["county", "cases"],
      rowFilters: [{ kind: "enum", columnName: "county", values: ["Alpine"] }],
    },
  },
};
const EDITED_SETTINGS = PublishSettings.withSlice({
  settings: STORED_SETTINGS,
  datasetId: SETTINGS_DATASET_ID,
  slice: { mode: "all_columns" },
});
const OPENED_AT = "2026-12-26T14:00:00Z";
const SAVED_AT = "2026-12-26T14:01:00Z";
let settingsRow: SavedPublishSettings | undefined;
let settingsError: Error | null;
let publishOnSuccess: ((dashboard: Dashboard.T, params: PublishDashboardParams) => void) | undefined;
let isPublishing = false;
let previewPlan: { blockers: []; warnings: []; datasets: [] } | undefined;

vi.mock("@/clients/dashboards/PublishSettingsClient/PublishSettingsClient", () => {
  return {
    PublishSettingsClient: {
      useGetPublishSettings: () => {
        return [settingsRow, !settingsRow && !settingsError, {
          error: settingsError,
          isError: Boolean(settingsError),
          isFetching: !settingsRow && !settingsError,
        }];
      },
    },
  };
});

vi.mock("@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishPlan", () => {
  return {
    usePublishPlan: () => {
      return { plan: previewPlan, sliceDatasets: [], isLoading: false };
    },
  };
});
const unpublish = vi.fn();
/**
 * Hoisted because `vi.mock`'s factory runs before the module body: a plain
 * `const` would still be in its temporal dead zone when the factory reads it.
 */
const { notifyError } = vi.hoisted(() => {
  return { notifyError: vi.fn() };
});
const onShareableLimitReached = vi.fn();

/**
 * The publish mutation's `onError`, captured from the mocked client so the
 * failure branch can be driven directly. The real path to it runs through
 * PostgREST and a snapshot transition, neither of which this hook owns.
 */
let publishOnError: ((error: Error) => void) | undefined;

/**
 * The verdict the mocked server returns for the next slug check. Tests that
 * exercise the accepted/rejected flags set this before advancing the timers.
 */
let nextSlugVerdict: SlugVerdict = { isValid: true };
let onSlugValidated:
  | ((verdict: SlugVerdict, variables: SlugValidationVariables) => void)
  | undefined;

/**
 * Withheld responses, in dispatch order, when `isDeferringSlugResponses` is
 * on. Calling them in another order is the only way to reproduce a network
 * that answers two in-flight checks out of order, which is what the
 * superseded-answer guard exists for.
 */
let deferredSlugResponses: Array<() => void> = [];
let isDeferringSlugResponses = false;

/**
 * Resolves synchronously so a test can observe the derived slug flags. The
 * real hook resolves asynchronously, but the flags under test depend only on
 * which slug and namespace the answer was given for, not on the timing.
 */
const validateSlug = vi.fn((variables: SlugValidationVariables) => {
  const verdict = nextSlugVerdict;
  const respond = (): void => {
    onSlugValidated?.(verdict, variables);
  };
  if (isDeferringSlugResponses) {
    deferredSlugResponses.push(respond);
    return;
  }
  respond();
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      usePublishDashboard: (options: {
        onError: (error: Error) => void;
        onSuccess: (dashboard: Dashboard.T, params: PublishDashboardParams) => void;
      }) => {
        publishOnSuccess = options.onSuccess;
        publishOnError = options.onError;
        return [publish, isPublishing] as const;
      },
      useUnpublishDashboard: () => {
        return [unpublish, false] as const;
      },
      useValidateDashboardSlug: (options: {
        onSuccess: (
          verdict: SlugVerdict,
          variables: SlugValidationVariables,
        ) => void;
      }) => {
        onSlugValidated = options.onSuccess;
        return [validateSlug, false] as const;
      },
    },
  };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError, notifySuccess: vi.fn() };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "ws-1", slug: "acme", name: "Acme" };
    },
  };
});

/** The hook needs a Lingui context for its notification copy. */
function renderControl({
  visibility,
  isRestricted,
}: {
  visibility: Dashboard.Visibility;
  isRestricted?: boolean;
}) {
  return renderHook(
    () => {
      return useDashboardPublishingControl({
        dashboard: createTestDashboard(visibility, { isRestricted }),
        onShareableLimitReached,
      });
    },
    { wrapper: PublishingControlTestWrapper },
  );
}

describe("useDashboardPublishingControl", () => {
  beforeEach(() => {
    nextSlugVerdict = { isValid: true };
    isDeferringSlugResponses = false;
    deferredSlugResponses = [];
    settingsRow = { settings: PublishSettings.makeEmpty(), updatedAt: undefined };
    settingsError = null;
    isPublishing = false;
    previewPlan = { blockers: [], warnings: [], datasets: [] };
    publish.mockReset();
    unpublish.mockClear();
    validateSlug.mockClear();
    notifyError.mockClear();
    onShareableLimitReached.mockClear();
  });

  it("opens with the stored choices and uses them for republishing", () => {
    settingsRow = { settings: STORED_SETTINGS, updatedAt: OPENED_AT };
    const { result } = renderControl({ visibility: "public" });

    expect(result.current.publishSettings).toEqual(STORED_SETTINGS);
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toEqual({
      settings: STORED_SETTINGS,
      expectedUpdatedAt: OPENED_AT,
      onSaved: expect.any(Function),
    });
  });

  it("uses the saved choices and their version on the next publish and on reopening", () => {
    settingsRow = { settings: STORED_SETTINGS, updatedAt: OPENED_AT };
    const { result, unmount } = renderControl({ visibility: "public" });
    const savedRow = { settings: EDITED_SETTINGS, updatedAt: SAVED_AT };
    publish.mockImplementationOnce((params) => {
      params.publishSettings?.onSaved?.(savedRow);
      publishOnSuccess?.(createTestDashboard("public"), params);
    });

    act(() => {
      result.current.onPublishSettingsChange(EDITED_SETTINGS);
    });
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: OPENED_AT,
    });
    expect(result.current.publishSettings).toEqual(EDITED_SETTINGS);

    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: SAVED_AT,
    });

    unmount();
    settingsRow = savedRow;
    const reopened = renderControl({ visibility: "public" });
    expect(reopened.result.current.publishSettings).toEqual(EDITED_SETTINGS);
    act(() => {
      reopened.result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: SAVED_AT,
    });
  });

  it("keeps a newer edit after a publication succeeds", () => {
    settingsRow = { settings: STORED_SETTINGS, updatedAt: OPENED_AT };
    const { result, rerender } = renderControl({ visibility: "public" });

    act(() => {
      result.current.onPrimaryAction();
    });
    const submitted = publish.mock.lastCall?.[0];
    if (!submitted) {
      throw new Error("Expected a publication request");
    }
    isPublishing = true;
    rerender();
    expect(result.current.isBusy).toBe(true);

    act(() => {
      submitted.publishSettings?.onSaved?.({ settings: STORED_SETTINGS, updatedAt: SAVED_AT });
      result.current.onPublishSettingsChange(EDITED_SETTINGS);
    });
    act(() => {
      publishOnSuccess?.(createTestDashboard("public"), submitted);
    });
    expect(result.current.publishSettings).toEqual(EDITED_SETTINGS);

    isPublishing = false;
    rerender();
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: SAVED_AT,
    });
  });

  it("requires a completed preview to publish and allows unpublishing", () => {
    previewPlan = undefined;
    const { result } = renderControl({ visibility: "public" });

    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).not.toHaveBeenCalled();

    act(() => {
      result.current.onGeneralAccessChange("private");
    });
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(unpublish).toHaveBeenCalledTimes(1);
  });

  it("retries an upload with the version saved by the dialog", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    settingsRow = { settings: STORED_SETTINGS, updatedAt: OPENED_AT };
    const { result } = renderControl({ visibility: "public" });
    publish.mockImplementationOnce((params) => {
      params.publishSettings?.onSaved?.({ settings: EDITED_SETTINGS, updatedAt: SAVED_AT });
      publishOnError?.(new Error("upload unavailable"));
    });

    act(() => {
      result.current.onPublishSettingsChange(EDITED_SETTINGS);
    });
    act(() => {
      result.current.onPrimaryAction();
    });

    expect(result.current.publishSettings).toEqual(EDITED_SETTINGS);
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: SAVED_AT,
    });
    consoleError.mockRestore();
  });

  it("retries a conflict with the version the author opened", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    settingsRow = { settings: STORED_SETTINGS, updatedAt: OPENED_AT };
    const { result, rerender } = renderControl({ visibility: "public" });
    publish.mockImplementationOnce((params) => {
      publishOnError?.(new PublishSettingsConflictError(params.dashboardId));
    });

    act(() => {
      result.current.onPublishSettingsChange(EDITED_SETTINGS);
    });
    act(() => {
      result.current.onPrimaryAction();
    });
    settingsRow = { settings: PublishSettings.makeEmpty(), updatedAt: SAVED_AT };
    rerender();
    act(() => {
      result.current.onPrimaryAction();
    });

    expect(publish.mock.lastCall?.[0].publishSettings).toMatchObject({
      settings: EDITED_SETTINGS,
      expectedUpdatedAt: OPENED_AT,
    });
    consoleError.mockRestore();
  });

  it.each([
    { settingsStatus: "loading", error: null },
    { settingsStatus: "failed", error: new Error("settings unavailable") },
    { settingsStatus: "newer_version", error: new PublishSettingsUnreadableError("newer_version") },
  ])("requires readable settings to publish ($settingsStatus)", ({ settingsStatus, error }) => {
    settingsRow = undefined;
    settingsError = error;
    const { result } = renderControl({ visibility: "public" });

    expect(result.current.settingsStatus).toBe(settingsStatus);
    expect(result.current.publishSettings).toBeUndefined();
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it("starts with the target equal to the persisted visibility", () => {
    const { result } = renderControl({ visibility: "public" });
    expect(result.current.targetVisibility).toBe("public");
    expect(result.current.actionKind).toBe("republish");
  });

  // New dashboards are `visibility: draft` with `is_restricted` defaulting
  // false, so General access already shows "Anyone in Dashboards". The publish
  // target has to match that on open: otherwise Publish stays disabled until
  // the user re-selects the option that is already selected.
  it("opens a workspace-shared draft ready to publish to the workspace", () => {
    const { result } = renderControl({
      visibility: "draft",
      isRestricted: false,
    });
    expect(result.current.targetVisibility).toBe("workspace");
    expect(result.current.actionKind).toBe("publish_workspace");
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({ visibility: "workspace" }),
    );
  });

  it("publishes to the workspace when the target is workspace", () => {
    const { result } = renderControl({ visibility: "draft" });
    act(() => {
      result.current.onGeneralAccessChange("workspace");
    });
    expect(result.current.actionKind).toBe("publish_workspace");
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({ visibility: "workspace" }),
    );
    expect(unpublish).not.toHaveBeenCalled();
  });

  it("unpublishes when the target is draft and the dashboard is published", () => {
    const { result } = renderControl({ visibility: "workspace" });
    act(() => {
      result.current.onGeneralAccessChange("private");
    });
    expect(result.current.actionKind).toBe("unpublish");
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(unpublish).toHaveBeenCalledWith(
      expect.objectContaining({
        dashboardId: createTestDashboard("workspace").id,
      }),
    );
    expect(publish).not.toHaveBeenCalled();
  });

  it("does nothing when there is no audience to publish to", () => {
    const { result } = renderControl({
      visibility: "draft",
      isRestricted: true,
    });
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).not.toHaveBeenCalled();
    expect(unpublish).not.toHaveBeenCalled();
  });

  it("re-validates the slug against the new namespace when the target changes", () => {
    vi.useFakeTimers();
    const { result } = renderControl({ visibility: "draft" });

    act(() => {
      result.current.onSlugInputChange("q3-revenue");
      result.current.onGeneralAccessChange("workspace");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(validateSlug).toHaveBeenLastCalledWith(
      expect.objectContaining({ slug: "q3-revenue", visibility: "workspace" }),
    );

    act(() => {
      result.current.onGeneralAccessChange("public");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(validateSlug).toHaveBeenLastCalledWith(
      expect.objectContaining({ slug: "q3-revenue", visibility: "public" }),
    );
    vi.useRealTimers();
  });

  it("skips validation entirely for a draft target, which has no URL", () => {
    vi.useFakeTimers();
    validateSlug.mockClear();
    const { result } = renderControl({ visibility: "workspace" });
    act(() => {
      result.current.onSlugInputChange("q3-revenue");
      result.current.onGeneralAccessChange("private");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(validateSlug).not.toHaveBeenCalled();
    // The check never runs, so nothing may report it as outstanding: a
    // permanently pending flag is a spinner that can never resolve and would
    // disable the very Unpublish button the user is reaching for.
    expect(result.current.hasPendingSlugCheck).toBe(false);
    expect(result.current.isSlugAccepted).toBe(false);
    expect(result.current.isSlugRejected).toBe(false);
    expect(result.current.slugErrorMessage).toBeUndefined();
    vi.useRealTimers();
  });

  it("refuses to publish over a slug the server has rejected", () => {
    vi.useFakeTimers();
    nextSlugVerdict = { isValid: false, reason: "taken" };
    const { result } = renderControl({ visibility: "draft" });
    act(() => {
      result.current.onSlugInputChange("q3-revenue");
      result.current.onGeneralAccessChange("workspace");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.isSlugRejected).toBe(true);
    // The rejection has to reach the user as words, not just as a disabled
    // button: without the reason, the field simply refuses to work.
    expect(result.current.slugErrorMessage).toMatch(/taken/i);

    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("still unpublishes when the slug in the field is rejected", () => {
    vi.useFakeTimers();
    nextSlugVerdict = { isValid: false, reason: "taken" };
    const { result } = renderControl({ visibility: "workspace" });
    act(() => {
      result.current.onSlugInputChange("q3-revenue");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    act(() => {
      result.current.onGeneralAccessChange("private");
    });
    act(() => {
      result.current.onPrimaryAction();
    });
    // A slug the user is discarding must not block the unpublish.
    expect(unpublish).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("stops reporting a verdict as current once the namespace changes", () => {
    vi.useFakeTimers();
    const { result } = renderControl({ visibility: "draft" });
    act(() => {
      result.current.onSlugInputChange("q3-revenue");
      result.current.onGeneralAccessChange("workspace");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.isSlugAccepted).toBe(true);

    act(() => {
      result.current.onGeneralAccessChange("public");
    });
    // The workspace answer says nothing about the public namespace, where the
    // slug may well be taken, so the honest state here is pending.
    expect(result.current.isSlugAccepted).toBe(false);
    expect(result.current.hasPendingSlugCheck).toBe(true);
    vi.useRealTimers();
  });

  // Two checks in flight and the network answers the OLDER one last. Writing
  // that superseded answer would point `lastValidatedSlug` at a slug the field
  // no longer holds, and nothing is left in flight to correct it: the field
  // spins forever and `onPrimaryAction` silently refuses to publish.
  it("ignores a slug answer that a later keystroke has superseded", () => {
    vi.useFakeTimers();
    isDeferringSlugResponses = true;
    const { result } = renderControl({ visibility: "draft" });

    act(() => {
      result.current.onGeneralAccessChange("workspace");
      result.current.onSlugInputChange("q3-rev");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    act(() => {
      result.current.onSlugInputChange("q3-revenue");
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(validateSlug).toHaveBeenCalledTimes(2);

    // Newest answer first, then the one it superseded.
    act(() => {
      deferredSlugResponses[1]?.();
    });
    expect(result.current.isSlugAccepted).toBe(true);
    act(() => {
      deferredSlugResponses[0]?.();
    });

    expect(result.current.isSlugAccepted).toBe(true);
    expect(result.current.hasPendingSlugCheck).toBe(false);
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  // The UI gate is optimistic while its permission query is in flight, and the
  // count it caches is workspace-wide while the exemption is per dashboard, so
  // a publish elsewhere can leave it stale. These two pin what happens when the
  // database is therefore the thing that says no.
  it("reports the plan limit to its caller instead of a generic failure", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    renderControl({ visibility: "draft" });
    act(() => {
      publishOnError?.(
        Object.assign(
          new Error(
            "This workspace's plan allows 1 shared or public dashboard(s)",
          ),
          {
            name: "PostgrestError",
            code: "42501",
            details: null,
            hint: "shareable_dashboard_limit",
          },
        ),
      );
    });
    expect(onShareableLimitReached).toHaveBeenCalledTimes(1);
    // "Please try again" would be false: no retry succeeds on this plan.
    expect(notifyError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("shows the generic failure for a publish error on a draft", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    renderControl({ visibility: "draft" });
    act(() => {
      publishOnError?.(new Error("network unreachable"));
    });
    expect(onShareableLimitReached).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });
});
