import { msg } from "@lingui/core/macro";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { createRouteLoadErrorComponent } from "@/components/RouteLoadErrorView/createRouteLoadErrorComponent";
import { DatasetMetaView } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaView";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/**
 * Registers the `_auth/$workspaceSlug/data-manager/$datasetId` route and its
 * page component.
 */
export const Route = createFileRoute(
  "/_auth/$workspaceSlug/data-manager/$datasetId",
)({
  component: RouteComponent,
  loader: async ({ params: { datasetId } }): Promise<Dataset.T> => {
    const dataset = await DatasetClient.getById({
      id: datasetId as Dataset.Id,
    });
    if (!dataset) {
      throw notFound();
    }
    return dataset;
  },
  errorComponent: createRouteLoadErrorComponent({
    title: msg`Dataset failed to load`,
    message: msg`The dataset failed to load. Please try again later or reach out to support.`,
    calloutMaxWidth: 520,
    centerStyle: "pane",
  }),
});

function RouteComponent() {
  const dataset = Route.useLoaderData();
  // Scope edit drafts and pending save callbacks to the loaded dataset.
  return <DatasetMetaView key={dataset.id} dataset={dataset} />;
}
