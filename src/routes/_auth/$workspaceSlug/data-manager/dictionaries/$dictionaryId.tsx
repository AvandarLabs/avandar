import { msg } from "@lingui/core/macro";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { DataDictionaryClient } from "@/clients/dataDictionaries/DataDictionaryClient/DataDictionaryClient";
import { createRouteLoadErrorComponent } from "@/components/RouteLoadErrorView/createRouteLoadErrorComponent";
import { DataDictionaryView } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryView";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { ReactNode } from "react";

/**
 * Registers the `_auth/$workspaceSlug/data-manager/dictionaries/$dictionaryId`
 * route and its page component.
 */
export const Route = createFileRoute(
  "/_auth/$workspaceSlug/data-manager/dictionaries/$dictionaryId",
)({
  component: RouteComponent,
  // The loader only turns a missing or unreadable dictionary into a 404.
  // The view reads the dictionary through its query so edits show live.
  loader: async ({ params: { dictionaryId } }): Promise<DataDictionary.Id> => {
    const dictionary = await DataDictionaryClient.getById({
      id: dictionaryId as DataDictionary.Id,
    });
    if (!dictionary) {
      throw notFound();
    }
    return dictionary.id;
  },
  errorComponent: createRouteLoadErrorComponent({
    title: msg`Dictionary failed to load`,
    message: msg`The dictionary failed to load. Please try again later or reach out to support.`,
    calloutMaxWidth: 520,
    centerStyle: "pane",
  }),
});

function RouteComponent(): ReactNode {
  // The router's loader typing flattens a branded id, so restore the brand.
  const dictionaryId = Route.useLoaderData() as DataDictionary.Id;
  return <DataDictionaryView dictionaryId={dictionaryId} />;
}
