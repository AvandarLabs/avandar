/**
 * The draft view waits for its own read and scopes pictures to the opening
 * account.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, fireEvent, render, screen, waitFor, within } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import * as notifications from "@/utils/notifications/notify";
import { DraftReaderView } from "./DraftReaderView";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageDraft } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import type { ReactNode } from "react";

const { canEdit, getDraft, hasLivePreviewRow, download, useCurrentUser } =
  vi.hoisted(() => {
    return {
      canEdit: vi.fn(),
      getDraft: vi.fn(),
      hasLivePreviewRow: vi.fn(),
      download: vi.fn(),
      useCurrentUser: vi.fn(),
    };
  });

vi.mock("$/platform/isDesktop", () => {
  return {
    isDesktop: () => {
      return false;
    },
  };
});

vi.mock(
  "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient",
  () => {
    return {
      DataPageDraftClient: { getDraft, hasLivePreviewRow },
    };
  },
);

vi.mock("@/clients/UserClient", () => {
  return {
    UserClient: {
      canAccessResource: canEdit,
    },
  };
});

vi.mock(
  "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient",
  () => {
    return {
      DataPagePictureClient: { download },
    };
  },
);

vi.mock("@/hooks/users/useCurrentUser", () => {
  return { useCurrentUser };
});

vi.mock(
  "@/views/DataPageView/gadgets/data/useLiveGadgetDataSource",
  async () => {
    const { makeStubDataSource } =
      await import("../gadgets/data/makeStubDataSource.testUtils");
    const source = makeStubDataSource({ load: vi.fn() });
    return {
      useLiveGadgetDataSource: () => {
        return source;
      },
    };
  },
);

vi.mock("@tanstack/react-router", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    Link: ({ children }: Readonly<{ children: ReactNode }>) => {
      return <a href={`/acme/dashboards/edit/${PAGE_ID}`}>{children}</a>;
    },
    getRouteApi: () => {
      return {
        useRouteContext: () => {
          return { user: undefined };
        },
      };
    },
  };
});

const PAGE_ID = "b331db2a-9712-4eb6-ab03-f3bc09ce37af" as DataPage.Id;
const ACCOUNT_ID = "e89ea87e-fa5e-4d02-b778-ba288ef21d0c" as User.Id;
const TITLE = "County report draft";
const DRAFT: DataPageDraft = {
  dataPageId: PAGE_ID,
  document: {
    ...DataPageDocument.makeEmpty(),
    header: { title: TITLE },
  },
  revision: 1,
  updatedAt: "2026-12-30T00:00:00Z",
  updatedBy: ACCOUNT_ID,
};

function _renderDraft(
  queryClient = new QueryClient(),
): ReturnType<typeof render> & { refresh: () => void } {
  const wrapper = ({ children }: { children: ReactNode }) => {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
  const makeView = () => {
    return (
      <DraftReaderView
        dataPageId={PAGE_ID}
        accountId={ACCOUNT_ID}
        name="County report"
        workspaceSlug="acme"
        renderFallback={() => {
          return <p>Published content</p>;
        }}
      />
    );
  };
  const view = render(makeView(), { wrapper });
  return {
    ...view,
    refresh: () => {
      view.rerender(makeView());
    },
  };
}

beforeEach(() => {
  canEdit.mockReset().mockResolvedValue(false);
  getDraft.mockReset().mockResolvedValue(DRAFT);
  hasLivePreviewRow.mockReset().mockResolvedValue(true);
  download.mockReset().mockResolvedValue(new Blob());
  useCurrentUser.mockReturnValue({ id: ACCOUNT_ID });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("shows the page skeleton until the saved draft arrives", async () => {
  const pending = Promise.withResolvers<DataPageDraft>();
  getDraft.mockReturnValue(pending.promise);
  _renderDraft();

  expect(
    screen.getByRole("status", { name: "Loading the page" }),
  ).toBeInTheDocument();
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();

  pending.resolve(DRAFT);

  expect(await screen.findByRole("heading", { name: TITLE })).toBeVisible();
});

it.each([
  ["production", false],
  ["development", true],
] as const)(
  "logs the original draft failure and lets the reader retry in %s",
  async (_mode, dev) => {
    vi.stubEnv("DEV", dev);
    const error = new Error("Draft transport returned 503");
    const log = vi.spyOn(Logger, "error").mockImplementation(() => {});
    getDraft.mockRejectedValueOnce(error);
    const { container } = _renderDraft();

    expect(
      await within(container).findByText("This page couldn't be loaded."),
    ).toBeVisible();
    expect(screen.queryByText(error.message)).not.toBeInTheDocument();
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[0]).toBe(error);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: TITLE })).toBeVisible();
  },
);

it("keeps a canceled draft check out of logs and notifications", async () => {
  vi.stubEnv("DEV", true);
  const error = new Error("Draft check canceled");
  const log = vi.spyOn(Logger, "error").mockImplementation(() => {});
  const notify = vi.spyOn(notifications, "notifyError");
  const pending = Promise.withResolvers<boolean>();
  const onAbort = vi.fn(() => {
    pending.reject(error);
  });
  hasLivePreviewRow.mockImplementationOnce(
    ({ signal }: { signal: AbortSignal }) => {
      signal.addEventListener("abort", onAbort, { once: true });
      return pending.promise;
    },
  );
  const queryClient = new QueryClient();
  _renderDraft(queryClient);
  await waitFor(() => {
    expect(hasLivePreviewRow).toHaveBeenCalledOnce();
  });

  await act(async () => {
    await queryClient.cancelQueries();
    expect(onAbort).toHaveBeenCalledOnce();
    await expect(pending.promise).rejects.toBe(error);
  });

  expect(log).not.toHaveBeenCalled();
  expect(notify).not.toHaveBeenCalled();
});

it("shows the legacy content if the full draft read returns no row", async () => {
  getDraft.mockResolvedValue(undefined);
  hasLivePreviewRow.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  _renderDraft();

  expect(await screen.findByText("Published content")).toBeVisible();
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
});

it("withholds the draft until the returning account is authorized again", async () => {
  const body = "Only the draft includes these figures";
  canEdit.mockResolvedValue(true);
  getDraft.mockResolvedValue({
    ...DRAFT,
    document: {
      ...DataPageDocument.makeEmpty(),
      header: { title: TITLE },
      blocks: [
        {
          id: "figures",
          type: "paragraph",
          content: [{ type: "text", text: body }],
        },
      ],
    },
  });
  const view = _renderDraft();
  expect(await screen.findByRole("heading", { name: TITLE })).toBeVisible();
  expect(screen.getByText(body)).toBeVisible();
  expect(screen.getByRole("link", { name: "Edit" })).toBeVisible();

  useCurrentUser.mockReturnValue({ id: "another-account" });
  await act(async () => {
    view.refresh();
  });

  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  expect(screen.queryByText(body)).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  expect(screen.queryByText("Published content")).not.toBeInTheDocument();

  const authorization = Promise.withResolvers<boolean>();
  hasLivePreviewRow.mockClear().mockReturnValueOnce(authorization.promise);
  canEdit.mockResolvedValue(false);
  useCurrentUser.mockReturnValue({ id: ACCOUNT_ID });
  await act(async () => {
    view.refresh();
  });

  expect(hasLivePreviewRow).toHaveBeenCalledOnce();
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  expect(screen.queryByText(body)).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  expect(
    screen.getByRole("status", { name: "Loading the page" }),
  ).toBeVisible();

  await act(async () => {
    authorization.resolve(false);
  });

  expect(await screen.findByText("Published content")).toBeVisible();
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  expect(screen.queryByText(body)).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  expect(getDraft).toHaveBeenCalledOnce();
});

it("downloads a draft picture with the opening account", async () => {
  getDraft.mockResolvedValue({
    ...DRAFT,
    document: {
      ...DataPageDocument.makeEmpty(),
      header: {
        title: TITLE,
        cover: { picture: { fileId: "cover-file" }, alt: "A clinic at dawn" },
      },
    },
  });
  _renderDraft();

  await waitFor(() => {
    expect(download).toHaveBeenCalledWith({
      dataPageId: PAGE_ID,
      fileId: "cover-file",
      expectedAccountId: ACCOUNT_ID,
    });
  });
});
