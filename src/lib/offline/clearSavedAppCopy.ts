/** How Workbox names the cache that holds the app's own files. */
const APP_FILES_CACHE_PREFIX = "workbox-precache";

/**
 * Removes registered service workers and precached app files so a subsequent
 * page load can retrieve an updated app. Other caches are preserved.
 * Each cleanup is attempted independently, even if the other fails.
 */
export async function clearSavedAppCopy(): Promise<void> {
  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(
        registrations.map((registration) => {
          return Promise.resolve().then(() => {
            return registration.unregister();
          });
        }),
      );
    }
  } catch {
    // Removing the stored files below is still worth doing.
  }

  try {
    if ("caches" in window) {
      const cacheNames = await caches.keys();
      await Promise.allSettled(
        cacheNames
          .filter((cacheName) => {
            return cacheName.startsWith(APP_FILES_CACHE_PREFIX);
          })
          .map((cacheName) => {
            return Promise.resolve().then(() => {
              return caches.delete(cacheName);
            });
          }),
      );
    }
  } catch {
    // Cache cleanup is best effort even if worker removal also failed.
  }
}
