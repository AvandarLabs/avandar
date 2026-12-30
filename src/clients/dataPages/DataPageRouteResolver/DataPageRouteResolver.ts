import { matchLiteral, propEq } from "@avandar/utils";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";

const UUID_SHAPED =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

/** Whether a route segment belongs to the data page ID namespace. */
function _isUuidShaped(value: string): boolean {
  return UUID_SHAPED.test(value);
}

/** The action a data page viewer route must take for a route segment. */
export type DataPageRouteOutcome =
  | { kind: "render"; dataPage: DataPage.T }
  | { kind: "redirectToPublic"; slugOrId: string }
  | { kind: "redirectToWorkspace"; workspaceSlug: string; slugOrId: string }
  | { kind: "signIn" }
  | { kind: "denied" };

/** A workspace that the current viewer belongs to. */
export type ViewerWorkspace = { id: Workspace.Id; slug: string };

/** The data reads required by data page viewer-route resolution. */
export type IDataPageRouteUtils = {
  getById: (id: DataPage.Id) => Promise<DataPage.T | undefined>;
  findBySlug: (
    params: Readonly<{
      slug: string;
      visibility: "public" | "workspace";
      workspaceId?: Workspace.Id;
    }>,
  ) => Promise<DataPage.T[]>;
  getViewerWorkspaces: () => Promise<ViewerWorkspace[]>;
  isAuthenticated: () => Promise<boolean>;
};

function _getDataPageIdFromSlugOrId(slugOrId: string): DataPage.Id {
  return slugOrId as DataPage.Id;
}

async function _buildWorkspaceRedirect(
  params: Readonly<{
    dataPage: DataPage.T;
    deps: IDataPageRouteUtils;
  }>,
): Promise<DataPageRouteOutcome> {
  const { dataPage, deps } = params;
  const workspace = (await deps.getViewerWorkspaces()).find(
    propEq("id", dataPage.workspaceId),
  );

  if (workspace === undefined) {
    return (await deps.isAuthenticated())
      ? { kind: "denied" }
      : { kind: "signIn" };
  }

  return {
    kind: "redirectToWorkspace",
    workspaceSlug: workspace.slug,
    slugOrId: dataPage.slug ?? dataPage.id,
  };
}

async function _buildPublicMissOutcome(
  params: Readonly<{
    slugOrId: string;
    deps: IDataPageRouteUtils;
  }>,
): Promise<DataPageRouteOutcome> {
  const { slugOrId, deps } = params;

  if (!(await deps.isAuthenticated())) {
    return { kind: "signIn" };
  }

  if (_isUuidShaped(slugOrId)) {
    return { kind: "denied" };
  }

  const matchingWorkspaceDataPages = await deps.findBySlug({
    slug: slugOrId,
    visibility: "workspace",
  });
  const onlyMatchingWorkspaceDataPage =
    matchingWorkspaceDataPages.length === 1
      ? matchingWorkspaceDataPages[0]
      : undefined;

  if (onlyMatchingWorkspaceDataPage === undefined) {
    return { kind: "denied" };
  }

  return await _buildWorkspaceRedirect({
    dataPage: onlyMatchingWorkspaceDataPage,
    deps,
  });
}

/** Resolves the canonical public data page URL, `/d/<slugOrId>`. */
async function _makeDataPageRouteOutcomeFromPublicRoute(
  params: Readonly<{ slugOrId: string; deps: IDataPageRouteUtils }>,
): Promise<DataPageRouteOutcome> {
  const { slugOrId, deps } = params;
  const candidate = _isUuidShaped(slugOrId)
    ? await deps.getById(_getDataPageIdFromSlugOrId(slugOrId))
    : (await deps.findBySlug({ slug: slugOrId, visibility: "public" }))[0];

  if (candidate === undefined) {
    return await _buildPublicMissOutcome({ slugOrId, deps });
  }

  return await matchLiteral(candidate.visibility, {
    public: (): DataPageRouteOutcome => {
      if (candidate.slug !== undefined && candidate.slug !== slugOrId) {
        return { kind: "redirectToPublic", slugOrId: candidate.slug };
      }

      return { kind: "render", dataPage: candidate };
    },
    workspace: async (): Promise<DataPageRouteOutcome> => {
      return await _buildWorkspaceRedirect({ dataPage: candidate, deps });
    },
    draft: (): DataPageRouteOutcome => {
      return { kind: "denied" };
    },
  });
}

async function _getWorkspaceRouteCandidate(
  params: Readonly<{
    slugOrId: string;
    workspace: ViewerWorkspace;
    deps: IDataPageRouteUtils;
  }>,
): Promise<DataPage.T | undefined> {
  const { slugOrId, workspace, deps } = params;

  if (_isUuidShaped(slugOrId)) {
    return await deps.getById(_getDataPageIdFromSlugOrId(slugOrId));
  }

  const workspaceDataPage = (
    await deps.findBySlug({
      slug: slugOrId,
      visibility: "workspace",
      workspaceId: workspace.id,
    })
  )[0];

  return (
    workspaceDataPage ??
    (await deps.findBySlug({ slug: slugOrId, visibility: "public" }))[0]
  );
}

function _buildWorkspaceRouteOutcome(
  params: Readonly<{
    candidate: DataPage.T;
    workspace: ViewerWorkspace;
    workspaceSlug: string;
    slugOrId: string;
  }>,
): DataPageRouteOutcome {
  const { candidate, workspace, workspaceSlug, slugOrId } = params;

  return matchLiteral(candidate.visibility, {
    public: (): DataPageRouteOutcome => {
      return {
        kind: "redirectToPublic",
        slugOrId: candidate.slug ?? candidate.id,
      };
    },
    workspace: (): DataPageRouteOutcome => {
      if (candidate.workspaceId !== workspace.id) {
        return { kind: "denied" };
      }

      if (candidate.slug !== undefined && candidate.slug !== slugOrId) {
        return {
          kind: "redirectToWorkspace",
          workspaceSlug,
          slugOrId: candidate.slug,
        };
      }

      return { kind: "render", dataPage: candidate };
    },
    draft: (): DataPageRouteOutcome => {
      return { kind: "denied" };
    },
  });
}

/** Resolves the workspace data page URL, `/<workspaceSlug>/d/<slugOrId>`. */
async function _makeDataPageRouteOutcomeFromWorkspaceRoute(
  params: Readonly<{
    slugOrId: string;
    workspaceSlug: string;
    deps: IDataPageRouteUtils;
  }>,
): Promise<DataPageRouteOutcome> {
  const { slugOrId, workspaceSlug, deps } = params;
  const workspace = (await deps.getViewerWorkspaces()).find(
    propEq("slug", workspaceSlug),
  );

  if (workspace === undefined) {
    return { kind: "denied" };
  }

  const candidate = await _getWorkspaceRouteCandidate({
    slugOrId,
    workspace,
    deps,
  });

  if (candidate === undefined) {
    return { kind: "denied" };
  }

  return _buildWorkspaceRouteOutcome({
    candidate,
    workspace,
    workspaceSlug,
    slugOrId,
  });
}

/** Resolves public and workspace data page viewer routes. */
export const DataPageRouteResolver = {
  /** Returns whether a route segment belongs to the data page ID namespace. */
  isUuidShaped: _isUuidShaped,
  /** Resolves the canonical public data page route. */
  makeDataPageRouteOutcomeFromPublicRoute:
    _makeDataPageRouteOutcomeFromPublicRoute,
  /** Resolves the canonical workspace data page route. */
  makeDataPageRouteOutcomeFromWorkspaceRoute:
    _makeDataPageRouteOutcomeFromWorkspaceRoute,
};
