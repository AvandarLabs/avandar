import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
} from "@supabase/supabase-js";
import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import { GeocodeRequestError } from "$/ServerApiClient/GeocodeRequestError.ts";
import { JobTransport } from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import {
  ServerApiSessionRefresher,
  SessionExpiredError,
} from "$/ServerApiClient/ServerApiSessionRefresher.ts";
import type {
  ServerApiClient,
  ServerApiFunctionRequest,
} from "$/platform/types/ServerApiClient.types.ts";

/**
 * Build the relative URL `supabase.functions.invoke` is called with.
 * Mirrors the path-param / query-string substitution `APIClient.ts` performs
 * today so this adapter is a behavior-preserving wrapper. Keeping it local
 * preserves the dependency boundary between `packages/shared/` and `src/`.
 */
function buildRelativeFunctionUrl(request: ServerApiFunctionRequest): string {
  const { route, pathParams, queryParams } = request;

  const interpolated =
    pathParams === undefined
      ? route
      : route.replace(/:([a-zA-Z0-9_]+)/g, (_, name: string) => {
          const value = pathParams[name];
          if (value === undefined || value === null) {
            throw new Error(
              `serverApi.invokeFunction: missing path param '${name}' for route '${route}'`,
            );
          }
          return encodeURIComponent(String(value));
        });

  if (interpolated.includes(":")) {
    throw new Error(
      `serverApi.invokeFunction: not all path params were substituted for route '${route}'`,
    );
  }

  if (queryParams === undefined) {
    return interpolated;
  }

  const search = Object.entries(queryParams)
    .filter(([, v]) => {
      return v !== undefined && v !== null;
    })
    .flatMap(([k, v]) => {
      if (Array.isArray(v)) {
        return [`${encodeURIComponent(k)}=${encodeURIComponent(v.join(";"))}`];
      }
      return [`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`];
    })
    .join("&");

  return search.length === 0 ? interpolated : `${interpolated}?${search}`;
}

/**
 * Whether a `supabase.functions.invoke` error is a `401 Unauthorized` from the
 * edge function. Only these are worth a session refresh; relay/fetch errors and
 * other status codes are not token problems.
 *
 * @param error - The error returned by `functions.invoke`.
 * @returns `true` if the error is an HTTP 401.
 */
function _isUnauthorized(error: unknown): boolean {
  return (
    error instanceof FunctionsHttpError &&
    (error.context as Response | undefined)?.status === 401
  );
}

function _cancelResponseBody(response: unknown): void {
  if (response instanceof Response) {
    void response.body?.cancel().catch(() => {});
  }
}

