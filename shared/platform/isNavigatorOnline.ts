/**
 * Returns `false` only when the host reports `navigator.onLine === false`.
 * A runtime without `navigator` counts as online, so callers block work only
 * on a confirmed offline signal.
 *
 * Use it wherever a client decides whether to attempt a network call or to
 * show offline feedback, for example before polling a background task.
 *
 * Reads via `globalThis` so the function type-checks cleanly without the
 * `DOM` lib in the ambient compilation.
 *
 * @returns `true` unless the host reports that it is offline.
 */
export function isNavigatorOnline(): boolean {
  const host = globalThis as { navigator?: { onLine?: boolean } };
  return host.navigator?.onLine !== false;
}
