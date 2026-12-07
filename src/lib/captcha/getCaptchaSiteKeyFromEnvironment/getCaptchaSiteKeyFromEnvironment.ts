/**
 * Gets the captcha site key to use in this environment, or undefined when
 * captcha is off. For example, a sign-up form loads the captcha script only
 * when this returns a key.
 *
 * Captcha is on only when a site key is configured and the app is not running
 * in the desktop shell.
 */
export function getCaptchaSiteKeyFromEnvironment(
  options: Readonly<{ siteKey: string | undefined; isDesktop: boolean }>,
): string | undefined {
  const trimmedSiteKey = (options.siteKey ?? "").trim();
  if (options.isDesktop || trimmedSiteKey === "") {
    return undefined;
  }
  return trimmedSiteKey;
}
