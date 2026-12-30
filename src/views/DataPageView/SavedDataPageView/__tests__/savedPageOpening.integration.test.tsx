/** Saved pages open through the real edit route, store and draft GET transport. */
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";
import { notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createClient } from "@supabase/supabase-js";
import { createMemoryHistory, createRootRouteWithContext, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { DataPageAccessDenials } from "@/clients/dataPages/drafts/DataPageAccessDenials/DataPageAccessDenials";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { createTestClient, makeSession, DATA_PAGE_ID, WORKSPACE_ID, USER_ID } from "@/clients/dataPages/drafts/DataPageDraftClient/__tests__/DataPageDraftClientTestFixtures";
import { TestProviders } from "@/test-utils";
import { DataPageSaveOrder } from "@/clients/dataPages/DataPageSaveOrder/DataPageSaveOrder";
import { Route as PublicRoute } from "@/routes/d/$slugOrId";
import { Route } from "@/routes/_auth/$workspaceSlug/dashboards/edit/$dataPageId";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Database } from "$/types/database.types";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { ReactNode } from "react";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

const mocks = vi.hoisted(() => ({
  canAccess: vi.fn(), getById: vi.fn(), accountId: "", session: undefined as DataPageEditorSession | undefined,
  getCurrentSession: vi.fn<() => Promise<Session | undefined>>(),
  authListeners: new Set<(event: AuthChangeEvent, session: Session | null) => void>(),
}));
vi.mock("@/clients/UserClient", () => ({ UserClient: { canAccessResource: mocks.canAccess } }));
vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => ({ DataPageClient: { getById: mocks.getById, QueryKeys: { getAll: () => ["data-pages"] } } }));
vi.mock("@/clients/AuthClient/AuthClient", () => ({ AuthClient: {
  getCurrentSession: mocks.getCurrentSession,
  onAuthStateChange: (callback: (event: AuthChangeEvent, session: Session | null) => void) => {
    mocks.authListeners.add(callback);
    return { id: "access-test", callback, unsubscribe: () => { mocks.authListeners.delete(callback); } };
  },
} }));
vi.mock("@/components/layouts/AppSlate/AppSlate", () => ({ AppSlate: ({ children, toolbarButtonSection }: { children: ReactNode; toolbarButtonSection?: ReactNode }) => <div>{toolbarButtonSection}{children}</div> }));
vi.mock("@/views/DataPagesApp/DataPageEditorView/DataPageEditorView", () => ({ DataPageEditorView: () => <p>Legacy editor</p> }));
vi.mock("@/views/DataPageView/page/PageSheet/PageSheet", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/views/DataPageView/page/PageSheet/PageSheet")>();
  const { useDataPageEditorSession } = await import("@/views/DataPageView/page/DataPageEditorSession");
  return { PageSheet: () => { mocks.session = useDataPageEditorSession(); return <original.PageSheet />; } };
});

vi.mock("@/clients/dataPages/DataPageRouteResolver/DataPageRouteResolver", () => ({ DataPageRouteResolver: { makeDataPageRouteOutcomeFromPublicRoute: async () => ({ kind: "render", dataPage: PAGE }) } }));

const PAGE = createPartialDoubleForTest<DataPage.T>({ id: DATA_PAGE_ID, workspaceId: WORKSPACE_ID, name: "Meals", config: {} });
const OLD_CONFIG = { root: { props: { title: "Meals" } }, content: [] };
const COPY_ID = "34000000-0000-4000-8000-000000000005" as DataPage.Id;
const OTHER_ACCOUNT_ID = "34000000-0000-4000-8000-000000000006";
let documentJson: unknown;
let hasDraft: boolean;
let offline: boolean;
let cache: Map<string, string>;
let requests: Array<{ url: URL; method: string; account: string }>;
let announceAccount: () => void;
let saveResult: "saved" | "stale";
let copyDraftRead: Promise<void> | undefined;

// Compile the lazy editor before timing the route's user interactions.
beforeAll(async () => {
  await import("@/views/DataPageView/SavedDataPageView/SavedDataPageView");
});

