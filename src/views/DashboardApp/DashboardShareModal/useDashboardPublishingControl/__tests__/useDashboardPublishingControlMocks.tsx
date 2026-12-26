import { renderHook } from "@testing-library/react";
import { beforeEach, vi } from "vitest";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { useDashboardPublishingControl } from "@/views/DashboardApp/DashboardShareModal/useDashboardPublishingControl/useDashboardPublishingControl";
import { PublishingControlTestWrapper } from "./PublishingControlTestWrapper";
import { createTestDashboard } from "./useDashboardPublishingControl.testFixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishDatasetsPlan } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  SlugValidationVariables,
  SlugVerdict,
} from "./useDashboardPublishingControl.testFixtures";
import type { PublishDashboardParams } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { SavedPublishSettings } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient";

type PublishingControlTestState = {
  settingsRow: SavedPublishSettings | undefined;
  settingsError: Error | null;
  publishOnSuccess:
    | ((dashboard: Dashboard.T, params: PublishDashboardParams) => void)
    | undefined;
  isPublishing: boolean;
  previewPlan: PublishDatasetsPlan | undefined;
  publishOnError: ((error: Error) => void) | undefined;
  nextSlugVerdict: SlugVerdict;
  onSlugValidated:
    | ((verdict: SlugVerdict, variables: SlugValidationVariables) => void)
    | undefined;
  deferredSlugResponses: Array<() => void>;
  isDeferringSlugResponses: boolean;
};
/** Shared values and setup for publication tests. */
export const controlState: PublishingControlTestState = {
  /** Stored publish settings row returned by the mock query. */
  settingsRow: undefined,
  /** Error returned by the mock publish settings query. */
  settingsError: null,
  /** Optional callback invoked when publish succeeds. */
  publishOnSuccess: undefined,
  /** Whether the mock publish mutation is in flight. */
  isPublishing: false,
  /** Preview publish plan returned by the mock hook. */
  previewPlan: undefined,
  /** Optional callback invoked when publish fails. */
  publishOnError: undefined,
  /** Next slug validation verdict returned by the mock mutation. */
  nextSlugVerdict: { isValid: true },
  /** Optional observer called when slug validation settles. */
  onSlugValidated: undefined,
  /** Pending deferred slug validation resolvers. */
  deferredSlugResponses: [],
  /** Whether slug validation responses are deferred. */
  isDeferringSlugResponses: false,
};

/** Shared values and setup for publication tests. */
export const publish = vi.fn<(params: PublishDashboardParams) => void>();
const SETTINGS_DATASET_ID =
  "00000000-0000-4000-8000-000000000001" as Dataset.Id;
/** Shared values and setup for publication tests. */
export const STORED_SETTINGS: PublishSettings.T = {
  version: 1,
  slices: {
    [SETTINGS_DATASET_ID]: {
      mode: "custom",
      columns: ["county", "cases"],
      rowFilters: [{ kind: "enum", columnName: "county", values: ["Alpine"] }],
    },
  },
};
/** Shared values and setup for publication tests. */
export const EDITED_SETTINGS = PublishSettings.withSlice({
  settings: STORED_SETTINGS,
  datasetId: SETTINGS_DATASET_ID,
  slice: { mode: "all_columns" },
});
/** Shared values and setup for publication tests. */
export const OPENED_AT = "2026-12-26T14:00:00Z";
/** Shared values and setup for publication tests. */
export const SAVED_AT = "2026-12-26T14:01:00Z";

vi.mock(
  "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient",
  () => {
    return {
      PublishSettingsClient: {
        useGetPublishSettings: () => {
          return [
            controlState.settingsRow,
            !controlState.settingsRow && !controlState.settingsError,
            {
              error: controlState.settingsError,
              isError: Boolean(controlState.settingsError),
              isFetching:
                !controlState.settingsRow && !controlState.settingsError,
            },
          ];
        },
      },
    };
  },
);

vi.mock(
  "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishPlan",
  () => {
    return {
      usePublishPlan: () => {
        return {
          plan: controlState.previewPlan,
          sliceDatasets: [],
          isLoading: false,
        };
      },
    };
  },
);
/** Shared values and setup for publication tests. */
export const unpublish = vi.fn();
/**
 * Hoisted because `vi.mock`'s factory runs before the module body: a plain
 * `const` would still be in its temporal dead zone when the factory reads it.
 */
const fixtureMocks0 = vi.hoisted(() => {
  return { notifyError: vi.fn() };
});

/** Shared values and setup for publication tests. */
export const { notifyError } = fixtureMocks0;
/** Shared values and setup for publication tests. */
export const onShareableLimitReached = vi.fn();

/**
 * The publish mutation's `onError`, captured from the mocked client so the
 * failure branch can be driven directly. The real path to it runs through
 * PostgREST and a snapshot transition, neither of which this hook owns.
 */

/**
 * The verdict the mocked server returns for the next slug check. Tests that
 * exercise the accepted/rejected flags set this before advancing the timers.
 */

/**
 * Withheld responses, in dispatch order, when `isDeferringSlugResponses` is
 * on. Calling them in another order is the only way to reproduce a network
 * that answers two in-flight checks out of order, which is what the
 * superseded-answer guard exists for.
 */

/**
 * Resolves synchronously so a test can observe the derived slug flags. The
 * real hook resolves asynchronously, but the flags under test depend only on
 * which slug and namespace the answer was given for, not on the timing.
 */
/** Shared values and setup for publication tests. */
export const validateSlug = vi.fn((variables: SlugValidationVariables) => {
  const verdict = controlState.nextSlugVerdict;
  const respond = (): void => {
    controlState.onSlugValidated?.(verdict, variables);
  };
  if (controlState.isDeferringSlugResponses) {
    controlState.deferredSlugResponses.push(respond);
    return;
  }
  respond();
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      usePublishDashboard: (options: {
        onError: (error: Error) => void;
        onSuccess: (
          dashboard: Dashboard.T,
          params: PublishDashboardParams,
        ) => void;
      }) => {
        controlState.publishOnSuccess = options.onSuccess;
        controlState.publishOnError = options.onError;
        return [publish, controlState.isPublishing] as const;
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
        controlState.onSlugValidated = options.onSuccess;
        return [validateSlug, false] as const;
      },
    },
  };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: fixtureMocks0.notifyError, notifySuccess: vi.fn() };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "ws-1", slug: "acme", name: "Acme" };
    },
  };
});

/** The hook needs a Lingui context for its notification copy. */
/** Shared values and setup for publication tests. */
export function renderControl({
  visibility,
  isRestricted,
}: {
  visibility: Dashboard.Visibility;
  isRestricted?: boolean;
}): ReturnType<
  typeof renderHook<ReturnType<typeof useDashboardPublishingControl>, unknown>
> {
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

beforeEach(() => {
  controlState.nextSlugVerdict = { isValid: true };
  controlState.isDeferringSlugResponses = false;
  controlState.deferredSlugResponses = [];
  controlState.settingsRow = {
    settings: PublishSettings.makeEmpty(),
    updatedAt: undefined,
  };
  controlState.settingsError = null;
  controlState.isPublishing = false;
  controlState.previewPlan = { blockers: [], warnings: [], datasets: [] };
  publish.mockReset();
  unpublish.mockClear();
  validateSlug.mockClear();
  notifyError.mockClear();
  onShareableLimitReached.mockClear();
});
