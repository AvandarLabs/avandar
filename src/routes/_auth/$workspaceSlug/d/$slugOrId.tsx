import { createFileRoute, redirect } from "@tanstack/react-router";
import { match } from "ts-pattern";
import { DataPageRouteResolver } from "@/clients/dataPages/DataPageRouteResolver/DataPageRouteResolver";
import { DataPageRouteUtils } from "@/clients/dataPages/DataPageRouteUtils/DataPageRouteUtils";
import { DataPageAccessDeniedView } from "@/views/DataPagesApp/DataPageViewerView/DataPageAccessDeniedView/DataPageAccessDeniedView";
import { DataPageViewerView } from "@/views/DataPagesApp/DataPageViewerView/DataPageViewerView";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type LoaderResult =
  | { kind: "render"; dataPage: DataPage.T }
  | { kind: "denied" };

/**
 * Routes authenticated workspace data page links to a canonical published
 * data page viewer.
 *
 * Workspace data pages resolve at `/<workspaceSlug>/d/<slugOrId>`. Public
 * data pages redirect to their public route, preserving links after an
 * audience change. The `_auth` and workspace layouts handle authentication
 * and workspace membership before this loader runs.
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/d/$slugOrId")({
  loader: async ({ params }): Promise<LoaderResult> => {
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromWorkspaceRoute({
        slugOrId: params.slugOrId,
        workspaceSlug: params.workspaceSlug,
        deps: DataPageRouteUtils,
      });

    return match<typeof outcome, LoaderResult>(outcome)
      .with({ kind: "render" }, ({ dataPage }) => {
        return { kind: "render", dataPage };
      })
      .with({ kind: "denied" }, () => {
        return { kind: "denied" };
      })
      .with({ kind: "redirectToPublic" }, ({ slugOrId }) => {
        throw redirect({
          to: "/d/$slugOrId",
          params: { slugOrId },
          replace: true,
        });
      })
      .with({ kind: "redirectToWorkspace" }, ({ workspaceSlug, slugOrId }) => {
        throw redirect({
          to: "/$workspaceSlug/d/$slugOrId",
          params: { workspaceSlug, slugOrId },
          replace: true,
        });
      })
      .with({ kind: "signIn" }, () => {
        throw redirect({ to: "/signin" });
      })
      .exhaustive();
  },
  component: WorkspaceDataPagePage,
});

function WorkspaceDataPagePage(): ReactNode {
  const outcome = Route.useLoaderData();

  return match(outcome)
    .with({ kind: "denied" }, () => {
      return <DataPageAccessDeniedView canSwitchAccount />;
    })
    .with({ kind: "render" }, ({ dataPage }) => {
      return (
        <DataExplorerStateManager.Provider>
          <DataPageViewerView dataPage={dataPage} mode="published" />
        </DataExplorerStateManager.Provider>
      );
    })
    .exhaustive();
}