function _user(): User.T { return createPartialDoubleForTest<User.T>({ id: mocks.accountId, email: "test@example.test" }); }
async function _open(options: { startInTitle?: true; publicViewer?: boolean; dataPageId?: DataPage.Id } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const root = createRootRouteWithContext<{ user: User.T | undefined; queryClient: QueryClient }>()();
  const auth = createRoute({ getParentRoute: () => root, id: "_auth" });
  const workspace = createRoute({ getParentRoute: () => auth, path: "$workspaceSlug" });
  const edit = createRoute({ ...Route.options, getParentRoute: () => workspace, path: "dashboards/edit/$dataPageId" });
  const next = createRoute({ getParentRoute: () => workspace, path: "dashboards", component: () => <p>Dashboard list</p> });
  const preview = createRoute({ getParentRoute: () => workspace, path: "dashboards/preview/$dataPageId", component: () => <p>Viewer destination</p> });
  const publicView = createRoute({ ...PublicRoute.options, getParentRoute: () => root, path: "d/$slugOrId" });
  const history = createMemoryHistory({ initialEntries: ["/acme/dashboards"] });
  const router = createRouter({ routeTree: root.addChildren([auth.addChildren([workspace.addChildren([edit, next, preview])]), publicView]), history, context: { user: options.publicViewer ? undefined : _user(), queryClient }, defaultErrorComponent: ({ error }) => <p>{error.message}</p> });
  render(<TestProviders><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></TestProviders>);
  await act(async () => { await router.navigate({ to: options.publicViewer ? "/d/$slugOrId" : "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: options.dataPageId ?? DATA_PAGE_ID, slugOrId: DATA_PAGE_ID }, state: { startInTitle: options.startInTitle } }); });
  return { router, queryClient };
}

function _preloadPageLists(queryClient: QueryClient) {
  const pages = [...DataPageClient.QueryKeys.getAll(), { where: { workspace_id: { eq: WORKSPACE_ID } } }];
  const workspace = dataPageDraftKeys.summaries(WORKSPACE_ID);
  const summaries = [...workspace, USER_ID];
  const otherAccount = [...workspace, OTHER_ACCOUNT_ID];
  queryClient.setQueryData(pages, [PAGE]);
  queryClient.setQueryData(summaries, []);
  queryClient.setQueryData(otherAccount, []);
  return () => ({
    pages: queryClient.getQueryState(pages)?.isInvalidated,
    summaries: queryClient.getQueryState(summaries)?.isInvalidated,
    otherAccount: queryClient.getQueryState(otherAccount)?.isInvalidated,
  });
}

async function _conflict(text: string): Promise<void> {
  saveResult = "stale";
  act(() => { mocks.session!.editor.commands.insertContent(text); });
  await act(async () => { await mocks.session!.saving.saveNow(); });
  await screen.findByText("Someone else changed this page");
}

async function _stayAfterCopyingOneVersion() {
  const { router } = await _open();
  await screen.findByRole("textbox", { name: "Page title" });
  await _conflict("First edit");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await screen.findByText("This is the newer version. Yours is still here.");
  await _conflict("Second edit");
  fireEvent.click(screen.getByRole("button", { name: "Show their version" }));
  await waitFor(() => expect(screen.getAllByText(/Your version from/)).toHaveLength(2));
  fireEvent.click(screen.getAllByRole("button", { name: "Keep mine as a copy" })[0]!);
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText("Keep your version?")).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(router.state.location.pathname).toBe(`/acme/dashboards/edit/${DATA_PAGE_ID}`);
  return router;
}

beforeEach(() => {
  mocks.accountId = USER_ID;
  mocks.authListeners.clear();
  mocks.getCurrentSession.mockReset().mockImplementation(async () => ({
    ...makeSession(), user: { ...makeSession().user, id: mocks.accountId },
  }));
  mocks.canAccess.mockReset().mockResolvedValue(true);
  mocks.getById.mockReset().mockImplementation(async ({ id }) => ({ ...PAGE, id }));
  mocks.session = undefined;
  documentJson = { ...DataPageDocument.makeEmpty(), header: { title: "Meals" } };
  hasDraft = true; offline = false; cache = new Map(); requests = []; saveResult = "saved";
  sessionStorage.clear(); localStorage.clear(); notifications.clean();
  vi.stubEnv("VITE_FEATURE_FLAGS", "enable-data-pages");
  copyDraftRead = undefined;
  let revision = 1;
  const fetchDraft = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const account = new Headers(init?.headers).get("authorization") ?? "";
    requests.push({ url, method, account });
    if (method !== "GET") {
      if (url.pathname.endsWith("rpc_data_pages__create_copy")) { return new Response(JSON.stringify(COPY_ID), { headers: { "content-type": "application/json" } }); }
      revision += 1;
      return saveResult === "stale" ? new Response(JSON.stringify({ code: "P0001", hint: "stale_draft", message: "conflict" }), { status: 400, headers: { "content-type": "application/json" } }) : new Response(String(revision), { headers: { "content-type": "application/json" } });
    }
    const key = `${account}:${url.href}`;
    if (offline) {
      const stored = cache.get(key);
      if (stored === undefined) { throw new TypeError("Offline without a cached draft"); }
      return new Response(stored, { headers: { "content-type": "application/json" } });
    }
    const dataPageId = url.searchParams.get("data_page_id")?.replace(/^eq\./u, "");
    const existenceOnly = url.searchParams.get("select") === "data_page_id";
    if (dataPageId === COPY_ID && !existenceOnly) {
      await copyDraftRead;
    }
    const body = JSON.stringify(hasDraft ? (existenceOnly ? { data_page_id: dataPageId } : {
      data_page_id: dataPageId,
      document: documentJson,
      revision,
      updated_at: "2026-12-30T00:00:00Z",
      updated_by: saveResult === "stale" ? "another-account" : USER_ID,
    }) : null);
    cache.set(key, body);
    return new Response(body, { headers: { "content-type": "application/json" } });
  });
  const db = createClient<Database>("https://drafts.example.test", "test-key", { global: { fetch: fetchDraft }, auth: { persistSession: false, autoRefreshToken: false } });
  vi.spyOn(db.auth, "getSession").mockImplementation(async () => ({ data: { session: { ...makeSession(`token-${mocks.accountId}`), user: { ...makeSession().user, id: mocks.accountId } } }, error: null }));
  vi.spyOn(db.auth, "onAuthStateChange").mockImplementation((callback) => {
    announceAccount = () => {
      const session = { ...makeSession(`token-${mocks.accountId}`), user: { ...makeSession().user, id: mocks.accountId } };
      void callback("SIGNED_IN", session);
      mocks.authListeners.forEach((listener) => { listener("SIGNED_IN", session); });
    };
    return { data: { subscription: { id: "test", callback, unsubscribe: () => {} } } };
  });
  const transport = createTestClient({ getDbClient: () => db });
  vi.spyOn(DataPageDraftClient, "isCreatedLocally").mockImplementation(transport.client.isCreatedLocally);
  vi.spyOn(DataPageDraftClient, "hasDraft").mockImplementation(transport.client.hasDraft);
  vi.spyOn(DataPageDraftClient, "getDraft").mockImplementation(transport.client.getDraft);
  vi.spyOn(DataPageDraftClient, "saveDraft").mockImplementation(transport.client.saveDraft);
  vi.spyOn(DataPageDraftClient, "saveDraftWhileClosing").mockReturnValue(false);
  vi.spyOn(DataPageDraftClient, "createPageCopy").mockImplementation(transport.client.createPageCopy);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllEnvs(); });

it("opens a stored draft through the edit route without stealing title focus", async () => {
  await _open();
  expect(await screen.findByRole("textbox", { name: "Page title" })).toHaveValue("Meals");
  expect(document.activeElement).not.toBe(screen.getByRole("textbox", { name: "Page title" }));
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
});
it("focuses the end of a copied title only on the initial opening", async () => {
  await _open({ startInTitle: true });
  const field = await screen.findByRole("textbox", { name: "Page title" });
  expect(document.activeElement).toBe(field);
  expect((field as HTMLTextAreaElement).selectionStart).toBe(5);
});
it.each(["", "enable-data-pages"])("keeps legacy content editable with flags %s", async (flag) => {
  vi.stubEnv("VITE_FEATURE_FLAGS", flag); hasDraft = false;
  mocks.getById.mockResolvedValue({ ...PAGE, config: OLD_CONFIG });
  await _open(); expect(await screen.findByText("Legacy editor")).toBeTruthy();
});
it.each([["", true], ["", false], ["enable-data-pages", false]])("asks for reload with flags %s and draft %s", async (flag, draft) => {
  vi.stubEnv("VITE_FEATURE_FLAGS", flag); hasDraft = draft;
  await _open(); expect(await screen.findByRole("heading", { name: "Reload to open this page" })).toBeTruthy();
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
});
it("reads a newer page without permitting a save", async () => {
  documentJson = { ...(documentJson as object), version: 2, blocks: [{ type: "future-block", id: "future-id" }] };
  await _open();
  const title = await screen.findByRole("textbox", { name: "Page title" });
  expect(title).toHaveAttribute("readonly");
  expect(screen.getByText("This part can't be changed here. It's kept as it is.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Reload to edit" })).toBeTruthy();
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
});
it("shows only the reload notice when newer basic parts are unreadable", async () => {
  documentJson = { version: 2, header: false };
  await _open(); expect(await screen.findByRole("heading", { name: "Reload to open this page" })).toBeTruthy();
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
});
it("names a damaged workspace page without saving it", async () => {
  documentJson = { anything: true };
  await _open(); expect(await screen.findByRole("heading", { name: "We can't open Meals" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Back to dashboards" })).toHaveAttribute("href", "/acme/dashboards");
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
});
it.each(["enable-data-pages", ""])("opens offline from the distinct cached draft GET requests with flags %s", async (flag) => {
  const { router } = await _open(); await screen.findByRole("textbox", { name: "Page title" });
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards", params: { workspaceSlug: "acme" } }); });
  offline = true; vi.stubEnv("VITE_FEATURE_FLAGS", flag); mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID } }); });
  if (flag) { expect(await screen.findByRole("textbox", { name: "Page title" })).toHaveValue("Meals"); }
  else { expect(await screen.findByRole("heading", { name: "Reload to open this page" })).toBeTruthy(); }
  const reads = requests.filter((request) => request.method === "GET");
  expect(new Set(reads.map(({ url }) => url.searchParams.get("select")))).toEqual(new Set(["data_page_id", "data_page_id,document,revision,updated_at,updated_by"]));
  reads.forEach(({ url, account }) => { expect(url.pathname).toBe("/rest/v1/data_pages__drafts"); expect(url.searchParams.get("data_page_id")).toBe(`eq.${DATA_PAGE_ID}`); expect(account).toBe(`Bearer token-${USER_ID}`); });
});
it("keeps the access failure when no cached draft can be read", async () => {
  offline = true; mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  vi.mocked(DataPageDraftClient.hasDraft).mockRejectedValue(new Error("No cached draft"));
  await _open(); expect(await screen.findByText("Access unavailable")).toBeTruthy();
});
it("redirects a denied editor to the viewer even when a draft exists", async () => {
  mocks.canAccess.mockResolvedValue(false);
  await _open(); expect(await screen.findByText("Viewer destination")).toBeTruthy();
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
});
it("opens an empty-config public page without an account or legacy hooks", async () => {
  await _open({ publicViewer: true });
  expect(await screen.findByRole("heading", { name: "Reload to open this page" })).toBeTruthy();
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
});
it("waits for an earlier legacy save before reading the row or draft existence", async () => {
  let finish!: () => void;
  const pending = DataPageSaveOrder.enqueueWrite({ dataPageId: DATA_PAGE_ID, write: () => new Promise<void>((resolve) => { finish = resolve; }) });
  const opening = _open();
  await waitFor(() => expect(mocks.canAccess).toHaveBeenCalled());
  expect(mocks.getById).not.toHaveBeenCalled(); expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
  finish(); await pending; await opening;
  await screen.findByRole("textbox", { name: "Page title" });
});
it("keeps the other version's controls usable after staying on the original", async () => {
  await _stayAfterCopyingOneVersion();
  expect(screen.getByRole("button", { name: "Keep mine as a copy" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Close my version" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete my version" }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Close my version" })).toBeNull());
});
it("does not announce a blocked copy when a later navigation opens the list", async () => {
  const router = await _stayAfterCopyingOneVersion();
  act(() => { void router.navigate({ to: "/$workspaceSlug/dashboards", params: { workspaceSlug: "acme" } }); });
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete my version" }));
  await screen.findByText("Dashboard list");
  expect(screen.queryByText("This is your copy")).toBeNull();
  expect(screen.queryByRole("link", { name: "Open the original" })).toBeNull();
});
it("does not announce another account's copy after a changed-account navigation is retried", async () => {
  const { router } = await _open();
  await screen.findByRole("textbox", { name: "Page title" });
  await _conflict("My edits");
  router.update({ context: { ...router.options.context, user: { ..._user(), id: OTHER_ACCOUNT_ID as User.Id } } });
  mocks.canAccess.mockImplementationOnce(async () => {
    mocks.accountId = OTHER_ACCOUNT_ID;
    announceAccount();
    return true;
  });
  documentJson = { ...DataPageDocument.makeEmpty(), header: { title: "Second account page" } };
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  await screen.findByText("The account changed during the draft request");
  expect(screen.queryByText("This is your copy")).toBeNull();
  expect(screen.queryByRole("link", { name: "Open the original" })).toBeNull();
  // The auth owner invalidates routes for the newly signed-in account.
  await act(async () => { await router.invalidate(); });
  await screen.findByDisplayValue("Second account page");
  expect(router.state.location.pathname).toBe(`/acme/dashboards/edit/${COPY_ID}`);
  expect(screen.queryByText("This is your copy")).toBeNull();
});
it("refreshes the page list and my summaries when a copy's reply is lost", async () => {
  const { queryClient } = await _open();
  await screen.findByRole("textbox", { name: "Page title" });
  await _conflict("My edits");
  const invalidated = _preloadPageLists(queryClient);
  vi.mocked(DataPageDraftClient.createPageCopy).mockRejectedValueOnce(new TypeError("Response lost"));

  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));

  await screen.findByText(/We couldn't make a copy/);
  expect(screen.getByRole("button", { name: "Keep mine as a copy" })).toBeEnabled();
  expect(invalidated()).toEqual({ pages: true, summaries: true, otherAccount: false });
});
it("leaves the new account's lists untouched when a pending copy settles", async () => {
  const { queryClient } = await _open();
  await screen.findByRole("textbox", { name: "Page title" });
  await _conflict("My edits");
  const invalidated = _preloadPageLists(queryClient);
  vi.mocked(DataPageDraftClient.createPageCopy).mockImplementationOnce(async () => {
    mocks.accountId = OTHER_ACCOUNT_ID;
    announceAccount();
    return COPY_ID;
  });

  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));

  await screen.findByText(/We couldn't make a copy/);
  expect(invalidated()).toEqual({ pages: false, summaries: false, otherAccount: false });
});
it("opens the stored conflict copy with title focus and a working original link", async () => {
  const { router, queryClient } = await _open(); await screen.findByRole("textbox", { name: "Page title" });
  await _conflict("My edits");
  const invalidated = _preloadPageLists(queryClient);
  const ready = Promise.withResolvers<void>();
  copyDraftRead = ready.promise;
  documentJson = { ...(documentJson as object), header: { title: "Meals (copy)" } };
  fireEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/acme/dashboards/edit/${COPY_ID}`));
  await waitFor(() => expect(requests.some(({ url }) =>
    url.searchParams.get("data_page_id") === `eq.${COPY_ID}` &&
    url.searchParams.get("select")?.includes("document"),
  )).toBe(true));
  expect(screen.queryByText("This is your copy")).toBeNull();
  expect(invalidated()).toEqual({ pages: true, summaries: true, otherAccount: false });
  ready.resolve();
  const field = await screen.findByDisplayValue("Meals (copy)");
  expect(document.activeElement).toBe(field);
  expect((field as HTMLTextAreaElement).selectionStart).toBe(12);
  expect(await screen.findByText("This is your copy")).toBeTruthy();
  const original = screen.getByRole("link", { name: "Open the original" });
  expect(original).toHaveAttribute("href", `/acme/dashboards/edit/${DATA_PAGE_ID}`);
  documentJson = { ...DataPageDocument.makeEmpty(), header: { title: "Meals" } };
  fireEvent.click(original);
  await screen.findByDisplayValue("Meals");
  expect(router.state.location.pathname).toBe(`/acme/dashboards/edit/${DATA_PAGE_ID}`);
  act(() => { notifications.clean(); });
  await waitFor(() => expect(screen.queryByText("This is your copy")).toBeNull());
  documentJson = { ...DataPageDocument.makeEmpty(), header: { title: "Meals (copy)" } };
  act(() => { router.history.back(); });
  await screen.findByDisplayValue("Meals (copy)");
  expect(screen.queryByText("This is your copy")).toBeNull();
});
it("keeps the requested destination after a guarded copy and links the saved version", async () => {
  const { router, queryClient } = await _open(); await screen.findByRole("textbox", { name: "Page title" });
  await _conflict("My edits");
  const invalidated = _preloadPageLists(queryClient);
  act(() => { void router.navigate({ to: "/$workspaceSlug/dashboards", params: { workspaceSlug: "acme" } }); });
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Keep mine as a copy" }));
  await screen.findByText("Dashboard list");
  expect(invalidated()).toEqual({ pages: true, summaries: true, otherAccount: false });
  expect(await screen.findByText("Your version is saved as Meals (copy)")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Meals (copy)" })).toHaveAttribute("href", `/acme/dashboards/edit/${COPY_ID}`);
  expect(router.state.location.pathname).toBe("/acme/dashboards");
});
it("reloads the same page for a different account without saving old-account edits", async () => {
  const { router } = await _open(); await screen.findByRole("textbox", { name: "Page title" });
  const oldEditor = mocks.session!.editor;
  act(() => { oldEditor.commands.insertContent("Private to first account"); });
  mocks.accountId = OTHER_ACCOUNT_ID;
  documentJson = { ...DataPageDocument.makeEmpty(), header: { title: "Second account page" } };
  announceAccount();
  await act(async () => { router.update({ context: { ...router.options.context, user: _user() } }); await router.invalidate(); });
  expect(await screen.findByDisplayValue("Second account page")).toBeTruthy();
  expect(oldEditor.isDestroyed).toBe(true);
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
  expect(requests.at(-1)?.account).toBe(`Bearer token-${mocks.accountId}`);
});

it.each([
  ["", "", true], ["", "Existing content", false], ["Existing title", "", false],
])("focuses only a completely empty page without router state (%s, %s)", async (title, content, focused) => {
  const pageDocument = DataPageDocument.makeEmpty(); pageDocument.header.title = title;
  if (content) { pageDocument.blocks = [{ type: "paragraph", id: "paragraph", content: [{ type: "text", text: content }] }]; }
  documentJson = pageDocument;
  await _open(); const field = await screen.findByRole("textbox", { name: "Page title" });
  expect(document.activeElement === field).toBe(focused);
});
it("does not reuse title-focus state after showing their version", async () => {
  await _open({ startInTitle: true }); await screen.findByRole("textbox", { name: "Page title" });
  saveResult = "stale";
  act(() => { mocks.session!.editor.commands.insertContent("My edits"); });
  await act(async () => { await mocks.session!.saving.saveNow(); });
  const previous = mocks.session!.editor;
  fireEvent.click(await screen.findByRole("button", { name: "Show their version" }));
  await waitFor(() => expect(mocks.session!.editor).not.toBe(previous));
  expect(document.activeElement).not.toBe(screen.getByRole("textbox", { name: "Page title" }));
});
it("clears a previous reload mark once its draft opens", async () => {
  sessionStorage.setItem(`avandar:page-reload:${DATA_PAGE_ID}`, "1");
  await _open(); await screen.findByRole("textbox", { name: "Page title" });
  await waitFor(() => expect(sessionStorage.getItem(`avandar:page-reload:${DATA_PAGE_ID}`)).toBeNull());
});


it("keeps a known editor denial ahead of both older cached draft responses offline", async () => {
  const { router } = await _open();
  await screen.findByRole("textbox", { name: "Page title" });
  const cachedDrafts = new Map(cache);
  expect(cache.size).toBe(2);
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards", params: { workspaceSlug: "acme" } }); });
  mocks.canAccess.mockResolvedValue(false);
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID } }); });
  await screen.findByText("Viewer destination");
  expect(cache).toEqual(cachedDrafts);

  offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  const readsBefore = requests.length;
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID } }); });
  expect(await screen.findByText("Viewer destination")).toBeTruthy();
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
  expect(requests).toHaveLength(readsBefore);
  expect(cache).toEqual(cachedDrafts);
});

it("clears a known denial only after live editor access succeeds again", async () => {
  const { router } = await _open();
  await screen.findByRole("textbox", { name: "Page title" });
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards", params: { workspaceSlug: "acme" } }); });
  mocks.canAccess.mockResolvedValue(false);
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID } }); });
  await screen.findByText("Viewer destination");
  expect(localStorage.getItem(`avandar:data-page-access-denied:${USER_ID}:${DATA_PAGE_ID}`)).not.toBeNull();
  mocks.canAccess.mockResolvedValue(true);
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID } }); });
  await screen.findByRole("textbox", { name: "Page title" });
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards", params: { workspaceSlug: "acme" } }); });
  offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID } }); });
  expect(await screen.findByRole("textbox", { name: "Page title" })).toHaveValue("Meals");
});


function _makeLocalClient(db: DatabaseSync) {
  return createTestClient({
    isDesktop: () => true,
    waitForPlatform: async () => "desktop",
    getCurrentSession: async () => ({ ...makeSession(), user: { ...makeSession().user, id: mocks.accountId } }),
    sqliteTransport: {
      query: async ({ sql, params }) => ({ rows: db.prepare(sql).all(...params as SQLInputValue[]) }),
      run: async () => ({ changes: 0, lastInsertRowid: 0 }),
    },
    transaction: async ({ statements }) => {
      db.exec("begin");
      try {
        const results = statements.map(({ sql, params }) => ({ changes: Number(db.prepare(sql).run(...params as SQLInputValue[]).changes) }));
        db.exec("commit");
        return { results };
      } catch (error) {
        db.exec("rollback");
        throw error;
      }
    },
  }).client;
}

function _makeLocalDatabase(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    create table user_profiles (id text primary key, workspace_id text, user_id text);
    create table _data_page_drafts_owner (singleton integer primary key, account_id text not null);
    create table _data_pages_local (data_page_id text primary key, account_id text not null);
    create table data_pages (
      id text primary key, workspace_id text, owner_id text, owner_profile_id text,
      name text, config text, created_at text, updated_at text
    );
    create table data_pages__drafts (
      data_page_id text primary key, document text, revision integer,
      original_config text, updated_at text, updated_by text
    );
  `);
  db.prepare("insert into user_profiles values ('profile', ?, ?)").run(WORKSPACE_ID, USER_ID);
  db.prepare("insert into _data_page_drafts_owner values (1, ?)").run(USER_ID);
  return db;
}

