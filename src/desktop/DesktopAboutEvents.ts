type AboutListener = () => void;

let _pendingAboutCount = 0;
const _listeners = new Set<AboutListener>();

function _dispatch(): void {
  if (_listeners.size === 0) {
    _pendingAboutCount += 1;
    return;
  }
  Array.from(_listeners).forEach((listener) => {
    listener();
  });
}

function _subscribe(listener: AboutListener): () => void {
  _listeners.add(listener);
  if (_pendingAboutCount > 0) {
    _pendingAboutCount = 0;
    listener();
  }
  return () => {
    _listeners.delete(listener);
  };
}

function _getPendingCount(): number {
  return _pendingAboutCount;
}

function _reset(): void {
  _pendingAboutCount = 0;
  _listeners.clear();
}

/**
 * Buffers and delivers native desktop About menu events across pre-mount boot
 * and active renderer subscribers, so About triggers stay available before the
 * full application mounts.
 */
export const DesktopAboutEvents = {
  /**
   * Records a validated native About menu event and delivers it to active
   * subscribers, or queues it until the first subscriber attaches.
   */
  dispatch: _dispatch,
  /**
   * Subscribes to native About menu events and immediately replays any event
   * that arrived before mount. Returns an unsubscribe callback.
   */
  subscribe: _subscribe,
  /** Returns the count of queued About events awaiting a first subscriber. */
  getPendingCount: _getPendingCount,
  /** Clears queued About events and removes all subscribers during teardown. */
  reset: _reset,
} as const;
