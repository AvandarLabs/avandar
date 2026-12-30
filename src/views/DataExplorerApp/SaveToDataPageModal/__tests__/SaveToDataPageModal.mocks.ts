/** External clients and notifications for the save modal tests. */
import { useMutation } from "@avandar/query-hooks";
import { vi } from "vitest";
import type { DataPage } from "$/models/DataPage/DataPage";

const mocks = vi.hoisted(() => {
  return {
    insertMock: vi.fn(),
    updateMock:
      vi.fn<
        (args: {
          id: DataPage.Id;
          data: Partial<DataPage.T>;
        }) => Promise<DataPage.T>
      >(),
    getByIdMock:
      vi.fn<(args: { id: DataPage.Id }) => Promise<DataPage.T | undefined>>(),
    useGetAllMock: vi.fn(),
    useInsertConfigSpy: vi.fn(),
    useUpdateConfigSpy: vi.fn(),
    notifyError: vi.fn(),
  };
});

/** Server operations whose promises control the real mutation hook. */
export const saveToDataPageMocks = mocks;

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
vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  return {
    DataPageClient: {
      QueryKeys: {
        getAll: () => {
          return ["data_pages"];
        },
        getById: () => {
          return ["data_pages", "id"];
        },
      },
      getById: saveToDataPageMocks.getByIdMock,
      useGetAll: (...args: unknown[]) => {
        return saveToDataPageMocks.useGetAllMock(...args);
      },
      useInsert: (config: { onSuccess?: (dataPage: DataPage.T) => void }) => {
        saveToDataPageMocks.useInsertConfigSpy(config);
        return [
          (params: { data: DataPage.T }) => {
            saveToDataPageMocks.insertMock(params);
            config.onSuccess?.(params.data);
          },
          false,
        ];
      },
      useUpdate: (config: {
        onSuccess?: (dataPage: DataPage.T) => void;
        onError?: (error: Error) => void;
      }) => {
        saveToDataPageMocks.useUpdateConfigSpy(config);
        return useMutation({
          ...config,
          mutationFn: saveToDataPageMocks.updateMock,
        });
      },
    },
  };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: saveToDataPageMocks.notifyError };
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
