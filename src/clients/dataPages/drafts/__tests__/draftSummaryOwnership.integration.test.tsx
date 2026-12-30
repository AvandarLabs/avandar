/** Summary reads never reuse another account's in-memory query result. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataPageDraftClient } from "../DataPageDraftClient/DataPageDraftClient";
import { useDataPageDraftSummaries } from "../dataPageDraftQueries";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageDraftSummary } from "../DataPageDraftClient/DataPageDraftClient";
import type { ReactNode } from "react";

const session = vi.hoisted(() => {
  return {
    userId: "account-a" as string | undefined,
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return session.userId === undefined ? undefined : { id: session.userId };
    },
  };
});

describe("draft summary account ownership", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    session.userId = "account-a";
  });

  it("does not display account A's titles while account B's request is pending", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    const pending = Promise.withResolvers<DataPageDraftSummary[]>();
    const summaries = [
      {
        dataPageId: "page" as DataPage.Id,
        title: "Private title",
        revision: 1,
        updatedAt: "today",
      },
    ];
    const getSummaries = vi
      .spyOn(DataPageDraftClient, "getDraftSummaries")
      .mockResolvedValueOnce(summaries)
      .mockImplementationOnce(() => {
        return pending.promise;
      });
    const { result, rerender, unmount } = renderHook(
      () => {
        return useDataPageDraftSummaries({
          workspaceId: "workspace" as Workspace.Id,
        });
      },
      {
        wrapper: ({ children }: { children: ReactNode }) => {
          return (
            <QueryClientProvider client={queryClient}>
              {children}
            </QueryClientProvider>
          );
        },
      },
    );
    await waitFor(() => {
      return expect(result.current.data).toEqual(summaries);
    });
    session.userId = "account-b";
    rerender();
    expect(result.current.data).toBeUndefined();
    pending.resolve([]);
    await waitFor(() => {
      return expect(result.current.data).toEqual([]);
    });
    expect(getSummaries).toHaveBeenCalledTimes(2);
    unmount();
    queryClient.clear();
  });

  it("does not read drafts before the account is known", () => {
    session.userId = undefined;
    const queryClient = new QueryClient();
    const getSummaries = vi
      .spyOn(DataPageDraftClient, "getDraftSummaries")
      .mockResolvedValue([]);
    const { unmount } = renderHook(
      () => {
        return useDataPageDraftSummaries({
          workspaceId: "workspace" as Workspace.Id,
        });
      },
      {
        wrapper: ({ children }: { children: ReactNode }) => {
          return (
            <QueryClientProvider client={queryClient}>
              {children}
            </QueryClientProvider>
          );
        },
      },
    );
    expect(getSummaries).not.toHaveBeenCalled();
    unmount();
    queryClient.clear();
  });
});
