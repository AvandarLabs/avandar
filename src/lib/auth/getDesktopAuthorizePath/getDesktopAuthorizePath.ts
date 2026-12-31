/**
 * The only address that counts: this path and one request ID, nothing else.
 * The ID becomes a part of a server address, so it may hold no character that
 * has a meaning there.
 */
const DESKTOP_AUTHORIZE_PATH_PATTERN =
  /^\/desktop-authorize\?authorization_id=[A-Za-z0-9_-]+$/;

/**
 * Gets the path of the page that finishes a desktop sign-in from a `redirect`
 * value, or undefined when the value is anything else, such as an address on
 * another site.
 *
 * Use it on every page that a person can pass between the desktop app and that
 * page, for example to keep the path on a link from sign-in to sign-up.
 */
export function getDesktopAuthorizePath(
  redirect: string | undefined,
): string | undefined {
  return redirect !== undefined && DESKTOP_AUTHORIZE_PATH_PATTERN.test(redirect)
    ? redirect
    : undefined;
}
