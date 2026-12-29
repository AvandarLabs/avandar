import { createFileRoute } from "@tanstack/react-router";
import { DataImportView } from "@/views/DataManagerApp/DataImportView/DataImportView";

/**
 * Registers the `_auth/$workspaceSlug/data-manager/data-import` route and its
 * page component.
 */
export const Route = createFileRoute(
  "/_auth/$workspaceSlug/data-manager/data-import",
)({
  component: DataImportView,
});
