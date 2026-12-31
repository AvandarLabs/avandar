import type { SyncTestHostRegistry } from "$/RdbCrudClient/createRdbCrudClient";
import type {
  BrowserSyncHostConfig,
  SyncTestHostRequestErrorOptions,
} from "../syncTestHost.types";

/** Installs the loopback `SyncHost` in the browser via `addInitScript`. */
/* oxlint-disable-next-line avandar/function-length --
   Serialized verbatim into browser via Playwright addInitScript */
export function installBrowserSyncHost(config: BrowserSyncHostConfig): void {
  const allowed = new Set(config.tables);
  const listeners = new Set<(seq: number, tables: string[]) => void>();
  let pollGeneration = 0;
  let lastSeq = 0;
  let controller: AbortController | undefined;
  const headers = { "X-Sync-Host-Token": config.pageToken };
  const sleep = (ms: number) => {
    return new Promise((done) => {
      setTimeout(done, ms);
    });
  };
  const makeRequestError = (
    options: SyncTestHostRequestErrorOptions,
  ): Error => {
    const err = new Error(options.message, {
      cause: options.cause,
    }) as Error & {
      code: string;
      status: number | undefined;
      operationId: string | undefined;
    };
    err.code = options.code;
    err.status = options.status;
    err.operationId = options.operationId;
    return err;
  };
  const poll = async (generation: number): Promise<void> => {
    if (generation !== pollGeneration || listeners.size === 0) {
      return;
    }
    controller = new AbortController();
    try {
      const res = await fetch(
        `${config.url}/changes?since=${lastSeq}&waitMs=5000`,
        { headers, signal: controller.signal },
      );
      if (generation !== pollGeneration || listeners.size === 0) {
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as {
          changeSeq?: number;
          events?: Array<{ seq: number; tables: string[] }>;
        };
        if (generation !== pollGeneration || listeners.size === 0) {
          return;
        }
        (data.events ?? []).forEach((ev) => {
          lastSeq = ev.seq;
          listeners.forEach((fn) => {
            fn(ev.seq, ev.tables);
          });
        });
        if (typeof data.changeSeq === "number") {
          // The host counts lower than before once a workspace was removed.
          lastSeq = data.changeSeq;
        }
      } else {
        await sleep(250);
      }
    } catch {
      if (generation !== pollGeneration || listeners.size === 0) {
        return;
      }
      await sleep(250);
    }
    await poll(generation);
  };
  const parseResponseBody = (body: { text: string; status: number }) => {
    if (body.text.length === 0) {
      return undefined;
    }
    try {
      return JSON.parse(body.text) as unknown;
    } catch (error) {
      throw makeRequestError({
        message: `Sync host returned invalid JSON (HTTP ${body.status}).`,
        code: "host_protocol_error",
        status: body.status,
        cause: error,
      });
    }
  };
  const makeResponseError = (body: { parsed: unknown; status: number }) => {
    const { parsed, status } = body;
    const record =
      typeof parsed === "object" && parsed !== null
        ? (parsed as {
            code?: unknown;
            error?: unknown;
            operationId?: unknown;
          })
        : undefined;
    const code =
      typeof record?.code === "string" && record.code.length > 0
        ? record.code
        : "host_protocol_error";
    const message =
      typeof record?.error === "string" && record.error.length > 0
        ? record.error
        : `HTTP ${status}`;
    const operationId =
      typeof record?.operationId === "string" ? record.operationId : undefined;
    return makeRequestError({ message, code, status, operationId });
  };
  const getPendingOutcomes = async (): Promise<unknown[]> => {
    let res: Response;
    let text: string;
    try {
      res = await fetch(`${config.url}/status`, { headers });
      text = await res.text();
    } catch (error) {
      throw makeRequestError({
        message: "Sync host status request failed due to transport error.",
        code: "transport_error",
        cause: error,
      });
    }
    if (!res.ok) {
      throw makeRequestError({
        message: `Sync host status request failed (HTTP ${res.status}).`,
        code: "transport_error",
        status: res.status,
      });
    }
    const parsed = parseResponseBody({ text, status: res.status }) as
      | { pendingOutcomes?: unknown }
      | null
      | undefined;
    if (!Array.isArray(parsed?.pendingOutcomes)) {
      throw makeRequestError({
        message: "Sync host status did not return a pending outcome array.",
        code: "host_protocol_error",
        status: res.status,
      });
    }
    return parsed.pendingOutcomes;
  };
  const host = {
    request: async (op: unknown): Promise<unknown> => {
      let res: Response;
      let text: string;
      try {
        res = await fetch(`${config.url}/request`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(op),
        });
        text = await res.text();
      } catch (error) {
        throw makeRequestError({
          message: "Sync host request failed due to transport error.",
          code: "transport_error",
          cause: error,
        });
      }
      const parsed = parseResponseBody({ text, status: res.status });
      if (!res.ok) {
        throw makeResponseError({ parsed, status: res.status });
      }
      return parsed;
    },
    observe: (listener: (seq: number, tables: string[]) => void) => {
      const wasEmpty = listeners.size === 0;
      listeners.add(listener);
      if (wasEmpty) {
        pollGeneration += 1;
        void poll(pollGeneration);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          pollGeneration += 1;
          controller?.abort();
          controller = undefined;
        }
      };
    },
  };
  (globalThis as Record<string, unknown>)[config.globalKey] = {
    host,
    getPendingOutcomes,
    getHostForTable: (table: string) => {
      return allowed.has(table) ? host : undefined;
    },
  } satisfies SyncTestHostRegistry;
}
