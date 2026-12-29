import { msg } from "@lingui/core/macro";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { appLabel } from "$/copy/appLabel";
import { uuid } from "$/lib/uuid";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { createRouteLoadErrorComponent } from "@/components/RouteLoadErrorView/createRouteLoadErrorComponent";
import { RouteMiddleware } from "@/utils/RouteMiddleware";
import { IndividualManagerApp } from "@/views/IndividualManagerApp";
import type { Concept } from "$/models/ontology/Concept/Concept";

/**
 * Registers the `_auth/$workspaceSlug/individual-manager/$conceptId` route and
 * its page component.
 */
export const Route = createFileRoute(
  "/_auth/$workspaceSlug/individual-manager/$conceptId",
)({
  beforeLoad: RouteMiddleware.BeforeLoad.checkUserPermissions({
    permissionKey: "case_records__can_view_record",
    appLabel: () => {
      return appLabel("case_records");
    },
  }),
  component: RouteComponent,
  loader: async ({ params: { conceptId } }): Promise<Concept.T> => {
    const concept = await ConceptClient.getById({
      id: uuid(conceptId),
    });
    if (!concept) {
      throw notFound();
    }
    return concept;
  },
  errorComponent: createRouteLoadErrorComponent({
    title: msg`This case type failed to load`,
    message: msg`Try again in a moment, or reach out to support if it keeps happening.`,
  }),
});

function RouteComponent() {
  const concept = Route.useLoaderData();
  return <IndividualManagerApp concept={concept} />;
}
