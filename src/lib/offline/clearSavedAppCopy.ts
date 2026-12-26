/** How Workbox names the cache that holds the app's own files. */
const APP_FILES_CACHE_PREFIX = "workbox-precache";

function _waitUnlessAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T | undefined> {
  if (signal?.aborted) {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => { resolve(undefined); };
    signal?.addEventListener("abort", onAbort, { once: true });
    promise.then((value) => {
      signal?.removeEventListener("abort", onAbort);
      resolve(signal?.aborted ? undefined : value);
    }, (error: unknown) => {
      signal?.removeEventListener("abort", onAbort);
      if (signal?.aborted) {
        resolve(undefined);
      } else {
        reject(error);
      }
    });
  });
}

/** Removes workers and precached app files so a reload can retrieve an update. */
export async function clearSavedAppCopy(options?: Readonly<{ signal?: AbortSignal }>): Promise<void> {
  const signal = options?.signal;
  if (signal?.aborted) { return; }
  try {
    if ("serviceWorker" in navigator) {
      const registrations = await _waitUnlessAborted(navigator.serviceWorker.getRegistrations(), signal);
      if (signal?.aborted) { return; }
      await _waitUnlessAborted(Promise.allSettled((registrations ?? []).map((registration) => {
        return Promise.resolve().then(() => {
          if (!signal?.aborted) { return registration.unregister(); }
        });
      })), signal);
      if (signal?.aborted) { return; }
    }
  } catch {
    // Cache cleanup remains independent of worker removal.
  }
  if (signal?.aborted) { return; }
  try {
    if ("caches" in window) {
      const cacheNames = await _waitUnlessAborted(caches.keys(), signal);
      if (signal?.aborted) { return; }
      await _waitUnlessAborted(Promise.allSettled((cacheNames ?? [])
        .filter((cacheName) => cacheName.startsWith(APP_FILES_CACHE_PREFIX))
        .map((cacheName) => Promise.resolve().then(() => {
          if (!signal?.aborted) { return caches.delete(cacheName); }
        }))), signal);
    }
  } catch {
    // Cache cleanup is best effort even if worker removal also failed.
  }
}
