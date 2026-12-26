import { createFileRoute, notFound } from "@tanstack/react-router";
import { lazy } from "react";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";

const DevDataPageView = import.meta.env.DEV
  ? lazy(async () => {
      const module =
        await import("@/views/DataPageView/DevDataPageView/DevDataPageView");
      return { default: module.DevDataPageView };
    })
  : undefined;

function RouteComponent() {
  const workspace = useCurrentWorkspace();
  return DevDataPageView ? (
    <DevDataPageView key={workspace.id} workspaceId={workspace.id} />
  ) : null;
}

/**
 * The page editor on a page that is kept in this browser, in development builds
 * only. Nothing in the app links to it, and other builds leave its code out and
 * show "not found".
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/page-editor-dev")({
  component: RouteComponent,
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      throw notFound();
    }
  },
});
