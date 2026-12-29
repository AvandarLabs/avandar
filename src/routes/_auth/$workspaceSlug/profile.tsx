import { createFileRoute } from "@tanstack/react-router";
import { ProfileView } from "@/views/ProfileView/ProfileView";

/**
 * Registers the `_auth/$workspaceSlug/profile` route and its page component.
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/profile")({
  component: ProfileView,
});
