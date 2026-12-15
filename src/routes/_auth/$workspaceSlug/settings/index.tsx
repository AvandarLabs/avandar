import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Registers the `_auth/$workspaceSlug/settings` route and its page component.
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/settings/")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/$workspaceSlug/settings/$tabName",
      params: {
        workspaceSlug: params.workspaceSlug,
        tabName: "general",
      },
      replace: true,
    });
  },
});