it.each(["enable-data-pages", ""])("reopens a locally created SQLite page after client recreation with flags %s", async (flag) => {
  const db = _makeLocalDatabase();
  try {
    const id = await _makeLocalClient(db).createPage({
      workspaceId: WORKSPACE_ID, name: "Local words", document: { ...DataPageDocument.makeEmpty(), header: { title: "Local words" } },
    });
    const reopenedClient = _makeLocalClient(db);
    vi.mocked(DataPageDraftClient.isCreatedLocally).mockImplementation(reopenedClient.isCreatedLocally);
    vi.mocked(DataPageDraftClient.hasDraft).mockImplementation(reopenedClient.hasDraft);
    vi.mocked(DataPageDraftClient.getDraft).mockImplementation(reopenedClient.getDraft);
    vi.stubEnv("VITE_FEATURE_FLAGS", flag);
    mocks.canAccess.mockResolvedValue(false);
    await _open({ dataPageId: id });
    if (flag) {
      expect(await screen.findByRole("textbox", { name: "Page title" })).toHaveValue("Local words");
    } else {
      expect(await screen.findByRole("heading", { name: "Reload to open this page" })).toBeTruthy();
      expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
      expect(DataPageDraftClient.getDraft).not.toHaveBeenCalled();
    }
  } finally {
    cleanup();
    db.close();
  }
});

