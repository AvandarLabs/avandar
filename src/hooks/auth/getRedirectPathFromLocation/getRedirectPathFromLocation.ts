import { AppLinks } from "@/config/AppLinks/AppLinks";
import { isValidRedirectPath } from "@/utils/isValidRedirectPath/isValidRedirectPath";

/**
 * Gets the path that `useAuth` opens once a person has a session, from the page
 * they are on and its `redirect` value. Undefined when they stay on the page,
 * or when the value does not lead to a page of this app.
 */
export function getRedirectPathFromLocation(
  location: Readonly<{ pathname: string; redirect: string | undefined }>,
): string | undefined {
  const { pathname, redirect } = location;
  // A password reset link signs the person in before they choose the new
  // password. That page opens the redirect itself, after the password change.
  if (pathname === AppLinks.updatePassword.to || redirect === undefined) {
    return undefined;
  }
  return isValidRedirectPath(redirect) ? redirect : undefined;
}
