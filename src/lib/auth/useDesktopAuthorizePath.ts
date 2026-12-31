import { useSearch } from "@tanstack/react-router";
import { getDesktopAuthorizePath } from "@/lib/auth/getDesktopAuthorizePath/getDesktopAuthorizePath";

/**
 * Gets the path that continues a desktop sign-in from the current page's
 * `redirect`, or undefined when the person did not come from the desktop app.
 *
 * Use it on the pages for people without a session, for example to keep the
 * sign-in on a link from one of them to another.
 */
export function useDesktopAuthorizePath(): string | undefined {
  const { redirect } = useSearch({ strict: false });
  return getDesktopAuthorizePath(redirect);
}
