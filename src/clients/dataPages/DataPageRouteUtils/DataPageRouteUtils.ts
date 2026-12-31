import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import type { IDataPageRouteUtils } from "@/clients/dataPages/DataPageRouteResolver/DataPageRouteResolver";

/** Binds data page viewer-route reads to authenticated application clients. */
export const DataPageRouteUtils: IDataPageRouteUtils = {
  getById: async (id) => {
    return await DataPageClient.getById({ id });
  },
  findBySlug: async ({ slug, visibility, workspaceId }) => {
    return await DataPageClient.getAll({
      where: {
        slug: { eq: slug },
        visibility: { eq: visibility },
        ...(workspaceId === undefined
          ? {}
          : { workspace_id: { eq: workspaceId } }),
      },
    });
  },
  getViewerWorkspaces: async () => {
    return await WorkspaceClient.getWorkspacesOfCurrentUser();
  },
  isAuthenticated: async () => {
    const session = await AuthClient.getCurrentSession();
    return session?.user !== undefined;
  },
};
