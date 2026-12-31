/*
 * Webview-side IPC caller.
 *
 * Lives in `shared/` for the same reason the contract definitions do: the
 * React import chain transitively reaches it on every platform. Concretely,
 * `createSqliteCrudClient`, `createIpcServerApiClient`, and the `Desktop*`
 * adapters under `shared/platform/desktop/` all call `callIpc`, and they
 * are themselves statically imported by platform-aware factories that the
 * React tree (`src/`) consumes. On web those imports are dead at runtime
 * (the `isDesktop()` gate is false) but live in the bundle's import graph;
 * on desktop the same imports become the active code path.
 *
 * The Bun-main counterpart is `apps/desktop/main/ipc/server.ts` plus the
 * service-specific handler files under `apps/desktop/main/ipc/`. Nothing
 * webview-side imports those.
 */

import type { IpcContract } from "$/platform/ipc/contracts/defineIpcContract.ts";
import type {
  ReplyEnvelope,
  RequestEnvelope,
} from "$/platform/ipc/envelopes.ts";

/**
 * Minimal IPC bridge surface that the webview-side {@link callIpc} consumes.
 * Real desktop builds populate `globalThis.electrobun` with this shape;
 * tests inject a fake via {@link __setIpcBridgeForTests}.
 */
export type IpcBridge = {
  send: (channel: string, message: unknown) => void;
  /**
   * Listens once for the channel, optionally restricted to a request ID.
   * The desktop bridge returns a function that removes the listener.
   */
  once: (
    channel: string,
    callback: (message: unknown) => void,
    requestId?: string,
  ) => (() => void) | void;
};

let bridge: IpcBridge | undefined;

function getBridge(): IpcBridge {
  if (bridge !== undefined) {
    return bridge;
  }
  const fromGlobal = (globalThis as { electrobun?: IpcBridge }).electrobun;
  if (fromGlobal === undefined) {
    throw new Error(
      "Electrobun IPC bridge not available: callIpc may only be used inside the desktop webview",
    );
  }
  bridge = fromGlobal;
  return bridge;
}

/**
 * Whether {@link callIpc} has a bridge to send through. The desktop shell
 * installs the bridge after the page loads, so use this to hold work that
 * starts earlier, for example a read issued while the page is booting.
 */
export function isIpcBridgeAvailable(): boolean {
  return (
    bridge !== undefined ||
    (globalThis as { electrobun?: IpcBridge }).electrobun !== undefined
  );
}

/**
 * Test-only seam for injecting a fake IPC bridge. Pass `undefined` to reset
 * to the default `globalThis.electrobun` lookup. Do not call from app code.
 *
 * @param testBridge - The bridge implementation to install, or `undefined`
 *   to reset.
 */
export function __setIpcBridgeForTests(
  testBridge: Readonly<IpcBridge> | undefined,
): void {
  bridge = testBridge;
}

let nextRequestSequence = 1;

function makeRequestId(): string {
  const sequence = nextRequestSequence;
  nextRequestSequence += 1;
  return `${Date.now()}-${sequence}`;
}

function _parseReply<TResponse>({
  contract,
  requestId,
  raw,
}: {
  contract: Readonly<IpcContract<unknown, TResponse>>;
  requestId: string;
  raw: unknown;
}): TResponse {
  const reply = raw as ReplyEnvelope;
  if (reply.id !== requestId) {
    throw new Error(
      `IPC reply id mismatch on ${contract.name}: expected ${requestId}, got ${reply.id}`,
    );
  }
  if (!reply.ok) {
    throw new Error(reply.error ?? `${contract.name} failed`);
  }
  return contract.parseResponse(reply.result);
}

function _createAbortError(): Error {
  return new DOMException("IPC request aborted.", "AbortError");
}

type ReplyListenerOptions<TResponse> = {
  activeBridge: IpcBridge;
  contract: Readonly<IpcContract<unknown, TResponse>>;
  requestId: string;
  signal?: AbortSignal;
  resolve: (response: TResponse) => void;
  reject: (error: unknown) => void;
};

function _resolveReply<TResponse>({
  raw,
  listener,
}: {
  raw: unknown;
  listener: Readonly<ReplyListenerOptions<TResponse>>;
}): void {
  const { contract, requestId, resolve, reject } = listener;
  try {
    resolve(_parseReply({ contract, requestId, raw }));
  } catch (error) {
    reject(error);
  }
}

function _listenForReply<TResponse>(
  options: Readonly<ReplyListenerOptions<TResponse>>,
) {
  const { activeBridge, contract, requestId, signal, reject } = options;
  let unsubscribe: ReturnType<IpcBridge["once"]>;
  let isSettled = false;
  const complete = (settle: () => void) => {
    if (isSettled) {
      return;
    }
    isSettled = true;
    signal?.removeEventListener("abort", onAbort);
    unsubscribe?.();
    settle();
  };
  const fail = (error: unknown) => {
    complete(() => {
      reject(error);
    });
  };
  const onAbort = () => {
    fail(_createAbortError());
  };
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    unsubscribe = activeBridge.once(
      `${contract.name}.reply`,
      (raw) => {
        complete(() => {
          _resolveReply({ raw, listener: options });
        });
      },
      requestId,
    );
    if (isSettled) {
      unsubscribe?.();
    }
  } catch (error) {
    fail(error);
  }
  if (signal?.aborted) {
    onAbort();
  }
  return { canSend: !isSettled, fail };
}

/**
 * Issue a typed IPC request through the Electrobun bridge and resolve with
 * the parsed response. Sends a request envelope on `contract.name` and
 * listens once on `${contract.name}.reply` for that request's reply envelope.
 *
 * @param contract - The shared {@link IpcContract} declaring the channel and
 *   the request/response shapes. Both the client and the server import the
 *   same contract object, which is what enforces symmetry across the wire.
 * @param request - The request payload, typed by the contract.
 * @param signal - Optional local cancellation of the reply listener. It is
 *   never serialized or sent to the Bun-main process.
 * @returns A promise resolving to the response payload, typed by the
 *   contract. Rejects on an unsuccessful or mismatched reply, local
 *   cancellation, or an unavailable IPC bridge.
 */
export function callIpc<TRequest, TResponse>(
  contract: Readonly<IpcContract<TRequest, TResponse>>,
  request: Readonly<TRequest>,
  signal?: AbortSignal,
): Promise<TResponse> {
  return new Promise<TResponse>((resolve, reject) => {
    if (signal?.aborted) {
      reject(_createAbortError());
      return;
    }
    const activeBridge = getBridge();
    const requestId = makeRequestId();
    const listener = _listenForReply({
      activeBridge,
      contract,
      requestId,
      signal,
      resolve,
      reject,
    });
    if (listener.canSend) {
      const envelope: RequestEnvelope = { id: requestId, payload: request };
      try {
        activeBridge.send(contract.name, envelope);
      } catch (error) {
        listener.fail(error);
      }
    }
  });
}

/**
 * Hands a request to the native process synchronously while a view closes.
 * True means the bridge accepted the message, not that the operation saved.
 * No reply listener is kept for a view that is going away.
 */
export function handoffIpcRequest<TRequest, TResponse>(
  contract: Readonly<IpcContract<TRequest, TResponse>>,
  request: Readonly<TRequest>,
): boolean {
  try {
    const activeBridge = getBridge();
    const envelope: RequestEnvelope = { id: makeRequestId(), payload: request };
    activeBridge.send(contract.name, envelope);
    return true;
  } catch {
    return false;
  }
}
