import { Model } from "@avandar/models";
import { describe, expect, it, vi } from "vitest";
import { DataPageRouteResolver } from "@/clients/dataPages/DataPageRouteResolver/DataPageRouteResolver";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { IDataPageRouteUtils } from "@/clients/dataPages/DataPageRouteResolver/DataPageRouteResolver";

const DATA_PAGE_ID = "11111111-1111-4111-8111-111111111111" as DataPage.Id;
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222" as Workspace.Id;
const OTHER_WORKSPACE_ID =
  "33333333-3333-4333-8333-333333333333" as Workspace.Id;

function _createDataPage(
  params: Readonly<{
    visibility: DataPage.Visibility;
    slug?: string;
    workspaceId?: Workspace.Id;
  }>,
): DataPage.T {
  return Model.make("DataPage", {
    id: DATA_PAGE_ID,
    workspaceId: params.workspaceId ?? WORKSPACE_ID,
    config: {},
    createdAt: "2026-08-14T00:00:00.000Z",
    description: undefined,
    visibility: params.visibility,
    isPublic: params.visibility === "public",
    isRestricted: false,
    pageType: "dashboard",
    name: "Dashboard",
    ownerId: "44444444-4444-4444-8444-444444444444" as DataPage.T["ownerId"],
    ownerProfileId:
      "55555555-5555-4555-8555-555555555555" as DataPage.T["ownerProfileId"],
    slug: params.slug,
    updatedAt: "2026-08-14T00:00:00.000Z",
  });
}

function _createDeps(
  overrides: Readonly<Partial<IDataPageRouteUtils>> = {},
): IDataPageRouteUtils {
  return {
    getById: vi.fn().mockResolvedValue(undefined),
    findBySlug: vi.fn().mockResolvedValue([]),
    getViewerWorkspaces: vi
      .fn()
      .mockResolvedValue([{ id: WORKSPACE_ID, slug: "acme" }]),
    isAuthenticated: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

describe("DataPageRouteResolver.makeDataPageRouteOutcomeFromPublicRoute", () => {
  it("renders a public dashboard reached by its slug", async () => {
    const dataPage = _createDataPage({ visibility: "public", slug: "q3" });
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromPublicRoute({
        slugOrId: "q3",
        deps: _createDeps({
          findBySlug: vi.fn().mockResolvedValue([dataPage]),
        }),
      });

    expect(outcome).toEqual({ kind: "render", dataPage });
  });

  it("canonicalizes a public id onto its slug URL", async () => {
    const dataPage = _createDataPage({ visibility: "public", slug: "q3" });
    const getById = vi.fn().mockResolvedValue(dataPage);
    const findBySlug = vi.fn().mockResolvedValue([]);
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromPublicRoute({
        slugOrId: DATA_PAGE_ID,
        deps: _createDeps({ getById, findBySlug }),
      });

    expect(outcome).toEqual({ kind: "redirectToPublic", slugOrId: "q3" });
    expect(getById).toHaveBeenCalledWith(DATA_PAGE_ID);
    expect(findBySlug).not.toHaveBeenCalled();
  });

  it("renders a public dashboard by id when it has no slug", async () => {
    const dataPage = _createDataPage({ visibility: "public" });
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromPublicRoute({
        slugOrId: DATA_PAGE_ID,
        deps: _createDeps({ getById: vi.fn().mockResolvedValue(dataPage) }),
      });

    expect(outcome).toEqual({ kind: "render", dataPage });
  });

  it("forwards a stale public id after a dashboard becomes workspace-only", async () => {
    const dataPage = _createDataPage({ visibility: "workspace", slug: "q3" });
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromPublicRoute({
        slugOrId: DATA_PAGE_ID,
        deps: _createDeps({ getById: vi.fn().mockResolvedValue(dataPage) }),
      });

    expect(outcome).toEqual({
      kind: "redirectToWorkspace",
      workspaceSlug: "acme",
      slugOrId: "q3",
    });
  });

  it("forwards a stale public slug after a dashboard becomes workspace-only", async () => {
    const dataPage = _createDataPage({ visibility: "workspace", slug: "q3" });
    const findBySlug = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([dataPage]);
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromPublicRoute({
        slugOrId: "q3",
        deps: _createDeps({ findBySlug }),
      });

    expect(outcome).toEqual({
      kind: "redirectToWorkspace",
      workspaceSlug: "acme",
      slugOrId: "q3",
    });
    expect(findBySlug).toHaveBeenNthCalledWith(1, {
      slug: "q3",
      visibility: "public",
    });
    expect(findBySlug).toHaveBeenNthCalledWith(2, {
      slug: "q3",
      visibility: "workspace",
    });
  });

  it("makes anonymous missing and inaccessible links indistinguishable", async () => {
    // The inaccessible case must really exist as a workspace data page,
    // otherwise both halves would take the same missing-data-page path and the
    // comparison below would only prove that a code path equals itself.
    const inaccessibleDataPage = _createDataPage({
      visibility: "workspace",
      slug: "q3",
    });
    const anonymousDeps = _createDeps({
      getById: vi.fn().mockResolvedValue(undefined),
      findBySlug: vi.fn().mockResolvedValue([]),
      isAuthenticated: vi.fn().mockResolvedValue(false),
    });
    const inaccessibleDeps = _createDeps({
      getById: vi.fn().mockResolvedValue(undefined),
      findBySlug: vi
        .fn()
        .mockImplementation(
          async (params: Readonly<{ visibility: "public" | "workspace" }>) => {
            return params.visibility === "workspace"
              ? [inaccessibleDataPage]
              : [];
          },
        ),
      isAuthenticated: vi.fn().mockResolvedValue(false),
    });

    const [missingOutcome, inaccessibleOutcome] = await Promise.all([
      DataPageRouteResolver.makeDataPageRouteOutcomeFromPublicRoute({
        slugOrId: "does-not-exist",
        deps: anonymousDeps,
      }),
      DataPageRouteResolver.makeDataPageRouteOutcomeFromPublicRoute({
        slugOrId: inaccessibleDataPage.slug ?? "q3",
        deps: inaccessibleDeps,
      }),
    ]);

    expect(missingOutcome).toEqual({ kind: "signIn" });
    expect(inaccessibleOutcome).toEqual({ kind: "signIn" });
    expect(inaccessibleOutcome).toEqual(missingOutcome);
  });

  it("does not guess between duplicate workspace slugs", async () => {
    const findBySlug = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        _createDataPage({ visibility: "workspace", slug: "q3" }),
        _createDataPage({
          visibility: "workspace",
          slug: "q3",
          workspaceId: OTHER_WORKSPACE_ID,
        }),
      ]);
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromPublicRoute({
        slugOrId: "q3",
        deps: _createDeps({ findBySlug }),
      });

    expect(outcome).toEqual({ kind: "denied" });
  });

  it("denies drafts because they have no viewer URL", async () => {
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromPublicRoute({
        slugOrId: DATA_PAGE_ID,
        deps: _createDeps({
          getById: vi
            .fn()
            .mockResolvedValue(
              _createDataPage({ visibility: "draft", slug: "q3" }),
            ),
        }),
      });

    expect(outcome).toEqual({ kind: "denied" });
  });
});

