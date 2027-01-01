import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DataPageListSearchSchema } from "@/views/DataPagesApp/DataPageListView/DataPageListSearch/DataPageListSearch";
import { DataPageListView } from "@/views/DataPagesApp/DataPageListView/DataPageListView";

/**
 * Registers the `_auth/$workspaceSlug/dashboards` route and its page component.
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/dashboards/")({
  validateSearch: DataPageListSearchSchema,
  component: DataPagesPage,
});

function DataPagesPage(): JSX.Element {
  const { workspaceSlug } = Route.useParams();
  const workspace = useCurrentWorkspace();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  // No `owner_id` filter: RLS decides what this user may see, which is what
  // makes a data page shared with you appear in your list at all.
  //
  // The `workspace_id` filter is load-bearing, not cosmetic. RLS alone will
  // not scope this list: `util__auth_user_may_select_data_page` returns true
  // on `is_public` BEFORE it looks at workspace membership, so dropping this
  // filter would list every public data page in the entire instance here.
  const [dataPages, isLoading, query] = DataPageClient.useGetAll({
    where: { workspace_id: { eq: workspace.id } },
  });

  return (
    <DataPageListView
      dataPages={dataPages ?? []}
      workspaceSlug={workspaceSlug}
      search={search}
      onSearch={(change) => {
        void navigate({
          search: (previous) => {
            return { ...previous, ...change };
          },
        });
      }}
      isLoading={isLoading}
      error={query?.error}
      onRetry={() => {
        void query?.refetch();
      }}
    />
  );
}
