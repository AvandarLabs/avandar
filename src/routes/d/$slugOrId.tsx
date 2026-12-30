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
 * Routes public data page links to a canonical published data page viewer.
 *
 * Public data pages resolve at `/d/<slugOrId>`. Workspace-published
 * data pages redirect to their workspace-scoped route so links remain valid
 * when the data page audience changes.
 */
export const Route = createFileRoute("/d/$slugOrId")({
  loader: async ({ params, location }): Promise<LoaderResult> => {
    const outcome =
      await DataPageRouteResolver.makeDataPageRouteOutcomeFromPublicRoute({
        slugOrId: params.slugOrId,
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
        throw redirect({
          to: "/signin",
          search: { redirect: location.href },
        });
      })
      .exhaustive();
  },
  component: DataPageVanityPage,
});

function DataPageVanityPage(): ReactNode {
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
