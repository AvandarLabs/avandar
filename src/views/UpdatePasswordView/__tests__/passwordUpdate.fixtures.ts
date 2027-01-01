/** Route wiring for the password update navigation tests. */
import { Route as ProfileRoute } from "@/routes/_auth/$workspaceSlug/profile";
import { Route as WorkspaceRoute } from "@/routes/_auth/$workspaceSlug/route";
import { Route as AuthRoute } from "@/routes/_auth/route";
import { Route as SignInRoute } from "@/routes/signin";
import { Route as UpdatePasswordRoute } from "@/routes/update-password";

/** Wires the file routes into a memory router without the rest of the app. */
export function _wireFileRoutes(getParentRoute: () => unknown): void {
  Object.assign(SignInRoute.options, { path: "/signin", getParentRoute });
  Object.assign(UpdatePasswordRoute.options, {
    path: "/update-password",
    getParentRoute,
  });
  Object.assign(AuthRoute.options, { id: "_auth", getParentRoute });
  Object.assign(WorkspaceRoute.options, {
    path: "$workspaceSlug",
    getParentRoute: () => {
      return AuthRoute;
    },
  });
  Object.assign(ProfileRoute.options, {
    path: "profile",
    getParentRoute: () => {
      return WorkspaceRoute;
    },
  });
}
