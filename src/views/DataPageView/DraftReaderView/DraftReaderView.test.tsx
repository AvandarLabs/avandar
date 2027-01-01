/** The draft view waits for its own read and scopes pictures to the opening account. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { DraftReaderView } from "./DraftReaderView";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageDraft } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import type { ReactNode } from "react";

const { getDraft, hasLivePreviewRow, download, useCurrentUser } = vi.hoisted(() => ({
  getDraft: vi.fn(),
  hasLivePreviewRow: vi.fn(),
  download: vi.fn(),
  useCurrentUser: vi.fn(),
}));

vi.mock("$/platform/isDesktop", () => ({ isDesktop: () => false }));

vi.mock("@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient", () => ({
  DataPageDraftClient: { getDraft, hasLivePreviewRow },
}));

vi.mock("@/clients/UserClient", () => ({
  UserClient: { canAccessResource: async () => false },
}));

vi.mock("@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient", () => ({
  DataPagePictureClient: { download },
}));

vi.mock("@/hooks/users/useCurrentUser", () => ({ useCurrentUser }));

vi.mock("@/views/DataPageView/gadgets/data/useLiveGadgetDataSource", async () => {
  const { makeStubDataSource } = await import("../gadgets/data/makeStubDataSource.testUtils");
  const source = makeStubDataSource({ load: vi.fn() });
  return { useLiveGadgetDataSource: () => source };
});

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  getRouteApi: () => ({ useRouteContext: () => ({ user: undefined }) }),
}));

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

function _renderDraft(): ReturnType<typeof render> & { refresh: () => void } {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
  const makeView = () => (
    <DraftReaderView
      dataPageId={PAGE_ID}
      accountId={ACCOUNT_ID}
      name="County report"
      workspaceSlug="acme"
      renderFallback={() => <p>Published content</p>}
    />
  );
  const view = render(makeView(), { wrapper });
  return { ...view, refresh: () => { view.rerender(makeView()); } };
}

beforeEach(() => {
  getDraft.mockReset().mockResolvedValue(DRAFT);
  hasLivePreviewRow.mockReset().mockResolvedValue(true);
  download.mockReset().mockResolvedValue(new Blob());
  useCurrentUser.mockReturnValue({ id: ACCOUNT_ID });
});

it("shows the page skeleton until the saved draft arrives", async () => {
  const pending = Promise.withResolvers<DataPageDraft>();
  getDraft.mockReturnValue(pending.promise);
  _renderDraft();

  expect(screen.getByRole("status", { name: "Loading the page" })).toBeInTheDocument();
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();

  pending.resolve(DRAFT);

  expect(await screen.findByRole("heading", { name: TITLE })).toBeVisible();
});

it("retries the read after showing a failed draft load", async () => {
  getDraft.mockRejectedValueOnce(new Error("Read failed"));
  _renderDraft();

  expect(await screen.findByText("This page couldn't be loaded.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(await screen.findByRole("heading", { name: TITLE })).toBeVisible();
});

it("shows the legacy content if the full draft read returns no row", async () => {
  getDraft.mockResolvedValue(undefined);
  hasLivePreviewRow.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  _renderDraft();

  expect(await screen.findByText("Published content")).toBeVisible();
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
});

it("removes the open draft when the active account changes", async () => {
  const view = _renderDraft();
  expect(await screen.findByRole("heading", { name: TITLE })).toBeVisible();

  useCurrentUser.mockReturnValue({ id: "another-account" });
  await act(async () => { view.refresh(); });

  expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  expect(screen.queryByText("Published content")).not.toBeInTheDocument();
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
