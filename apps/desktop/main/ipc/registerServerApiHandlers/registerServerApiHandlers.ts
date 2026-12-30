import { ServerApiContracts } from "../../../../../shared/platform/ipc/contracts/ServerApiContracts";
import { GeocodeRequestError } from "../../../../../shared/ServerApiClient/GeocodeRequestError";
import { BackgroundJobBypassGuards } from "./BackgroundJobBypassGuards";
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
  if (BackgroundJobBypassGuards.isBlockedGenericRpc(request.name)) {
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

function _buildEdgeFunctionSender(
  options: Readonly<{
    context: Readonly<ServerApiContext>;
    request: Readonly<InvokeEdgeFunctionRequestInput>;
    url: string;
    isGeocode: boolean;
  }>,
): () => Promise<Response> {
  const { context, request, url, isGeocode } = options;
  const hasBody =
    request.method !== "GET" &&
    request.method !== "DELETE" &&
    request.body !== undefined;
  const body = hasBody
    ? isGeocode && typeof request.body === "string"
      ? request.body
      : JSON.stringify(request.body)
    : undefined;
  return () => {
    return context.fetchImpl(url, {
      method: request.method,
      headers: _buildAuthHeaders(context),
      body,
    });
  };
}

async function _invokeEdgeFunctionRequest(
  options: Readonly<{
    context: Readonly<ServerApiContext>;
    request: Readonly<InvokeEdgeFunctionRequestInput>;
  }>,
): Promise<{ data: unknown; status: number }> {
  const { context, request } = options;
  const interpolated = _interpolateRoute({
    route: request.route,
    pathParams: request.pathParams,
  });
  if (
    BackgroundJobBypassGuards.isBlockedGenericEdgeRoute({
      route: request.route,
      interpolated,
    })
  ) {
    throw new Error("Direct background job function calls are not allowed.");
  }
  const query = _buildQueryString(request.queryParams);
  const url = `${context.supabaseUrl}/functions/v1/${interpolated}${query}`;
  const isGeocode = request.route === "geocode/search";
  const send = _buildEdgeFunctionSender({ context, request, url, isGeocode });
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
 * Wires `serverApi.rpc`, `serverApi.invokeFunction`, and the owner-fenced
 * background job IPC handlers (via `BackgroundJobHandlers.register`) into
 * `server`. Requests are built in Bun main with credentials read off
 * {@link AuthState} and gated through {@link JobAuth}.
 *
 * Generic RPC and edge handlers reject direct background job calls and edge
 * path escapes so all desktop job traffic uses the fixed background job
 * channels.
 *
 * @param server - The IPC server from `createIpcServer`.
 * @param options - Supabase URL, anon key, shared `authState`, `jobAuth`,
 *   plus optional `fetchImpl` and `now` seams for tests.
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
