import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import {
  createFileRoute,
  getRouteApi,
  useNavigate,
} from "@tanstack/react-router";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useHasPermission } from "@/hooks/permissions/useHasPermission/useHasPermission";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DetailPaneMessage } from "@/views/IndividualManagerApp/DetailPaneMessage/DetailPaneMessage";
import { IndividualSelectionEmptyState } from "@/views/IndividualManagerApp/IndividualSelectionEmptyState/IndividualSelectionEmptyState";
import { useConceptIndividuals } from "@/views/IndividualManagerApp/useConceptIndividuals";
import type { ReactNode } from "react";

const conceptRoute = getRouteApi(
  "/_auth/$workspaceSlug/individual-manager/$conceptId",
);

/**
 * Renders the empty selection view for Route when a case type is open.
 * Returns null while its records are loading.
 */
function IndividualManagerWithNoIndividualSelected(): ReactNode {
  const navigate = useNavigate();
  const workspace = useCurrentWorkspace();
  const concept = conceptRoute.useLoaderData();
  const { allIndividuals, isLoading } = useConceptIndividuals({
    conceptId: concept.id,
  });
  const canViewCaseType = useHasPermission("case_types__can_view_case_type");
  const hasRecords = allIndividuals.length > 0;

  if (isLoading) {
    return null;
  }

  return (
    <DetailPaneMessage>
      <IndividualSelectionEmptyState
        conceptName={concept.name}
        hasRecords={hasRecords}
        action={
          hasRecords || !canViewCaseType ? undefined : (
            <Button
              size="md"
              variant="light"
              onClick={() => {
                navigate(
                  AppLinks.ontologyDesignerConceptView({
                    workspaceSlug: workspace.slug,
                    conceptId: concept.id,
                    conceptName: concept.name,
                  }),
                );
              }}
            >
              <Trans>Open case type</Trans>
            </Button>
          )
        }
      />
    </DetailPaneMessage>
  );
}

/**
 * Registers the `_auth/$workspaceSlug/individual-manager/$conceptId` route and
 * its page component.
 */
export const Route = createFileRoute(
  "/_auth/$workspaceSlug/individual-manager/$conceptId/",
)({
  component: IndividualManagerWithNoIndividualSelected,
});
