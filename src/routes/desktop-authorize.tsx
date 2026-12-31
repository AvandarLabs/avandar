import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { getDesktopAuthorizePath } from "@/lib/auth/getDesktopAuthorizePath/getDesktopAuthorizePath";
import { DesktopAuthorizeView } from "@/views/DesktopAuthorizeView/DesktopAuthorizeView";
import { DesktopRequestTimeLimit } from "@/views/DesktopAuthorizeView/DesktopRequestTimeLimit";
import type { DesktopRequest } from "@/views/DesktopAuthorizeView/DesktopAuthorizeView.types";

/**
 * Finishes a sign-in that a person started in the desktop app. The sign-in
 * server sends the browser here with the ID of the request.
 */
export const Route = createFileRoute("/desktop-authorize")({
  component: DesktopAuthorizeView,
  validateSearch: z.object({
    authorization_id: z.string().optional().catch(undefined),
  }),
  beforeLoad: async ({
    search,
  }): Promise<{ desktopRequest: DesktopRequest | undefined }> => {
    const authorizationId = search.authorization_id ?? "";
    const authorizePath = getDesktopAuthorizePath(
      `/desktop-authorize?authorization_id=${authorizationId}`,
    );
    if (authorizePath === undefined) {
      return { desktopRequest: undefined };
    }

    // Read before the person signs in, because their time already runs then.
    const openedAt = DesktopRequestTimeLimit.getOpenedAt(authorizationId);
    const session = await AuthClient.getCurrentSession();
    if (!session?.user) {
      // "Use another account" is a sign-out by hand, and the person goes on
      // with this request afterwards.
      AuthClient.resetManualSignOut();
      throw redirect({ to: "/signin", search: { redirect: authorizePath } });
    }
    return {
      desktopRequest: {
        authorizationId,
        openedAt,
        userId: session.user.id,
        accountEmail: session.user.email,
      },
    };
  },
});
