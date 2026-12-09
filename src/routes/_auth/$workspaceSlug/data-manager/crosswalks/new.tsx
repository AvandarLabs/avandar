import { createFileRoute } from "@tanstack/react-router";
import { CrosswalkView } from "@/views/DataManagerApp/CrosswalkView/CrosswalkView";
import type { ReactNode } from "react";

function RouteComponent(): ReactNode {
  return <CrosswalkView crosswalkId={undefined} />;
}

export const Route = createFileRoute(
  "/_auth/$workspaceSlug/data-manager/crosswalks/new",
)({
  component: RouteComponent,
});
