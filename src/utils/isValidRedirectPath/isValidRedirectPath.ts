const INVALID_REDIRECT_PATHS = ["/invalid-workspace"];

/**
 * A path on this site. Browsers read `//host` and `/\host` as another site,
 * and they drop tabs and line breaks before they look.
 */
const INTERNAL_PATH_PATTERN = /^\/(?![/\\])[^\t\n\r]*$/;

/**
 * A redirect is considered valid if:
 * - it is an internal URL
 * - it does not start with any of the paths in INVALID_REDIRECT_PATHS
 * @param redirectPath - The redirect URL to check
 * @returns True if the redirect is valid, false otherwise
 */
export function isValidRedirectPath(redirectPath: string): boolean {
  return (
    INTERNAL_PATH_PATTERN.test(redirectPath) &&
    INVALID_REDIRECT_PATHS.every((invalidPath) => {
      return !redirectPath.startsWith(invalidPath);
    })
  );
}
