// Set once for the page, and read or written only through CaptchaScriptState.
let isScriptUnavailable = false;

/**
 * Records, for the whole page, that the captcha script cannot run: it failed to
 * load, or the browser does not support it. `CaptchaWidget` sets the record,
 * and `useCaptcha` reads it before every submit, so a submit on any form fails
 * at once.
 *
 * Every form shares one record because the library attaches its script error
 * handler only to the widget that injects the script tag. A form mounted after
 * that widget never hears about the failure from the library. The record stays
 * set until the page reloads, since the library never injects the script again.
 */
export const CaptchaScriptState = {
  /** Records that the captcha script cannot run on this page. */
  markUnavailable: (): void => {
    isScriptUnavailable = true;
  },

  /**
   * Whether the captcha script failed to load, or the browser does not support
   * it, on this page.
   */
  isUnavailable: (): boolean => {
    return isScriptUnavailable;
  },

  /**
   * Clears the record. Only tests call this, so each test starts on a fresh
   * page.
   */
  resetForTests: (): void => {
    isScriptUnavailable = false;
  },
};
