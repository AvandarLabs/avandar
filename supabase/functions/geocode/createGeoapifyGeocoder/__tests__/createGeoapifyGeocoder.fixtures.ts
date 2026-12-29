/**
 * Search input and fake `fetch` shared by the `createGeoapifyGeocoder` unit
 * test suites.
 */
import { vi } from "vitest";

/** Sample search text that error tests also check is never leaked. */
export const ADDRESS = "350 W 46th St, New York";

/**
 * Returns a fake `fetch` that answers every request with a 200 JSON response
 * holding `body`. Tests inspect its recorded calls to check the request.
 */
export function respondWith(body: unknown): typeof fetch {
  return vi.fn(async () => {
    return new Response(JSON.stringify(body), { status: 200 });
  });
}
