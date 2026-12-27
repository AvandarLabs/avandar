/** External clients and notifications for the save modal tests. */
import { useMutation } from "@avandar/query-hooks";
import { vi } from "vitest";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

const mocks = vi.hoisted(() => {
  return {
    insertMock: vi.fn(),
    updateMock:
      vi.fn<
        (args: {
          id: Dashboard.Id;
          data: Partial<Dashboard.T>;
        }) => Promise<Dashboard.T>
      >(),
    getByIdMock:
      vi.fn<(args: { id: Dashboard.Id }) => Promise<Dashboard.T | undefined>>(),
    useGetAllMock: vi.fn(),
    useInsertConfigSpy: vi.fn(),
    useUpdateConfigSpy: vi.fn(),
    notifyError: vi.fn(),
  };
});

/** Server operations whose promises control the real mutation hook. */
export const saveToDashboardMocks = mocks;

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "00000000-0000-4000-8000-0000000000aa", slug: "test-ws" };
    },
  };
});
vi.mock("@/hooks/users/useCurrentUserProfile", () => {
  return {
    useCurrentUserProfile: () => {
      return [
        {
          userId: "00000000-0000-4000-8000-0000000000bb",
          profileId: "00000000-0000-4000-8000-0000000000cc",
        },
        false,
      ];
    },
  };
});
vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      QueryKeys: {
        getAll: () => {
          return ["dashboards"];
        },
        getById: () => {
          return ["dashboards", "id"];
        },
      },
      getById: saveToDashboardMocks.getByIdMock,
      useGetAll: (...args: unknown[]) => {
        return saveToDashboardMocks.useGetAllMock(...args);
      },
      useInsert: (config: { onSuccess?: (dashboard: Dashboard.T) => void }) => {
        saveToDashboardMocks.useInsertConfigSpy(config);
        return [
          (params: { data: Dashboard.T }) => {
            saveToDashboardMocks.insertMock(params);
            config.onSuccess?.(params.data);
          },
          false,
        ];
      },
      useUpdate: (config: {
        onSuccess?: (dashboard: Dashboard.T) => void;
        onError?: (error: Error) => void;
      }) => {
        saveToDashboardMocks.useUpdateConfigSpy(config);
        return useMutation({
          ...config,
          mutationFn: saveToDashboardMocks.updateMock,
        });
      },
    },
  };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: saveToDashboardMocks.notifyError };
});
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => {
      return vi.fn();
    },
  };
});
vi.mock("@mantine/notifications", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@mantine/notifications")>();
  return {
    ...actual,
    notifications: { ...actual.notifications, show: vi.fn() },
  };
});