it("does not apply another account's known denial to a cached offline editor", async () => {
  const { router } = await _open();
  await screen.findByRole("textbox", { name: "Page title" });
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards", params: { workspaceSlug: "acme" } }); });
  mocks.accountId = OTHER_ACCOUNT_ID;
  announceAccount();
  documentJson = { ...DataPageDocument.makeEmpty(), header: { title: "Other account words" } };
  await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
  await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
  mocks.accountId = USER_ID;
  announceAccount();
  mocks.canAccess.mockResolvedValue(false);
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID } }); });
  await screen.findByText("Viewer destination");
  mocks.accountId = OTHER_ACCOUNT_ID;
  announceAccount();
  router.update({ context: { ...router.options.context, user: _user() } });
  offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID } }); });
  expect(await screen.findByRole("textbox", { name: "Page title" })).toHaveValue("Other account words");
});


it("keeps a denied SQLite mirror closed offline without deleting its document", async () => {
  const db = _makeLocalDatabase();
  try {
    const client = _makeLocalClient(db);
    const id = await client.createPage({ workspaceId: WORKSPACE_ID, name: "Mirrored page", document: { ...DataPageDocument.makeEmpty(), header: { title: "Authored words" } } });
    // A mirrored page has no local-creation record, even if its row is owned.
    db.exec("delete from _data_pages_local");
    vi.mocked(DataPageDraftClient.isCreatedLocally).mockImplementation(client.isCreatedLocally);
    vi.mocked(DataPageDraftClient.hasDraft).mockImplementation(client.hasDraft);
    vi.mocked(DataPageDraftClient.getDraft).mockImplementation(client.getDraft);
    const { router } = await _open({ dataPageId: id });
    await screen.findByRole("textbox", { name: "Page title" });
    const before = db.prepare("select * from data_pages__drafts").all();
    await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards", params: { workspaceSlug: "acme" } }); });
    mocks.canAccess.mockResolvedValue(false);
    await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: id } }); });
    await screen.findByText("Viewer destination");
    mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
    vi.mocked(DataPageDraftClient.hasDraft).mockClear();
    vi.mocked(DataPageDraftClient.getDraft).mockClear();
    await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: id } }); });
    expect(await screen.findByText("Viewer destination")).toBeTruthy();
    expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
    expect(DataPageDraftClient.getDraft).not.toHaveBeenCalled();
    expect(db.prepare("select * from data_pages__drafts").all()).toEqual(before);
  } finally {
    cleanup();
    db.close();
  }
});

