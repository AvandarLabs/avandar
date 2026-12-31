/** The link types of the published app, of its development and test builds. */
const RETURN_LINK_PATTERN =
  /^(?:avandar|avandar-dev|avandar-test):\/\/auth\?([^#]*)$/;

/**
 * Whether an address is a link that brings a finished sign-in to the desktop
 * app: one code, one state and nothing else. `useDesktopRequest` checks the
 * server's answer with it before the browser opens anything.
 */
export function isDesktopReturnLink(address: string): boolean {
  // Browsers do not agree on how `URL` reads the host of such a link, so the
  // pattern reads it.
  const query = RETURN_LINK_PATTERN.exec(address)?.[1];
  if (query === undefined) {
    return false;
  }
  const params = new URLSearchParams(query);
  return (
    [...params.keys()].sort().join() === "code,state" &&
    params.get("code") !== "" &&
    params.get("state") !== ""
  );
}
