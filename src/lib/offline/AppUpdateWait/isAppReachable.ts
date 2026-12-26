/**
 * Whether a reload would reach the server. Clearing the saved copy without a
 * connection would replace the app with the browser's own offline page. The
 * service worker does not answer `HEAD`, so this always asks the network.
 */
export async function isAppReachable(): Promise<boolean> {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fetch("/", {
        method: "HEAD",
        cache: "no-store",
        signal: controller.signal,
      })
        .then((response) => {
          return response.ok;
        })
        .catch(() => {
          return false;
        }),
      new Promise<boolean>((resolve) => {
        timeout = setTimeout(() => {
          controller.abort();
          resolve(false);
        }, 10_000);
      }),
    ]);
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

