import { isDefined, noop } from "@avandar/utils";
import { match } from "ts-pattern";
import type {
  HostClosePayload,
  HostEvent,
} from "$/platform/ipc/contracts/HostContracts";

/** Deferred pre-mount close confirmation payload paired with its host seq. */
export type DeferredStartupClose = {
  seq: number;
  payload: HostClosePayload;
};

/** Retained pre-mount `About` and `close` intents for one desktop session. */
export type DeferredStartupIntents = {
  aboutSeq?: number;
  close?: DeferredStartupClose;
};

type FlushDeferredStartupIntentsOptions = {
  intents: DeferredStartupIntents;
  lastSeq: number;
  onCoveredAbout: () => void;
  onCoveredClose: (payload: HostClosePayload) => void;
  onAheadEvent: (event: HostEvent) => void;
};

function _make(): DeferredStartupIntents {
  return {};
}

function _clear(intents: DeferredStartupIntents): void {
  intents.aboutSeq = undefined;
  intents.close = undefined;
}

function _recordPreMount(options: {
  intents: DeferredStartupIntents;
  event: HostEvent;
}): void {
  const { intents, event } = options;
  match(event)
    .with({ kind: "menu" }, (menuEvent) => {
      if (menuEvent.payload.action === "about") {
        intents.aboutSeq = Math.max(intents.aboutSeq ?? 0, menuEvent.seq);
      }
    })
    .with({ kind: "close" }, (closeEvent) => {
      if (intents.close === undefined || closeEvent.seq >= intents.close.seq) {
        intents.close = { seq: closeEvent.seq, payload: closeEvent.payload };
      }
    })
    .with({ kind: "parts" }, { kind: "session" }, noop)
    .exhaustive();
}

function _clearReconciled(options: {
  intents: DeferredStartupIntents;
  event: HostEvent;
}): void {
  const { intents, event } = options;
  match(event)
    .with({ kind: "menu" }, (menuEvent) => {
      if (
        menuEvent.payload.action === "about" &&
        intents.aboutSeq !== undefined &&
        menuEvent.seq >= intents.aboutSeq
      ) {
        intents.aboutSeq = undefined;
      }
    })
    .with({ kind: "close" }, (closeEvent) => {
      if (intents.close !== undefined && closeEvent.seq >= intents.close.seq) {
        intents.close = undefined;
      }
    })
    .with({ kind: "parts" }, { kind: "session" }, noop)
    .exhaustive();
}

function _flush(options: FlushDeferredStartupIntentsOptions): void {
  const { intents, lastSeq, onCoveredAbout, onCoveredClose, onAheadEvent } =
    options;
  const { aboutSeq, close } = intents;
  _clear(intents);

  if (aboutSeq !== undefined && aboutSeq <= lastSeq) {
    onCoveredAbout();
  }
  if (close !== undefined && close.seq <= lastSeq) {
    onCoveredClose(close.payload);
  }

  const aheadEvents: HostEvent[] = [
    aboutSeq !== undefined && aboutSeq > lastSeq
      ? {
          seq: aboutSeq,
          kind: "menu" as const,
          payload: { action: "about" as const },
        }
      : undefined,
    close !== undefined && close.seq > lastSeq
      ? { seq: close.seq, kind: "close" as const, payload: close.payload }
      : undefined,
  ].filter(isDefined);

  aheadEvents.sort((left, right) => {
    return left.seq - right.seq;
  });
  aheadEvents.forEach((event) => {
    onAheadEvent(event);
  });
}

/**
 * Retains and flushes pre-mount and error-page desktop `About` and `close`
 * intents across retryable handshake attempts.
 *
 * Used by `startDesktop` and `stopDesktop` to preserve validated user intents
 * without replaying superseded events.
 */
export const DesktopStartupIntents = {
  /** Creates an empty startup-intent record for a new desktop session. */
  make: _make,
  /** Clears retained startup `About` and `close` intents on session reset. */
  clear: _clear,
  /**
   * Records a validated pre-mount `About` or `close` event into `intents`,
   * keeping the highest sequence number for each intent kind.
   */
  recordPreMount: _recordPreMount,
  /**
   * Clears any retained startup intent superseded by an applied or gapped event
   * at or past its sequence number.
   */
  clearReconciled: _clearReconciled,
  /**
   * Flushes retained startup intents once at desktop mount, delivering intents
   * already covered by `lastSeq` directly and replaying ahead events in order.
   */
  flush: _flush,
} as const;
