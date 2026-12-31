import { modals, ModalsProvider } from "@mantine/modals";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { selectGeneralAccess } from "@/components/permissions/ShareResourceModal/__tests__/ShareResourceModal.testHelpers";
import { ShareResourceModalTestMocks } from "@/components/permissions/ShareResourceModal/__tests__/ShareResourceModal.testMocks";
import { DEFAULT_MODAL_PROPS } from "@/config/Theme";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@/test-utils";
import { DashboardShareModal } from "@/views/DashboardApp/DashboardShareModal/DashboardShareModal";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishDashboardParams } from "@/clients/dashboards/DashboardClient/DashboardClient.types";

/** The dashboard whose share modal these tests open. */
export const DASHBOARD_ID = "11111111-2222-4333-8444-555555555555";

type SlugCheckVariables = { slug: string; visibility: Dashboard.Visibility };

/** Records what the footer sends when it publishes. */
export const publish = vi.fn<(params: PublishDashboardParams) => void>();
/** Records what the footer sends when it unpublishes. */
export const unpublish = vi.fn<(params: { dashboardId: string }) => void>();

const dashboardState: { current: Dashboard.T | undefined } = {
  current: undefined,
};

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      usePublishDashboard: () => {
        return [publish, false] as const;
      },
      useUnpublishDashboard: (options: {
        onSuccess: (dashboard: Dashboard.T) => void;
      }) => {
        return [
          (params: { dashboardId: string }): void => {
            unpublish(params);
            if (dashboardState.current) {
              options.onSuccess({
                ...dashboardState.current,
                visibility: "draft",
              });
            }
          },
          false,
        ] as const;
      },
      useValidateDashboardSlug: (options: {
        onSuccess: (
          verdict: { isValid: true },
          variables: SlugCheckVariables,
        ) => void;
      }) => {
        return [
          (variables: SlugCheckVariables): void => {
            options.onSuccess({ isValid: true }, variables);
          },
          false,
        ] as const;
      },
    },
  };
});

vi.mock(
  "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient",
  () => {
    const savedSettings = {
      settings: PublishSettings.makeEmpty(),
      updatedAt: undefined,
    };
    return {
      PublishSettingsClient: {
        useGetPublishSettings: () => {
          return [savedSettings, false, { isError: false, isFetching: false }];
        },
      },
    };
  },
);

vi.mock(
  "@/views/DashboardApp/DashboardShareModal/usePublishPlan/usePublishPlan",
  () => {
    const plan = { blockers: [], warnings: [], datasets: [] };
    return {
      usePublishPlan: () => {
        return { plan, sliceDatasets: [], isLoading: false };
      },
    };
  },
);

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      useGetAll: () => {
        return [[], false];
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: () => {
        return [[], false];
      },
    },
  };
});

vi.mock("@/clients/permissions/ResourceShareClient", async () => {
  const { ShareResourceModalTestMocks: testMocks } =
    await import("@/components/permissions/ShareResourceModal/__tests__/ShareResourceModal.testMocks");
  return testMocks.makeResourceShareClientModule();
});

vi.mock("@/clients/WorkspaceClient", async () => {
  const { ShareResourceModalTestMocks: testMocks } =
    await import("@/components/permissions/ShareResourceModal/__tests__/ShareResourceModal.testMocks");
  return testMocks.makeWorkspaceClientModule();
});

vi.mock("@/clients/permissions/PermissionsClient", async () => {
  const { ShareResourceModalTestMocks: testMocks } =
    await import("@/components/permissions/ShareResourceModal/__tests__/ShareResourceModal.testMocks");
  return {
    PermissionsClient: {
      ...testMocks.makePermissionsClientModule().PermissionsClient,
      useGetResourceEffectiveRole: () => {
        return ["admin", false, { isError: false }] as const;
      },
    },
  };
});

vi.mock("@/clients/SubscriptionPermissionsClient", () => {
  return {
    SubscriptionPermissionsClient: {
      useCanPublishShareableDashboard: () => {
        return [{ allowed: true }, false] as const;
      },
    },
  };
});

