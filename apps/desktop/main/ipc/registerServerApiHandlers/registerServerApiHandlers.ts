import { ServerApiContracts } from "../../../../../shared/platform/ipc/contracts/ServerApiContracts";
import { GeocodeRequestError } from "../../../../../shared/ServerApiClient/GeocodeRequestError";
import { BackgroundJobHandlers } from "./BackgroundJobHandlers";
import type { IpcServer } from "../createIpcServer/createIpcServer";
import type {
  AuthState,
  JobAuth,
} from "../registerAuthHandlers/registerAuthHandlers";

/**
 * Config for {@link registerServerApiHandlers}. The Supabase URL and
 * anon key come from `VITE_SUPABASE_API_URL` / `VITE_SUPABASE_ANON_KEY`
 * in the boot env; passing them explicitly here makes the handler
 * unit-testable.
 */
export type ServerApiHandlerOptions = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  authState: AuthState;
  jobAuth: JobAuth;
  /**
   * Injection seam: defaults to `globalThis.fetch` (Bun's native).
   * The integration test passes a fake to capture request shape.
   */
  fetchImpl?: typeof fetch;
  /** Optional clock override for deterministic token-expiry tests. */
  now?: () => number;
};

function _interpolateRoute({
  route,
  pathParams,
}: {
  route: string;
  pathParams: Record<string, string | number> | undefined;
}): string {
  if (pathParams === undefined) {
    if (route.includes(":")) {
      throw new Error(
        `serverApi.invokeFunction: route ${route} has placeholders but no pathParams provided`,
      );
    }
    return route;
  }
  const interpolated = route.replace(
    /:([a-zA-Z0-9_]+)/g,
    (_match, name: string) => {
      const value = pathParams[name];
      if (value === undefined || value === null) {
        throw new Error(
          `serverApi.invokeFunction: missing path param '${name}' for route '${route}'`,
        );
      }
      return encodeURIComponent(String(value));
    },
  );
  if (interpolated.includes(":")) {
    throw new Error(
      `serverApi.invokeFunction: not all path params substituted for route '${route}'`,
    );
  }
  return interpolated;
}

function _buildQueryString(
  queryParams: Record<string, unknown> | undefined,
): string {
  if (queryParams === undefined) {
    return "";
  }
  const pairs = Object.entries(queryParams)
    .filter(([, value]) => {
      return value !== undefined && value !== null;
    })
    .map(([key, value]) => {
      if (Array.isArray(value)) {
        return `${encodeURIComponent(key)}=${encodeURIComponent(value.join(";"))}`;
      }
      return `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`;
    });
  if (pairs.length === 0) {
    return "";
  }
  return `?${pairs.join("&")}`;
}

type ServerApiContext = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  authState: AuthState;
  fetchImpl: typeof fetch;
};

function _buildAuthHeaders(
  context: Readonly<ServerApiContext>,
): Record<string, string> {
  const accessToken = context.authState.accessToken?.token;
  return {
    apikey: context.supabaseAnonKey,
    "Content-Type": "application/json",
    ...(accessToken !== undefined
      ? { Authorization: `Bearer ${accessToken}` }
      : {}),
  };
}

async function _runRpcRequest(
  options: Readonly<{
    context: Readonly<ServerApiContext>;
    request: Readonly<{ name: string; args?: unknown }>;
  }>,
): Promise<unknown> {
  const { context, request } = options;
  if (BackgroundJobHandlers.isBlockedGenericRpc(request.name)) {
    throw new Error("Direct background job RPC calls are not allowed.");
  }
  const { fetchImpl } = context;
  const url = `${context.supabaseUrl}/rest/v1/rpc/${encodeURIComponent(request.name)}`;
  const response = await fetchImpl(url, {
    method: "POST",
    headers: _buildAuthHeaders(context),
    body: JSON.stringify(request.args ?? {}),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `serverApi.rpc('${request.name}') failed: ${response.status} ${text}`,
    );
  }
  const text = await response.text();
  if (text.length === 0) {
    return null;
  }
  return JSON.parse(text) as unknown;
}

type InvokeEdgeFunctionRequestInput = {
  route: string;
  method: string;
  pathParams?: Record<string, string | number>;
  queryParams?: Record<string, unknown>;
  body?: unknown;
};

