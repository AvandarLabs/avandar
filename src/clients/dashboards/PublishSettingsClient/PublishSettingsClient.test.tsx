import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const { from, select, eq, insert, update, maybeSingle } = vi.hoisted(() => {
  return {
    from: vi.fn(),
    select: vi.fn(),
    eq: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    maybeSingle: vi.fn(),
  };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { from };
      },
    },
  };
});

const { PublishSettingsClient } = await import("./PublishSettingsClient");
const { PublishSettingsConflictError } =
  await import("./PublishSettingsConflictError");
const { PublishSettingsUnreadableError } =
  await import("./PublishSettingsUnreadableError");
const dashboardId = "12345678-1234-1234-1234-123456789012" as Dashboard.Id;
const settings = {
  version: 1 as const,
  slices: {
    "a1b2c3d4-e5f6-4234-8234-123456789012": {
      mode: "custom" as const,
      columns: ["County Name"],
      rowFilters: [],
    },
  },
  futureField: { "County Name": "value" },
};
const token = "2026-01-01T00:00:00.123456+00:00";

describe("PublishSettingsClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const chain = { select, eq, insert, update, maybeSingle };
    from.mockReturnValue(chain);
    select.mockReturnValue(chain);
    eq.mockReturnValue(chain);
    insert.mockReturnValue(chain);
    update.mockReturnValue(chain);
    maybeSingle.mockResolvedValue({ data: null, error: null });
  });

  it("keeps query data fresh and out of persistent cache", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { unmount } = renderHook(
      () => {
        return PublishSettingsClient.useGetPublishSettings({
          dashboardId,
          useQueryOptions: {
            staleTime: Infinity,
            gcTime: Infinity,
            refetchOnMount: false,
            meta: { persist: true, context: "share" },
          },
        });
      },
      {
        wrapper: ({ children }) => {
          return (
            <QueryClientProvider client={queryClient}>
              {children}
            </QueryClientProvider>
          );
        },
      },
    );
    await waitFor(() => {
      expect(maybeSingle).toHaveBeenCalled();
    });
    const query = queryClient.getQueryCache().getAll()[0];
    expect(query?.options).toMatchObject({
      staleTime: 0,
      gcTime: 0,
      refetchOnMount: "always",
      meta: { persist: false, context: "share" },
    });
    unmount();
    await waitFor(() => {
      expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    });
  });

  it("returns empty settings when no row exists", async () => {
    await expect(
      PublishSettingsClient.getPublishSettings({ dashboardId }),
    ).resolves.toEqual({
      settings: { version: 1, slices: {} },
      updatedAt: undefined,
    });
    expect(from).toHaveBeenCalledWith("data_pages__publish_settings");
    expect(eq).toHaveBeenCalledWith("data_page_id", dashboardId);
  });

  it("returns stored settings and the exact token", async () => {
    maybeSingle.mockResolvedValue({
      data: { settings, updated_at: token },
      error: null,
    });
    await expect(
      PublishSettingsClient.getPublishSettings({ dashboardId }),
    ).resolves.toEqual({ settings, updatedAt: token });
  });

  it("requires canonical UUID keys before a settings save", async () => {
    const result = PublishSettingsClient.savePublishSettings({
      dashboardId,
      settings: {
        ...settings,
        slices: {
          ["A1B2C3D4-E5F6-4234-8234-123456789012" as Dataset.Id]: {
            mode: "all_columns",
          },
        },
      },
      expectedUpdatedAt: undefined,
    });

    await expect(result).rejects.toBeInstanceOf(PublishSettingsUnreadableError);
    await expect(result).rejects.toMatchObject({ reason: "invalid" });
    expect(from).not.toHaveBeenCalled();
  });

  it("requires canonical UUID keys when reading stored settings", async () => {
    maybeSingle.mockResolvedValue({
      data: {
        settings: {
          version: 1,
          slices: {
            "A1B2C3D4-E5F6-4234-8234-123456789012": { mode: "all_columns" },
          },
        },
        updated_at: token,
      },
      error: null,
    });
    const result = PublishSettingsClient.getPublishSettings({ dashboardId });

    await expect(result).rejects.toBeInstanceOf(PublishSettingsUnreadableError);
    await expect(result).rejects.toMatchObject({ reason: "invalid" });
  });

  it.each([
    [{ version: 2 }, "newer_version"],
    [{ version: 1 }, "invalid"],
  ] as const)("rejects unreadable settings", async (value, reason) => {
    maybeSingle.mockResolvedValue({
      data: { settings: value, updated_at: token },
      error: null,
    });
    await expect(
      PublishSettingsClient.getPublishSettings({ dashboardId }),
    ).rejects.toMatchObject({ name: "PublishSettingsUnreadableError", reason });
    await expect(
      PublishSettingsClient.getPublishSettings({ dashboardId }),
    ).rejects.toBeInstanceOf(PublishSettingsUnreadableError);
  });

  it("inserts exact settings for the first save", async () => {
    maybeSingle.mockResolvedValue({
      data: { settings, updated_at: token },
      error: null,
    });
    await expect(
      PublishSettingsClient.savePublishSettings({
        dashboardId,
        settings,
        expectedUpdatedAt: undefined,
      }),
    ).resolves.toEqual({ settings, updatedAt: token });
    expect(insert).toHaveBeenCalledWith({
      data_page_id: dashboardId,
      settings,
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("updates only the row matching the original token", async () => {
    maybeSingle.mockResolvedValue({
      data: { settings, updated_at: token },
      error: null,
    });
    await PublishSettingsClient.savePublishSettings({
      dashboardId,
      settings,
      expectedUpdatedAt: token,
    });
    expect(update).toHaveBeenCalledWith({ settings });
    expect(eq.mock.calls).toEqual([
      ["data_page_id", dashboardId],
      ["updated_at", token],
    ]);
    expect(insert).not.toHaveBeenCalled();
  });

  it("reports a conflict when an update matches no row", async () => {
    await expect(
      PublishSettingsClient.savePublishSettings({
        dashboardId,
        settings,
        expectedUpdatedAt: token,
      }),
    ).rejects.toBeInstanceOf(PublishSettingsConflictError);
  });

  it("reports a conflict when an insert finds an existing row", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { code: "23505" } });
    await expect(
      PublishSettingsClient.savePublishSettings({
        dashboardId,
        settings,
        expectedUpdatedAt: undefined,
      }),
    ).rejects.toBeInstanceOf(PublishSettingsConflictError);
  });

  it("propagates access errors on save", async () => {
    const error = { code: "42501", message: "permission denied" };
    maybeSingle.mockResolvedValue({ data: null, error });
    await expect(
      PublishSettingsClient.savePublishSettings({
        dashboardId,
        settings,
        expectedUpdatedAt: token,
      }),
    ).rejects.toBe(error);
  });

  it.each([401, 403])(
    "keeps the HTTP status when the server answers %s on get",
    async (status) => {
      const error = { code: "42501", message: "permission denied" };
      maybeSingle.mockResolvedValue({ data: null, error, status });
      await expect(
        PublishSettingsClient.getPublishSettings({ dashboardId }),
      ).rejects.toMatchObject({ ...error, status });
    },
  );
});
