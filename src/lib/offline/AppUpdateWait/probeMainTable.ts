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

async function _runProbeRequest(
  options: Readonly<{ signal: AbortSignal; isTimedOut: () => boolean }>,
): Promise<MainTableProbeResult> {
  try {
    await AvaSupabase.db()
      .from(MAIN_TABLE_NAME)
      .select("id")
      .limit(1)
      .abortSignal(options.signal)
      .throwOnError();
    return options.isTimedOut()
      ? { kind: "inconclusive" }
      : { kind: "present" };
  } catch (error) {
    if (!options.isTimedOut() && isAppUpdatingError(error)) {
      return { kind: "missing", error };
    }
    return { kind: "inconclusive" };
  }
}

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
  const request = _runProbeRequest({
    signal: controller.signal,
    isTimedOut: () => {
      return timedOut;
    },
  });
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
