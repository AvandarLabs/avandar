/**
 * Pre-mount and error-page startup intent retention for desktop `About` and
 * `close` events. Used by `bootstrap.ts` to preserve validated user intents
 * across retryable handshake failures without replaying superseded events.
 */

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

/** Creates an empty startup-intent record for a new desktop session. */
export function makeDeferredStartupIntents(): DeferredStartupIntents {
  return {};
}

/** Clears retained startup `About` and `close` intents on session reset. */
export function clearDeferredStartupIntents(
  intents: DeferredStartupIntents,
): void {
  intents.aboutSeq = undefined;
  intents.close = undefined;
}

/**
 * Records a validated pre-mount `About` or `close` event into `intents`,
 * keeping the highest sequence number for each intent kind.
 */
export function recordPreMountStartupIntent(options: {
  intents: DeferredStartupIntents;
  event: HostEvent;
}): void {
  const { intents, event } = options;
  if (event.kind === "menu" && event.payload.action === "about") {
    intents.aboutSeq = Math.max(intents.aboutSeq ?? 0, event.seq);
    return;
  }
  if (
    event.kind === "close" &&
    (intents.close === undefined || event.seq >= intents.close.seq)
  ) {
    intents.close = { seq: event.seq, payload: event.payload };
  }
}

/**
 * Clears any retained startup intent superseded by an applied or gapped event
 * at or past its sequence number.
 */
export function clearReconciledStartupIntent(options: {
  intents: DeferredStartupIntents;
  event: HostEvent;
}): void {
  const { intents, event } = options;
  if (
    event.kind === "menu" &&
    event.payload.action === "about" &&
    intents.aboutSeq !== undefined &&
    event.seq >= intents.aboutSeq
  ) {
    intents.aboutSeq = undefined;
    return;
  }
  if (
    event.kind === "close" &&
    intents.close !== undefined &&
    event.seq >= intents.close.seq
  ) {
    intents.close = undefined;
  }
}

/**
 * Flushes retained startup intents once at desktop mount, delivering intents
 * already covered by `lastSeq` directly and replaying ahead events in order.
 */
export function flushDeferredStartupIntents(
  options: FlushDeferredStartupIntentsOptions,
): void {
  const { intents, lastSeq, onCoveredAbout, onCoveredClose, onAheadEvent } =
    options;
  const { aboutSeq, close } = intents;
  clearDeferredStartupIntents(intents);
  const aheadEvents: HostEvent[] = [];

  if (aboutSeq !== undefined) {
    if (aboutSeq <= lastSeq) {
      onCoveredAbout();
    } else {
      aheadEvents.push({
        seq: aboutSeq,
        kind: "menu",
        payload: { action: "about" },
      });
    }
  }
  if (close !== undefined) {
    if (close.seq <= lastSeq) {
      onCoveredClose(close.payload);
    } else {
      aheadEvents.push({
        seq: close.seq,
        kind: "close",
        payload: close.payload,
      });
    }
  }

  aheadEvents.sort((left, right) => {
    return left.seq - right.seq;
  });
  aheadEvents.forEach((event) => {
    onAheadEvent(event);
  });
}