it("keeps the previous account's denial when a new account passes a stale route's live check", async () => {
  const { router } = await _open();
  await screen.findByRole("textbox", { name: "Page title" });
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards", params: { workspaceSlug: "acme" } }); });
  mocks.canAccess.mockResolvedValue(false);
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID } }); });
  await screen.findByText("Viewer destination");
  const key = `avandar:data-page-access-denied:${USER_ID}:${DATA_PAGE_ID}`;
  expect(localStorage.getItem(key)).not.toBeNull();
  mocks.accountId = OTHER_ACCOUNT_ID;
  announceAccount();
  mocks.canAccess.mockResolvedValue(true);
  await act(async () => { await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dataPageId", params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID } }); });
  expect(DataPageAccessDenials.has({ accountId: USER_ID as User.Id, dataPageId: DATA_PAGE_ID })).toBe(true);
});


async function _checkAccess(routeAccountId: string | undefined): Promise<void> {
  const beforeLoad = Route.options.beforeLoad;
  if (beforeLoad === undefined) {
    throw new Error("The editor route must define beforeLoad");
  }
  await beforeLoad({
    params: { dataPageId: DATA_PAGE_ID, workspaceSlug: "acme" },
    context: {
      queryClient: new QueryClient(),
      user: routeAccountId === undefined ? undefined : createPartialDoubleForTest<User.T>({ id: routeAccountId }),
    },
  } as Parameters<typeof beforeLoad>[0]);
}

