import { createServerApiClient } from "$/ServerApiClient";
import type { ValidUrlQueryParamValue } from "$/utils/urls/buildHttpQueryString/buildHttpQueryString";
import type {
  API,
  APIBody,
  APIPathParams,
  APIQueryParams,
  APIReturnType,
} from "@/types/http-api.types";
import type { HTTPMethod } from "@sbfn/_shared/MiniServer/api.types";
import type { Simplify } from "type-fest";

// Platform-aware server API client. On web this delegates to the registered
// Supabase client's `functions.invoke`; on desktop it bridges
// through Bun-main IPC. Module-scope singleton shared by every APIClient route
// except address search. Path-param and query-string substitution that used to
// live in this file (the `_buildRelativeAPIURL` helper) now happens inside
// the ServerApiClient browser adapter. See
// `packages/shared/clients/src/ServerApiClient/createBrowserServerApiClient`.
const serverApi = createServerApiClient();

type HTTPRequestOptions<
  Route extends keyof API,
  Method extends HTTPMethod,
> = Simplify<
  {
    method: Method;
    route: Route;
    body?: APIBody<Route, Method>;
    signal?: AbortSignal;
  } & (APIPathParams<Route, Method> extends Record<string, string | number>
    ? { pathParams: APIPathParams<Route, Method> }
    : { pathParams?: undefined }) &
    (APIQueryParams<Route, Method> extends Record<
      string,
      ValidUrlQueryParamValue
    >
      ? { queryParams: APIQueryParams<Route, Method> }
      : { queryParams?: undefined })
>;

async function sendHTTPRequest<
  Route extends keyof API,
  Method extends HTTPMethod,
>(
  options: HTTPRequestOptions<Route, Method>,
): Promise<APIReturnType<Route, Method>> {
  const { method, body, route } = options;
  // The desktop marker is set after this module loads, so address search picks
  // its adapter per request. Do not extend this to the other routes: the
  // desktop IPC handler encodes their already encoded bodies a second time.
  const client =
    route === "geocode/search" ? createServerApiClient() : serverApi;
  // Delegate to the platform-aware ServerApiClient. The browser adapter does
  // the same `supabase.functions.invoke(...)` underneath; the desktop adapter
  // bridges through IPC. Path/query param substitution and the
  // error-shape unwrapping that previously lived here move into the adapter.
  return await client.invokeFunction<APIReturnType<Route, Method>>({
    route: route as string,
    method: method as "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
    pathParams: (options as { pathParams?: Record<string, string | number> })
      .pathParams,
    queryParams: (options as { queryParams?: Record<string, unknown> })
      .queryParams,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: options.signal,
  });
}

/**
 * Sends typed requests to Supabase edge-function API routes and returns their
 * responses.
 * Use it, for example, when a feature needs to call an edge-function endpoint.
 */
export const APIClient = {
  /** Get exposed by `APIClient`. */
  get: async <Route extends keyof API>(
    options: Omit<HTTPRequestOptions<Route, "GET">, "method">,
  ): Promise<APIReturnType<Route, "GET">> => {
    return await sendHTTPRequest({
      ...options,
      method: "GET",
    } as HTTPRequestOptions<Route, "GET">);
  },

  /** Post exposed by `APIClient`. */
  post: async <Route extends keyof API>(
    options: Omit<HTTPRequestOptions<Route, "POST">, "method">,
  ): Promise<APIReturnType<Route, "POST">> => {
    return await sendHTTPRequest({
      ...options,
      method: "POST",
      body: options.body ?? {},
    } as HTTPRequestOptions<Route, "POST">);
  },

  /** Patch exposed by `APIClient`. */
  patch: async <Route extends keyof API>(
    options: Omit<HTTPRequestOptions<Route, "PATCH">, "method">,
  ): Promise<APIReturnType<Route, "PATCH">> => {
    return await sendHTTPRequest({
      ...options,
      method: "PATCH",
      body: options.body ?? {},
    } as HTTPRequestOptions<Route, "PATCH">);
  },

  /** Put exposed by `APIClient`. */
  put: async <Route extends keyof API>(
    options: Omit<HTTPRequestOptions<Route, "PUT">, "method">,
  ): Promise<APIReturnType<Route, "PUT">> => {
    return await sendHTTPRequest({
      ...options,
      method: "PUT",
      body: options.body ?? {},
    } as HTTPRequestOptions<Route, "PUT">);
  },

  /** Delete exposed by `APIClient`. */
  delete: async <Route extends keyof API>(
    options: Omit<HTTPRequestOptions<Route, "DELETE">, "method">,
  ): Promise<APIReturnType<Route, "DELETE">> => {
    return await sendHTTPRequest({
      ...options,
      method: "DELETE",
      body: options.body ?? {},
    } as HTTPRequestOptions<Route, "DELETE">);
  },
};
