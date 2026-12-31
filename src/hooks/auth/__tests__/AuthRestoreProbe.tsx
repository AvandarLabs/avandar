import { useIsRestoring } from "@tanstack/react-query";
import { useAuth } from "@/hooks/auth/useAuth";
import type { AnyRouter } from "@tanstack/react-router";

/** Uses the auth hook and shows whether the saved cache has been restored. */
export function AuthRestoreProbe({
  router,
}: {
  router: AnyRouter;
}): JSX.Element {
  useAuth(router);
  return <p>{useIsRestoring() ? "restoring" : "restored"}</p>;
}
