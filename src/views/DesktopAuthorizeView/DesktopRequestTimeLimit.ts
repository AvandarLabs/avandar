/** The app and the server give up a sign-in after the same time. */
const TIME_LIMIT_MS = 10 * 60 * 1000;

function _getOpenedAt(authorizationId: string): number {
  const storageKey = `ava:desktop-request-opened-at:${authorizationId}`;
  try {
    const storedTime = sessionStorage.getItem(storageKey);
    if (storedTime !== null) {
      return Number(storedTime);
    }
    const openedAt = Date.now();
    sessionStorage.setItem(storageKey, String(openedAt));
    return openedAt;
  } catch {
    // Without storage the time counts from this page load. The server still
    // refuses a request that is over.
    return Date.now();
  }
}

function _isOver(openedAt: number): boolean {
  const elapsedMs = Date.now() - openedAt;
  // A clock that was set back must not give the request more time.
  return !(elapsedMs >= 0 && elapsedMs < TIME_LIMIT_MS);
}

/**
 * Tells the `/desktop-authorize` page how long it may offer to continue. The
 * server does not tell the page when a sign-in is over, so the page counts for
 * itself.
 */
export const DesktopRequestTimeLimit = {
  /**
   * Gets the time when this tab first opened the request, in Unix
   * milliseconds. The tab keeps it while the person signs in on other pages.
   */
  getOpenedAt: _getOpenedAt,

  /** Whether a request that was opened at this time is over by now. */
  isOver: _isOver,
};
