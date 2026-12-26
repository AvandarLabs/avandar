/** How Workbox names the cache that holds the app's own files. */
const APP_FILES_CACHE_PREFIX = "workbox-precache";

function _waitUnlessAborted<T>(
  options: Readonly<{ promise: Promise<T>; signal?: AbortSignal }>,
): Promise<T | undefined> {
  const { promise, signal } = options;
  if (signal?.aborted) {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      resolve(undefined);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal?.removeEventListener("abort", onAbort);
        resolve(signal?.aborted ? undefined : value);
      },
      (error: unknown) => {
        signal?.removeEventListener("abort", onAbort);
        if (signal?.aborted) {
          resolve(undefined);
        } else {
          reject(error);
        }
      },
    );
  });
}

async function _clearServiceWorkers(signal?: AbortSignal): Promise<void> {
  try {
    if (!("serviceWorker" in navigator)) {
      return;
    }
    const registrations = await _waitUnlessAborted({
      promise: navigator.serviceWorker.getRegistrations(),
      signal,
    });
    if (signal?.aborted) {
      return;
    }
    await _waitUnlessAborted({
      promise: Promise.allSettled(
        (registrations ?? []).map((registration) => {
          return Promise.resolve().then(() => {
            if (!signal?.aborted) {
              return registration.unregister();
            }
            return undefined;
          });
        }),
      ),
      signal,
    });
  } catch {
    // Cache cleanup remains independent of worker removal.
  }
}

async function _clearAppCaches(signal?: AbortSignal): Promise<void> {
  try {
    if (!("caches" in window)) {
      return;
    }
    const cacheNames = await _waitUnlessAborted({
      promise: caches.keys(),
      signal,
    });
    if (signal?.aborted) {
      return;
    }
    const appCacheNames = (cacheNames ?? []).filter((cacheName) => {
      return cacheName.startsWith(APP_FILES_CACHE_PREFIX);
    });
    await _waitUnlessAborted({
      promise: Promise.allSettled(
        appCacheNames.map((cacheName) => {
          return Promise.resolve().then(() => {
            if (!signal?.aborted) {
              return caches.delete(cacheName);
            }
            return undefined;
          });
        }),
      ),
      signal,
    });
  } catch {
    // Cache cleanup is best effort even if worker removal also failed.
  }
}

/** Removes workers and precached app files so a reload gets an update. */
export async function clearSavedAppCopy(
  options?: Readonly<{ signal?: AbortSignal }>,
): Promise<void> {
  const signal = options?.signal;
  if (signal?.aborted) {
    return;
  }
  await _clearServiceWorkers(signal);
  if (signal?.aborted) {
    return;
  }
  await _clearAppCaches(signal);
}
