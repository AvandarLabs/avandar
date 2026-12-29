/**
 * Pre-mount buffer and subscriber registry for native desktop About menu
 * events so About triggers stay available before the full application mounts.
 */

type AboutListener = () => void;

let _pendingAboutCount = 0;
const _listeners = new Set<AboutListener>();

/**
 * Records a validated native About menu event and delivers it to active
 * subscribers, or queues it until the first subscriber attaches.
 */
export function dispatchDesktopAboutEvent(): void {
  if (_listeners.size === 0) {
    _pendingAboutCount += 1;
    return;
  }
  Array.from(_listeners).forEach((listener) => {
    listener();
  });
}

/**
 * Subscribes to native About menu events and immediately replays any event
 * that arrived before mount. Returns an unsubscribe callback.
 */
export function subscribeDesktopAboutEvents(
  listener: AboutListener,
): () => void {
  _listeners.add(listener);
  if (_pendingAboutCount > 0) {
    _pendingAboutCount = 0;
    listener();
  }
  return () => {
    _listeners.delete(listener);
  };
}

/** Returns the count of queued About events awaiting a first subscriber. */
export function getPendingDesktopAboutCount(): number {
  return _pendingAboutCount;
}

/** Clears queued About events and removes all subscribers during teardown. */
export function resetDesktopAboutEvents(): void {
  _pendingAboutCount = 0;
  _listeners.clear();
}
