import { createServerApiClient } from "$/ServerApiClient/createServerApiClient";
import type { DataPage } from "$/models/DataPage/DataPage";

/** Result of a live permission check before the account is revalidated. */
export type LivePermission =
  | { kind: "checked"; allowed: boolean }
  | { kind: "unavailable"; error: unknown };

/** Inputs shared with the permission check for a mirrored web draft. */
export type MirroredGrantOptions = {
  dataPageId: DataPage.Id;
  rememberLateResult: () => Promise<void>;
  keepWatchingUntil: (completed: Promise<unknown>) => void;
};

async function _readDraftGrant({
  server,
  name,
  args,
}: Readonly<{
  server: ReturnType<typeof createServerApiClient>;
  name: string;
  args: { p_data_page_id: DataPage.Id };
}>): Promise<LivePermission> {
  try {
    const answer = await server.rpc<boolean>(name, args);
    return { kind: "checked", allowed: answer === true };
  } catch (error) {
    return { kind: "unavailable", error };
  }
}

const MIRRORED_DRAFT_GRANTS = [
  "util__auth_user_may_select_data_page",
  "data_pages__auth_user_has_draft_grant",
];

/** Waits for grants, allowing a definite denial to settle before a timeout. */
export function readMirroredGrants({
  dataPageId,
  rememberLateResult,
  keepWatchingUntil,
}: Readonly<MirroredGrantOptions>): Promise<LivePermission> {
  const server = createServerApiClient();
  const args = { p_data_page_id: dataPageId };
  const { promise, resolve } = Promise.withResolvers<LivePermission>();
  let remaining = 2;
  let failure: LivePermission | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finished = false;
  let timedOut = false;
  const finish = (outcome: LivePermission) => {
    finished = true;
    clearTimeout(timer);
    resolve(outcome);
  };
  const checks = MIRRORED_DRAFT_GRANTS.map(async (name) => {
    const outcome = await _readDraftGrant({ server, name, args });
    const denied = outcome.kind === "checked" && !outcome.allowed;
    if (finished) {
      if (timedOut && denied) {
        await rememberLateResult();
      }
      return;
    }
    if (denied) {
      finish(outcome);
      return;
    }
    remaining -= 1;
    if (remaining === 0) {
      finish(failure ?? outcome);
    } else if (outcome.kind === "unavailable") {
      failure = outcome;
      timer = setTimeout(() => {
        timedOut = true;
        keepWatchingUntil(Promise.allSettled(checks));
        finish(outcome);
      }, 4_000);
    }
  });
  return promise;
}