describe("DataPageRouteResolver.makeDataPageRouteOutcomeFromWorkspaceRoute", () => {
  it("renders a workspace dashboard reached by its slug", async () => {
    const dataPage = _createDataPage({ visibility: "workspace", slug: "q3" });
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromWorkspaceRoute({
        slugOrId: "q3",
        workspaceSlug: "acme",
        deps: _createDeps({
          findBySlug: vi.fn().mockResolvedValue([dataPage]),
        }),
      });

    expect(outcome).toEqual({ kind: "render", dataPage });
  });

  it("forwards a stale workspace id after a dashboard becomes public", async () => {
    const dataPage = _createDataPage({ visibility: "public", slug: "q3" });
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromWorkspaceRoute({
        slugOrId: DATA_PAGE_ID,
        workspaceSlug: "acme",
        deps: _createDeps({ getById: vi.fn().mockResolvedValue(dataPage) }),
      });

    expect(outcome).toEqual({ kind: "redirectToPublic", slugOrId: "q3" });
  });

  it("forwards a stale workspace slug after a dashboard becomes public", async () => {
    const dataPage = _createDataPage({ visibility: "public", slug: "q3" });
    const findBySlug = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([dataPage]);
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromWorkspaceRoute({
        slugOrId: "q3",
        workspaceSlug: "acme",
        deps: _createDeps({ findBySlug }),
      });

    expect(outcome).toEqual({ kind: "redirectToPublic", slugOrId: "q3" });
    expect(findBySlug).toHaveBeenNthCalledWith(1, {
      slug: "q3",
      visibility: "workspace",
      workspaceId: WORKSPACE_ID,
    });
    expect(findBySlug).toHaveBeenNthCalledWith(2, {
      slug: "q3",
      visibility: "public",
    });
  });

  it("denies a workspace dashboard id belonging to another workspace", async () => {
    const dataPage = _createDataPage({
      visibility: "workspace",
      slug: "q3",
      workspaceId: OTHER_WORKSPACE_ID,
    });
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromWorkspaceRoute({
        slugOrId: DATA_PAGE_ID,
        workspaceSlug: "acme",
        deps: _createDeps({ getById: vi.fn().mockResolvedValue(dataPage) }),
      });

    expect(outcome).toEqual({ kind: "denied" });
  });

  it("denies a non-member before looking up a dashboard", async () => {
    const getById = vi.fn().mockResolvedValue(undefined);
    const findBySlug = vi.fn().mockResolvedValue([]);
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromWorkspaceRoute({
        slugOrId: "q3",
        workspaceSlug: "not-mine",
        deps: _createDeps({ getById, findBySlug }),
      });

    expect(outcome).toEqual({ kind: "denied" });
    expect(getById).not.toHaveBeenCalled();
    expect(findBySlug).not.toHaveBeenCalled();
  });

  it("canonicalizes a workspace id onto its slug URL", async () => {
    const dataPage = _createDataPage({ visibility: "workspace", slug: "q3" });
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromWorkspaceRoute({
        slugOrId: DATA_PAGE_ID,
        workspaceSlug: "acme",
        deps: _createDeps({ getById: vi.fn().mockResolvedValue(dataPage) }),
      });

    expect(outcome).toEqual({
      kind: "redirectToWorkspace",
      workspaceSlug: "acme",
      slugOrId: "q3",
    });
  });

  it("denies a draft reached through a workspace URL", async () => {
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromWorkspaceRoute({
        slugOrId: DATA_PAGE_ID,
        workspaceSlug: "acme",
        deps: _createDeps({
          getById: vi
            .fn()
            .mockResolvedValue(
              _createDataPage({ visibility: "draft", slug: "q3" }),
            ),
        }),
      });

    expect(outcome).toEqual({ kind: "denied" });
  });
});