vi.mock("@/hooks/permissions/useHasPermission/useHasPermission", () => {
  return {
    useHasPermission: (): boolean => {
      return true;
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", async () => {
  const { ShareResourceModalTestMocks: testMocks } =
    await import("@/components/permissions/ShareResourceModal/__tests__/ShareResourceModal.testMocks");
  return testMocks.makeCurrentWorkspaceModule();
});

vi.mock("@/hooks/users/useCurrentUser", async () => {
  const { ShareResourceModalTestMocks: testMocks } =
    await import("@/components/permissions/ShareResourceModal/__tests__/ShareResourceModal.testMocks");
  return testMocks.makeCurrentUserModule();
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn(), notifySuccess: vi.fn() };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

/** Opens the share modal through the modals manager, the way the app does. */
export async function openShareModal(
  options: Readonly<{
    slug: string | undefined;
    visibility?: Dashboard.Visibility;
  }>,
): Promise<void> {
  const dashboard = createPartialDoubleForTest<Dashboard.T>({
    id: DASHBOARD_ID,
    workspaceId: "workspace-id-1",
    ownerId: "user-owner",
    name: "Q3 Revenue",
    slug: options.slug,
    visibility: options.visibility ?? "workspace",
    isRestricted: false,
    config: { content: [], root: {}, zones: {} },
  });
  dashboardState.current = dashboard;
  render(
    <ModalsProvider modalProps={DEFAULT_MODAL_PROPS}>{null}</ModalsProvider>,
  );
  act(() => {
    modals.open({
      title: "Share",
      children: (
        <DashboardShareModal
          dashboard={dashboard}
          hasUnsavedChanges={false}
          onClose={vi.fn()}
        />
      ),
    });
  });
  await screen.findByRole("button", { name: "Change URL" });
}

/** The path field of the open URL editor. */
export function getUrlField(): HTMLElement {
  return screen.getByRole("textbox", { name: "Custom URL path" });
}

/**
 * Lets the check of the custom URL finish, so it is not what holds the footer
 * back. The check starts half a second after the path or audience changes.
 */
export async function waitForUrlCheck(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(600);
  });
  expect(
    screen.queryByText("Checking whether that custom URL is available."),
  ).toBeNull();
}

/** Types a path into the URL editor, opening it first if it is closed. */
export async function typeUrlPath(path: string): Promise<void> {
  const changeUrlButton = screen.queryByRole("button", { name: "Change URL" });
  if (changeUrlButton) {
    fireEvent.click(changeUrlButton);
  }
  fireEvent.change(getUrlField(), { target: { value: path } });
  await waitForUrlCheck();
}

/** Types a path and presses Save URL, which asks before replacing a URL. */
export async function saveUrlPath(path: string): Promise<void> {
  await typeUrlPath(path);
  fireEvent.click(screen.getByRole("button", { name: "Save URL" }));
}

/** Answers the "Change custom URL?" confirmation and waits for it to close. */
export async function answerReplaceUrl(
  answer: "Cancel" | "Escape" | "Replace URL",
): Promise<void> {
  const confirmation = await screen.findByRole("dialog", {
    name: "Change custom URL?",
  });
  if (answer === "Escape") {
    fireEvent.keyDown(window, { key: "Escape" });
  } else {
    fireEvent.click(within(confirmation).getByRole("button", { name: answer }));
  }
  await waitFor(() => {
    expect(
      screen.queryByRole("dialog", { name: "Change custom URL?" }),
    ).toBeNull();
  });
}

/**
 * Picks the audience a dashboard's readers are limited to, then waits for its
 * URL to be checked again for that audience.
 */
export async function chooseRestrictedAccess(): Promise<void> {
  await selectGeneralAccess("Restricted");
  await waitForUrlCheck();
}

/** Picks "Only me" and confirms it, which offers to unpublish. */
export async function chooseOnlyMeAccess(): Promise<void> {
  await selectGeneralAccess("Only me");
  fireEvent.click(await screen.findByRole("button", { name: "Make private" }));
}

beforeEach(() => {
  // Still moving, so `findBy` queries and modal transitions finish by
  // themselves, but the URL check can be skipped ahead to.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  ShareResourceModalTestMocks.reset();
  // Going private leaves the owner as the only reader, as on the server.
  ShareResourceModalTestMocks.spies.makeResourcePrivate.mockImplementation(
    () => {
      ShareResourceModalTestMocks.state.sharingState = {
        isRestricted: true,
        ownerId: "user-owner",
        shares: [],
      };
    },
  );
  publish.mockReset();
  unpublish.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});
