import type { CaseProjectionSyncHost } from "@sync/test-host/CaseProjection/CaseProjection.types.ts";

const OBSERVED_HOSTS = new WeakSet<CaseProjectionSyncHost>();

/** Subscribes once per `SyncHost` and invalidates on feed table changes. */
export function observeCaseActivityHost(options: {
  host: Readonly<CaseProjectionSyncHost>;
  onInvalidate: () => void;
}): void {
  if (OBSERVED_HOSTS.has(options.host)) {
    return;
  }
  OBSERVED_HOSTS.add(options.host);
  options.host.observe((_seq, tables) => {
    if (tables.includes("comments") || tables.includes("activity_events")) {
      options.onInvalidate();
    }
  });
}
