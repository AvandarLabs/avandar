/** Controls of the sign-in in the packaged window, in every language. */
export const BROWSER_LOGIN_SELECTORS = {
  /** Starts a sign-in in the browser. */
  continueInBrowser: '[data-testid="browser-login-continue"]',
  /** Ends the open sign-in. */
  cancel: '[data-testid="browser-login-cancel"]',
} as const;
