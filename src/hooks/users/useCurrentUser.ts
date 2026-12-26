import { hasDefinedProps } from "@avandar/utils";
import { getRouteApi } from "@tanstack/react-router";
import type { User } from "$/models/User/User";

const AUTH_ROUTE = getRouteApi("/_auth");

/**
 * Get the current authenticated user.
 *
 * Since Avandar requires all users have an email, we also check that an `email`
 * is set before returning the user. If, for some reason, there is no email,
 * then we return undefined.
 *
 * @returns The current user or undefined if not authenticated.
 */
export function useCurrentUser(): User.T | undefined {
  const { user } = AUTH_ROUTE.useRouteContext();
  if (user && hasDefinedProps(user, "email")) {
    return user as User.T;
  }
  return undefined;
}
