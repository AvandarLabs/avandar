import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { isAppUpdateWaitEnabled } from "@/lib/offline/isAppUpdateWaitEnabled/isAppUpdateWaitEnabled";
import {
  isAppUpdatingError,
  MAIN_TABLE_NAME,
} from "@/lib/offline/isAppUpdatingError/isAppUpdatingError";

/** Outcome of probing the main table for an in-progress app update. */
export type MainTableProbeResult =
  | { kind: "present" }
  | { kind: "missing"; error: unknown }
  | { kind: "inconclusive" };

let activeProbe: Promise<MainTableProbeResult> | undefined;

/** Shares a bounded check across callers waiting for an update. */
export function probeMainTable(): Promise<MainTableProbeResult> {
  if (!isAppUpdateWaitEnabled()) {
    return Promise.resolve({ kind: "present" });
  }
  if (activeProbe !== undefined) {
    return activeProbe;
  }
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  const request = AvaSupabase.db()
    .from(MAIN_TABLE_NAME)
    .select("id")
    .limit(1)
    .abortSignal(controller.signal)
    .throwOnError()
    .then(
      (): MainTableProbeResult => {
        return timedOut ? { kind: "inconclusive" } : { kind: "present" };
      },
      (error: unknown): MainTableProbeResult => {
        if (!timedOut && isAppUpdatingError(error)) {
          return { kind: "missing", error };
        }
        return { kind: "inconclusive" };
      },
    );
  activeProbe = Promise.race([
    request,
    new Promise<MainTableProbeResult>((resolve) => {
      timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
        resolve({ kind: "inconclusive" });
      }, 10_000);
    }),
  ]).finally(() => {
    clearTimeout(timeout);
    activeProbe = undefined;
  });
  return activeProbe;
}
