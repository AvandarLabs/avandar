import { prop } from "@avandar/utils";
/** Held documents remain available after refusal and never cross accounts. */
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { i18n } from "@/i18n/i18n";
import { useHeldVersions } from "../useHeldVersions";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type { ReactNode } from "react";

const auth = vi.hoisted(() => {
  return { id: "account-a" };
});
vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: auth.id };
    },
  };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      getCurrentSession: async () => {
        return { user: { id: auth.id } };
      },
    },
  };
});
vi.mock(
  "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient",
  () => {
    return { DataPageDraftClient: { createPageCopy: vi.fn() } };
  },
);
vi.mock(
  "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient",
  () => {
    return { DataPagePictureClient: { copyAll: vi.fn() } };
  },
);
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  auth.id = "account-a";
});

function _setUp(document = DataPageDocument.makeEmpty()) {
  const onLoadAgain = vi.fn();
  const queryClient = new QueryClient();
  const hook = renderHook(
    () => {
      return useHeldVersions({
        page: {
          dataPageId: "page",
          workspaceId: "workspace",
          name: "Meals",
        } as DataPageIdentity,
        onLoadAgain,
      });
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <I18nProvider i18n={i18n}>
            <QueryClientProvider client={queryClient}>
              {children}
            </QueryClientProvider>
          </I18nProvider>
        );
      },
    },
  );
  act(() => {
    return hook.result.current.hold(document, "article");
  });
  return { ...hook, onLoadAgain };
}

it("keeps the snapshot until the copy was stored, including rejected copies", async () => {
  const { result } = _setUp();
  const id = result.current.versions[0]!.id;
  vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValueOnce({
    code: "42501",
  });
  await act(async () => {
    await expect(result.current.keepAsCopy(id)).rejects.toEqual({
      code: "42501",
    });
  });
  expect(result.current.versions).toHaveLength(1);
  vi.mocked(DataPageDraftClient.createPageCopy).mockResolvedValueOnce(
    "copy" as DataPageIdentity["dataPageId"],
  );
  await act(async () => {
    await expect(result.current.keepAsCopy(id)).resolves.toEqual({
      dataPageId: "copy",
      missingPictureCount: 0,
    });
  });
  expect(DataPageDraftClient.createPageCopy).toHaveBeenLastCalledWith(
    expect.objectContaining({ pageType: "article" }),
  );
  expect(result.current.versions).toHaveLength(0);
});

it("shares simultaneous requests for one version while another version saves independently", async () => {
  const fileId = "11111111-1111-4111-8111-111111111111.png";
  const document = DataPageDocument.makeEmpty();
  document.header.cover = { picture: { fileId }, alt: "" };
  const { result } = _setUp(document);
  const first = result.current.versions[0]!.id;
  act(() => {
    result.current.showTheirs();
    result.current.hold(DataPageDocument.makeEmpty(), "blank");
  });
  const second = result.current.versions[1]!.id;
  const pending = Promise.withResolvers<DataPageIdentity["dataPageId"]>();
  vi.mocked(DataPageDraftClient.createPageCopy)
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce("second" as DataPageIdentity["dataPageId"]);
  vi.mocked(DataPagePictureClient.copyAll).mockResolvedValueOnce([fileId]);
  const fromDialog = result.current.keepAsCopy(first);
  const fromNotice = result.current.keepAsCopy(first);
  await act(async () => {
    await expect(result.current.keepAsCopy(second)).resolves.toEqual({
      dataPageId: "second",
      missingPictureCount: 0,
    });
  });
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledTimes(2);
  expect(result.current.versions.map(prop("id"))).toEqual([first]);
  await act(async () => {
    pending.resolve("first" as DataPageIdentity["dataPageId"]);
    await expect(Promise.all([fromDialog, fromNotice])).resolves.toEqual([
      { dataPageId: "first", missingPictureCount: 1 },
      { dataPageId: "first", missingPictureCount: 1 },
    ]);
  });
  expect(DataPagePictureClient.copyAll).toHaveBeenCalledExactlyOnceWith({
    from: "page",
    to: "first",
    fileIds: [fileId],
    expectedAccountId: auth.id,
  });
  expect(result.current.versions).toHaveLength(0);
});

it("leaves the held snapshot off screen when loading the other version", () => {
  const { result, onLoadAgain } = _setUp();
  act(() => {
    return result.current.showTheirs();
  });
  expect(result.current.versions).toHaveLength(1);
  expect(result.current.versions[0]?.isOnScreen).toBe(false);
  expect(onLoadAgain).toHaveBeenCalledTimes(1);
});

it("binds a held copy request to the account that opened its editor", async () => {
  const { result } = _setUp();
  const id = result.current.versions[0]!.id;
  vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValueOnce(
    new Error("The editor's account is no longer signed in"),
  );
  await act(async () => {
    await expect(result.current.keepAsCopy(id)).rejects.toThrow("account");
  });
  expect(DataPageDraftClient.createPageCopy).toHaveBeenCalledWith(
    expect.objectContaining({ expectedAccountId: "account-a" }),
  );
  expect(result.current.versions.map(prop("id"))).toEqual([id]);
});

it("refuses an old account's pending copy before the client is called", async () => {
  const { result, rerender } = _setUp();
  const old = result.current;
  const id = old.versions[0]!.id;
  auth.id = "account-b";
  rerender();
  await expect(old.keepAsCopy(id)).rejects.toThrow();
  expect(DataPageDraftClient.createPageCopy).not.toHaveBeenCalled();
});