async function _invokeRpc<TResult = unknown>(
  name: string,
  args?: Readonly<Record<string, unknown>>,
): Promise<TResult> {
  const client = AvaSupabase.db();
  // Supabase's `.rpc()` signature is typed against the registered Database.
  // The RPC name here is a runtime string that TypeScript cannot prove is one
  // of those function names, so the signature is narrowed at this boundary.
  // `rpc` reads `this.rest`, so it stays bound to the client: a detached call
  // throws before any request is sent.
  /* oxlint-disable-next-line avandar/no-double-assertion --
     A runtime RPC name string cannot prove Database function names, so the
     generic rpc signature cannot be narrowed to a string-keyed call. */
  const rpc = client.rpc.bind(client) as unknown as (
    rpcName: string,
    rpcArgs: Record<string, unknown> | undefined,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
  const { data, error } = await rpc(name, args ?? {});
  if (error) {
    throw new Error(`serverApi.rpc('${name}') failed: ${error.message}`);
  }
  return data as TResult;
}

function _getGeocodeResult({
  data,
  error,
  signal,
}: {
  data: unknown;
  error: unknown;
  signal?: AbortSignal;
}): unknown {
  if (
    error instanceof FunctionsHttpError ||
    error instanceof FunctionsRelayError
  ) {
    const response: unknown = error.context;
    if (response instanceof Response) {
      _cancelResponseBody(response);
      throw GeocodeRequestError.fromResponse(response);
    }
  }
  if (signal?.aborted || error instanceof FunctionsFetchError) {
    throw new GeocodeRequestError(0);
  }
  if (
    error ||
    typeof data !== "object" ||
    data === null ||
    !("candidates" in data) ||
    !Array.isArray(data.candidates)
  ) {
    // The SDK can return a raw parsing error from an otherwise successful
    // response. Never include the error or malformed payload in the message.
    throw new GeocodeRequestError(502);
  }
  return data;
}

async function _invokeWithAuthRecovery<TResult>(
  request: ServerApiFunctionRequest,
) {
  const client = AvaSupabase.db();
  const relativeUrl = buildRelativeFunctionUrl(request);
  const isGeocode = request.route === "geocode/search";

  // The request type leaves `body` as unknown. Callers such as APIClient send
  // a JSON-encoded string, so the body is narrowed to that here.
  const sendOnce = () => {
    if (isGeocode && request.signal?.aborted) {
      throw new GeocodeRequestError(0);
    }
    return client.functions.invoke<TResult>(relativeUrl, {
      method: request.method,
      body: request.body as string | undefined,
      signal: request.signal,
    });
  };

  let reply = await sendOnce();

  // A 401 (and only a 401) may be a stale access token: one signed by a
  // retired JWT signing key. Refresh the session once (shared across all
  // concurrent 401s) and retry exactly once. Any other error, or a second
  // 401 after a fresh token, is not something a refresh can fix.
  if (_isUnauthorized(reply.error)) {
    if (isGeocode) {
      _cancelResponseBody(reply.error.context);
    }
    if (isGeocode && request.signal?.aborted) {
      throw new GeocodeRequestError(0);
    }
    const session = await ServerApiSessionRefresher.refreshOnce();
    if (session === undefined) {
      throw new SessionExpiredError(request.route);
    }
    reply = await sendOnce();
    if (_isUnauthorized(reply.error)) {
      if (isGeocode) {
        _cancelResponseBody(reply.error.context);
      }
      throw new SessionExpiredError(request.route);
    }
  }
  return reply;
}

async function _invokeEdgeFunction<TResult = unknown>(
  request: ServerApiFunctionRequest,
): Promise<TResult> {
  if (request.route === "jobs/wake") {
    return (await JobTransport.invokeWake({
      method: request.method,
      signal: request.signal,
    })) as TResult;
  }
  const isGeocode = request.route === "geocode/search";
  try {
    const { data, error, response } =
      await _invokeWithAuthRecovery<TResult>(request);
    if (isGeocode) {
      return _getGeocodeResult({
        data,
        error,
        signal: request.signal,
      }) as TResult;
    }
    if (error) {
      throw new Error(
        `serverApi.invokeFunction('${request.route}') failed: ${error.message}`,
      );
    }
    // Supabase parses a bodyless 204 as empty text. Match the desktop payload.
    return (response?.status === 204 ? null : data) as TResult;
  } catch (error) {
    if (
      isGeocode &&
      !(
        error instanceof SessionExpiredError ||
        error instanceof GeocodeRequestError
      )
    ) {
      throw new GeocodeRequestError(0);
    }
    throw error;
  }
}

/**
 * Web-side {@link ServerApiClient}. Thin wrapper over the shared `AvaSupabase`
 * singleton: `rpc` is a direct passthrough, and `invokeFunction` builds the
 * relative URL the same way `APIClient.sendHTTPRequest` does today and
 * delegates to `supabase.functions.invoke(...)`.
 *
 * @returns A browser-backed {@link ServerApiClient}.
 */
export function createBrowserServerApiClient(): ServerApiClient {
  return {
    rpc: _invokeRpc,
    invokeFunction: _invokeEdgeFunction,
  };
}
