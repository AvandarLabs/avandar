import { callIpc } from "$/platform/ipc/client.ts";
import { ServerApiContracts } from "$/platform/ipc/contracts/ServerApiContracts.ts";
import { GeocodeRequestError } from "$/ServerApiClient/GeocodeRequestError.ts";
import { JobTransport } from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import type {
  ServerApiClient,
  ServerApiFunctionRequest,
} from "$/platform/types/ServerApiClient.types.ts";

async function _invokeGeocodeSearch(
  send: () => Promise<{ data: unknown; status: number }>,
): Promise<unknown> {
  let reply: { data: unknown; status: number };
  try {
    reply = await send();
  } catch {
    throw new GeocodeRequestError(0);
  }
  if (
    !reply ||
    !Number.isInteger(reply.status) ||
    (reply.status !== 0 && (reply.status < 100 || reply.status > 599))
  ) {
    throw new GeocodeRequestError(0);
  }
  const { status, data } = reply;
  if (status < 200 || status >= 300) {
    const delay =
      status === 429 &&
      typeof data === "object" &&
      data !== null &&
      "retryAfterSeconds" in data &&
      typeof data.retryAfterSeconds === "number"
        ? data.retryAfterSeconds
        : undefined;
    throw new GeocodeRequestError(status, delay);
  }
  if (
    typeof data !== "object" ||
    data === null ||
    !("candidates" in data) ||
    !Array.isArray(data.candidates)
  ) {
    throw new GeocodeRequestError(502);
  }
  return data;
}

async function _invokeRpc<TResult = unknown>(
  name: string,
  args?: Readonly<Record<string, unknown>>,
): Promise<TResult> {
  const reply = await callIpc(ServerApiContracts.rpc, {
    name,
    args: args ?? {},
  });
  return reply as TResult;
}

async function _invokeFunction<TResult = unknown>(
  request: ServerApiFunctionRequest,
): Promise<TResult> {
  if (request.route === "jobs/wake") {
    return (await JobTransport.invokeWake({
      method: request.method,
      signal: request.signal,
      expectedPlatform: "desktop",
    })) as TResult;
  }
  const payload = {
    route: request.route,
    method: request.method,
    pathParams: request.pathParams as
      | Record<string, string | number>
      | undefined,
    queryParams: request.queryParams as Record<string, unknown> | undefined,
    body: request.body,
  };
  if (request.route === "geocode/search") {
    return (await _invokeGeocodeSearch(() => {
      return callIpc(
        ServerApiContracts.invokeFunction,
        payload,
        request.signal,
      );
    })) as TResult;
  }
  const reply = await callIpc(ServerApiContracts.invokeFunction, payload);
  // The Bun-main handler returns `{ data, status }`. The platform-level
  // interface narrows the return to `TResult`, matching the web adapter.
  return reply.data as TResult;
}

/**
 * Desktop-side {@link ServerApiClient} that forwards every call to the
 * Bun-main `serverApi.*` IPC handlers in
 * `apps/desktop/main/ipc/registerServerApiHandlers/`. The Bun-main
 * process is the sole network egress on desktop. The auth token, the
 * Supabase URL, and any retry policy live there, not in the webview.
 *
 * @returns A {@link ServerApiClient} that issues IPC calls.
 */
export function createIpcServerApiClient(): ServerApiClient {
  return {
    rpc: _invokeRpc,
    invokeFunction: _invokeFunction,
  };
}