async function _invokeGeocodeSearch(
  send: () => Promise<Response>,
): Promise<{ data: unknown; status: number }> {
  let response: Response;
  try {
    response = await send();
  } catch {
    return { data: null, status: 0 };
  }
  if (!response.ok) {
    const { retryAfterSeconds } = GeocodeRequestError.fromResponse(response);
    void response.body?.cancel().catch(() => {});
    return {
      status: response.status,
      data: retryAfterSeconds === undefined ? null : { retryAfterSeconds },
    };
  }
  try {
    const data: unknown = await response.json();
    if (
      typeof data !== "object" ||
      data === null ||
      !("candidates" in data) ||
      !Array.isArray(data.candidates)
    ) {
      return { data: null, status: 502 };
    }
    return { data, status: response.status };
  } catch {
    return { data: null, status: 502 };
  }
}

async function _invokeEdgeFunctionRequest(
  options: Readonly<{
    context: Readonly<ServerApiContext>;
    request: Readonly<InvokeEdgeFunctionRequestInput>;
  }>,
): Promise<{ data: unknown; status: number }> {
  const { context, request } = options;
  const { fetchImpl } = context;
  const interpolated = _interpolateRoute({
    route: request.route,
    pathParams: request.pathParams,
  });
  if (
    BackgroundJobHandlers.isBlockedGenericEdgeRoute({
      route: request.route,
      interpolated,
    })
  ) {
    throw new Error("Direct background job function calls are not allowed.");
  }
  const query = _buildQueryString(request.queryParams);
  const url = `${context.supabaseUrl}/functions/v1/${interpolated}${query}`;
  const hasBody =
    request.method !== "GET" &&
    request.method !== "DELETE" &&
    request.body !== undefined;
  const isGeocode = request.route === "geocode/search";
  const send = () => {
    return fetchImpl(url, {
      method: request.method,
      headers: _buildAuthHeaders(context),
      body: hasBody
        ? isGeocode && typeof request.body === "string"
          ? request.body
          : JSON.stringify(request.body)
        : undefined,
    });
  };
  if (isGeocode) {
    return _invokeGeocodeSearch(send);
  }
  const response = await send();
  const text = await response.text();
  const data = text.length === 0 ? null : (JSON.parse(text) as unknown);
  if (!response.ok) {
    throw new Error(
      `serverApi.invokeFunction('${request.route}') failed: ${response.status} ${text}`,
    );
  }
  return { data, status: response.status };
}

/**
 * Wires the `serverApi.rpc` and `serverApi.invokeFunction` IPC
 * handlers into `server`. Both handlers build their requests
 * server-side and inject the current access token from
 * {@link AuthState} as a `Bearer` header: the webview never sees the
 * token unless it asks the auth handler explicitly.
 *
 *
 * Bun-main implementation of the Supabase server-API surface (PostgREST
 * RPCs + Edge Functions). The webview's `createIpcServerApiClient`
 * forwards every call here so all network egress from the desktop
 * binary flows through a single, observable code path: the spec's
 * "single network egress" invariant.
 *
 * The handler reads the current access token off the shared
 * {@link AuthState} object the auth IPC handler mutates, so a token
 * refresh in the auth path is immediately visible here without an
 * explicit hand-off.
 *
 * @param server - The IPC server from `createIpcServer`.
 * @param options - Supabase URL + anon key + shared auth state +
 *   optional `fetchImpl` seam for tests.
 */
export function registerServerApiHandlers(
  server: IpcServer,
  options: Readonly<ServerApiHandlerOptions>,
): void {
  const context: ServerApiContext = {
    supabaseUrl: options.supabaseUrl,
    supabaseAnonKey: options.supabaseAnonKey,
    authState: options.authState,
    fetchImpl: options.fetchImpl ?? fetch,
  };

  server.handle(ServerApiContracts.rpc, (request) => {
    return _runRpcRequest({ context, request });
  });

  server.handle(ServerApiContracts.invokeFunction, (request) => {
    return _invokeEdgeFunctionRequest({ context, request });
  });

  BackgroundJobHandlers.register({
    server,
    supabaseUrl: context.supabaseUrl,
    supabaseAnonKey: context.supabaseAnonKey,
    authState: context.authState,
    jobAuth: options.jobAuth,
    fetchImpl: context.fetchImpl,
    now: options.now ?? Date.now,
  });
}