function _emitAccessAuth(event: AuthChangeEvent, accountId: string | undefined): void {
  mocks.accountId = accountId ?? "";
  const session = accountId === undefined ? null : { ...makeSession(), user: { ...makeSession().user, id: accountId } };
  mocks.authListeners.forEach((listener) => { listener(event, session); });
}

it.each([USER_ID, undefined])("records the active account's denial despite route account %s", async (routeAccountId) => {
  mocks.accountId = OTHER_ACCOUNT_ID;
  await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
  await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
  mocks.canAccess.mockResolvedValue(false);
  await expect(_checkAccess(routeAccountId)).rejects.toMatchObject({ options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" } });
  expect(localStorage.getItem(`avandar:data-page-access-denied:${OTHER_ACCOUNT_ID}:${DATA_PAGE_ID}`)).not.toBeNull();
  expect(localStorage.getItem(`avandar:data-page-access-denied:${USER_ID}:${DATA_PAGE_ID}`)).toBeNull();
  offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  const reads = requests.length;
  await expect(_checkAccess(OTHER_ACCOUNT_ID)).rejects.toMatchObject({ options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" } });
  expect(requests).toHaveLength(reads);
});

it.each([USER_ID, undefined])("checks the active account's offline denial despite route account %s", async (routeAccountId) => {
  mocks.accountId = OTHER_ACCOUNT_ID;
  await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
  await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
  mocks.canAccess.mockResolvedValue(false);
  await expect(_checkAccess(OTHER_ACCOUNT_ID)).rejects.toMatchObject({ options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" } });
  offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  const reads = requests.length;
  await expect(_checkAccess(routeAccountId)).rejects.toMatchObject({ options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" } });
  expect(requests).toHaveLength(reads);
});

it("does not use a stale route account's denial for the active account's offline cache", async () => {
  mocks.canAccess.mockResolvedValue(false);
  await expect(_checkAccess(USER_ID)).rejects.toMatchObject({ options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" } });
  mocks.accountId = OTHER_ACCOUNT_ID;
  announceAccount();
  await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
  await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
  offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  await expect(_checkAccess(USER_ID)).resolves.toBeUndefined();
  expect(DataPageAccessDenials.has({ accountId: USER_ID as User.Id, dataPageId: DATA_PAGE_ID })).toBe(true);
});

it("refuses an unbound access check before reading any cached draft", async () => {
  mocks.getCurrentSession.mockResolvedValue(undefined);
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  vi.mocked(DataPageDraftClient.hasDraft).mockResolvedValue(true);
  await expect(_checkAccess(undefined)).rejects.toThrow("account");
  expect(mocks.canAccess).not.toHaveBeenCalled();
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
});

it.each(["allow", "deny", "unavailable"].flatMap((outcome) => [
  { outcome, notify: true }, { outcome, notify: false },
]))("rejects an account change during the live $outcome without cached fallback (notification: $notify)", async ({ outcome, notify }) => {
  const pending = Promise.withResolvers<boolean>();
  mocks.canAccess.mockReturnValueOnce(pending.promise);
  const checking = _checkAccess(USER_ID);
  const rejected = expect(checking).rejects.toThrow("account changed");
  await waitFor(() => expect(mocks.canAccess).toHaveBeenCalledOnce());
  if (notify) { _emitAccessAuth("SIGNED_IN", OTHER_ACCOUNT_ID); }
  else { mocks.accountId = OTHER_ACCOUNT_ID; }
  if (outcome === "unavailable") { pending.reject(new Error("Access unavailable")); }
  else { pending.resolve(outcome === "allow"); }
  await rejected;
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
  expect(localStorage.length).toBe(0);
  expect(mocks.authListeners.size).toBe(0);
});

it("rejects account changes while its initial access session is being read", async () => {
  const pending = Promise.withResolvers<Session | undefined>();
  mocks.getCurrentSession.mockReturnValueOnce(pending.promise);
  const checking = _checkAccess(USER_ID);
  const rejected = expect(checking).rejects.toThrow("account changed");
  await waitFor(() => expect(mocks.getCurrentSession).toHaveBeenCalledOnce());
  _emitAccessAuth("SIGNED_IN", OTHER_ACCOUNT_ID);
  pending.resolve({ ...makeSession(), user: { ...makeSession().user, id: OTHER_ACCOUNT_ID } });
  await rejected;
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
  expect(mocks.authListeners.size).toBe(0);
});

it("rejects a cached access proof completed after its account changed", async () => {
  const pending = Promise.withResolvers<boolean>();
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  vi.mocked(DataPageDraftClient.hasDraft).mockReturnValueOnce(pending.promise);
  const checking = _checkAccess(USER_ID);
  const rejected = expect(checking).rejects.toThrow("account changed");
  await waitFor(() => expect(DataPageDraftClient.hasDraft).toHaveBeenCalledOnce());
  _emitAccessAuth("SIGNED_IN", OTHER_ACCOUNT_ID);
  pending.resolve(true);
  await rejected;
  expect(mocks.authListeners.size).toBe(0);
});

it("rejects a pending access proof after sign-out and sign-in by the same account", async () => {
  const pending = Promise.withResolvers<boolean>();
  mocks.canAccess.mockReturnValueOnce(pending.promise);
  const checking = _checkAccess(USER_ID);
  const rejected = expect(checking).rejects.toThrow("account changed");
  await waitFor(() => expect(mocks.canAccess).toHaveBeenCalledOnce());
  _emitAccessAuth("SIGNED_OUT", undefined);
  _emitAccessAuth("SIGNED_IN", USER_ID);
  pending.resolve(true);
  await rejected;
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
  expect(mocks.authListeners.size).toBe(0);
});

it.each(["session", "permission", "cache"])("keeps same-account token refresh valid during the %s access check", async (boundary) => {
  const pending = Promise.withResolvers<boolean>();
  const sessionRead = Promise.withResolvers<Session | undefined>();
  if (boundary === "session") { mocks.getCurrentSession.mockReturnValueOnce(sessionRead.promise); }
  else if (boundary === "permission") { mocks.canAccess.mockReturnValueOnce(pending.promise); }
  else {
    mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
    vi.mocked(DataPageDraftClient.hasDraft).mockReturnValueOnce(pending.promise);
  }
  const checking = _checkAccess(USER_ID);
  await waitFor(() => {
    if (boundary === "session") { expect(mocks.getCurrentSession).toHaveBeenCalledOnce(); }
    else if (boundary === "permission") { expect(mocks.canAccess).toHaveBeenCalledOnce(); }
    else { expect(DataPageDraftClient.hasDraft).toHaveBeenCalledOnce(); }
  });
  _emitAccessAuth("TOKEN_REFRESHED", USER_ID);
  sessionRead.resolve(makeSession("refreshed-token"));
  pending.resolve(true);
  await expect(checking).resolves.toBeUndefined();
  expect(mocks.authListeners.size).toBe(0);
});


it("clears the active account's denial after live allowance despite stale route context", async () => {
  mocks.accountId = OTHER_ACCOUNT_ID;
  await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
  await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
  mocks.canAccess.mockResolvedValue(false);
  await expect(_checkAccess(OTHER_ACCOUNT_ID)).rejects.toMatchObject({ options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" } });
  mocks.canAccess.mockResolvedValue(true);
  await expect(_checkAccess(USER_ID)).resolves.toBeUndefined();
  expect(DataPageAccessDenials.has({ accountId: OTHER_ACCOUNT_ID as User.Id, dataPageId: DATA_PAGE_ID })).toBe(false);
  offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  await expect(_checkAccess(USER_ID)).resolves.toBeUndefined();
});

it("rejects local creation proof completed after the authenticated account changes", async () => {
  const pending = Promise.withResolvers<boolean>();
  mocks.canAccess.mockResolvedValue(false);
  vi.mocked(DataPageDraftClient.isCreatedLocally).mockReturnValueOnce(pending.promise);
  const checking = _checkAccess(USER_ID);
  const rejected = expect(checking).rejects.toThrow("account changed");
  await waitFor(() => expect(DataPageDraftClient.isCreatedLocally).toHaveBeenCalledOnce());
  _emitAccessAuth("SIGNED_IN", OTHER_ACCOUNT_ID);
  pending.resolve(true);
  await rejected;
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
  expect(localStorage.length).toBe(0);
  expect(mocks.authListeners.size).toBe(0);
});

it("keeps a newer live denial ahead of an already pending cached access proof", async () => {
  const pending = Promise.withResolvers<boolean>();
  mocks.canAccess.mockRejectedValueOnce(new Error("Access unavailable"));
  vi.mocked(DataPageDraftClient.hasDraft).mockReturnValueOnce(pending.promise);
  const checking = _checkAccess(USER_ID);
  const rejected = expect(checking).rejects.toMatchObject({ options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" } });
  await waitFor(() => expect(DataPageDraftClient.hasDraft).toHaveBeenCalledOnce());
  mocks.canAccess.mockResolvedValue(false);
  await expect(_checkAccess(USER_ID)).rejects.toMatchObject({ options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" } });
  pending.resolve(true);
  await rejected;
  expect(localStorage.getItem(`avandar:data-page-access-denied:${USER_ID}:${DATA_PAGE_ID}`)).not.toBeNull();
  expect(mocks.authListeners.size).toBe(0);
});

it.each([false, true])("keeps a newer denial when an earlier allow finishes auth revalidation (prior denial: %s)", async (priorDenial) => {
  await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
  await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
  if (priorDenial) {
    mocks.canAccess.mockResolvedValueOnce(false);
    await expect(_checkAccess(USER_ID)).rejects.toMatchObject({ options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" } });
  }
  const revalidation = Promise.withResolvers<Session | undefined>();
  mocks.getCurrentSession.mockClear().mockResolvedValueOnce(makeSession()).mockReturnValueOnce(revalidation.promise);
  mocks.canAccess.mockResolvedValueOnce(true);
  const earlier = _checkAccess(USER_ID).then(() => false, () => true);
  await waitFor(() => expect(mocks.getCurrentSession).toHaveBeenCalledTimes(2));
  mocks.canAccess.mockResolvedValueOnce(false);
  await expect(_checkAccess(USER_ID)).rejects.toMatchObject({ options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" } });
  revalidation.resolve(makeSession());
  const earlierWasBlocked = await earlier;

  offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  const reads = requests.length;
  await expect(_checkAccess(USER_ID)).rejects.toMatchObject({ options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" } });
  expect(earlierWasBlocked).toBe(true);
  expect(requests).toHaveLength(reads);

  mocks.canAccess.mockResolvedValueOnce(true);
  await expect(_checkAccess(USER_ID)).resolves.toBeUndefined();
  await expect(_checkAccess(USER_ID)).resolves.toBeUndefined();
});
