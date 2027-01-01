import { makeStubCandidateFromText } from "./stubMatchHelpers";
import type { E2EJobServer } from "./startJobServerForE2E";
import type { BrowserContext, Page, Route } from "@playwright/test";

const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Hosts the shared E2E fixtures already answer. */
const FIXTURE_HOSTNAMES = new Set([
  "extensions.duckdb.org",
  "do.featurebase.app",
  "challenges.cloudflare.com",
]);

/** Map hosts, answered with an empty style so no tile is requested. */
const BASEMAP_HOSTNAMES = new Set([
  "tiles.openfreemap.org",
  "basemaps.cartocdn.com",
]);

const EMPTY_MAP_STYLE = {
  version: 8,
  sources: {},
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": "#ffffff" },
    },
  ],
};

/** What the browser asked the two stood-in Edge Functions for. */
export type LocationsEdgeCalls = {
  /** The text of each `geocode/search` call, in order. */
  searchedTexts: string[];
  wakeCount: number;
};

async function _fulfillWithCors(
  options: Readonly<{ route: Route; status: number; json?: unknown }>,
): Promise<void> {
  const { route } = options;
  const requestHeaders = await route.request().allHeaders();
  await route.fulfill({
    status: options.status,
    json: options.json,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers":
        requestHeaders["access-control-request-headers"] ?? "*",
    },
  });
}

async function _answerSearch(
  options: Readonly<{ route: Route; calls: LocationsEdgeCalls }>,
): Promise<void> {
  const { route, calls } = options;
  if (route.request().method() === "OPTIONS") {
    await _fulfillWithCors({ route, status: 204 });
    return;
  }
  const body = route.request().postDataJSON() as {
    text: string;
    countryCode?: string;
    lang?: string;
  };
  calls.searchedTexts.push(body.text);
  if (body.countryCode !== "es" || body.lang !== "en") {
    await _fulfillWithCors({ route, status: 400 });
    return;
  }
  await _fulfillWithCors({
    route,
    status: 200,
    json: { candidates: [makeStubCandidateFromText(body.text)] },
  });
}

/** Wakes the local job server, answering 204 as the Edge Function does. */
async function _answerWake(
  options: Readonly<{
    route: Route;
    calls: LocationsEdgeCalls;
    jobServer: E2EJobServer;
  }>,
): Promise<void> {
  const { route } = options;
  if (route.request().method() === "OPTIONS") {
    await _fulfillWithCors({ route, status: 204 });
    return;
  }
  options.calls.wakeCount += 1;
  const response = await fetch(`${options.jobServer.origin}/wake`, {
    method: "POST",
    headers: { authorization: `Bearer ${options.jobServer.secret}` },
    redirect: "error",
  });
  await _fulfillWithCors({
    route,
    status: response.status === 202 ? 204 : 502,
  });
}

/**
 * Stands in for the two Edge Functions that would otherwise reach Geoapify or
 * a configured job server. Every other function stays real.
 */
export async function routeLocationsEdgeFunctions(
  options: Readonly<{ page: Page; jobServer: E2EJobServer }>,
): Promise<LocationsEdgeCalls> {
  const { jobServer, page } = options;
  const calls: LocationsEdgeCalls = { searchedTexts: [], wakeCount: 0 };
  await page.route("**/functions/v1/geocode/search", async (route) => {
    await _answerSearch({ route, calls });
  });
  await page.route("**/functions/v1/jobs/wake", async (route) => {
    await _answerWake({ route, calls, jobServer });
  });
  return calls;
}

/**
 * Aborts every browser request that would leave this machine, apart from the
 * ones the shared fixtures answer. Returns the hosts it refused.
 */
export async function refuseExternalRequests(
  context: BrowserContext,
): Promise<ReadonlySet<string>> {
  const refusedHostnames = new Set<string>();
  await context.route(
    (url) => {
      return (
        url.protocol.startsWith("http") && !LOOPBACK_HOSTNAMES.has(url.hostname)
      );
    },
    async (route) => {
      const { hostname } = new URL(route.request().url());
      if (FIXTURE_HOSTNAMES.has(hostname)) {
        await route.fallback();
      } else if (BASEMAP_HOSTNAMES.has(hostname)) {
        await _fulfillWithCors({ route, status: 200, json: EMPTY_MAP_STYLE });
      } else {
        refusedHostnames.add(hostname);
        await route.abort("blockedbyclient");
      }
    },
  );
  return refusedHostnames;
}
