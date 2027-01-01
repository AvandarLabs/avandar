/** Sessions and browser state for the `useAuth` location scope tests. */
import {
  USER_A,
  USER_B,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/__tests__/LocationReadScope.fixtures";
import { act } from "@/test-utils";
import type { User } from "$/models/User/User";
import type { AuthSessionReadResult } from "@/clients/AuthClient/authClientHelpers/authClientHelpers";
import type { Session } from "@supabase/supabase-js";

function _toBase64Url(value: unknown): string {
  return btoa(JSON.stringify(value))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/** A session for the given user. */
export function _makeSession(
  options: Readonly<{
    userId: User.Id;
    accessToken?: string;
    refreshToken?: string;
  }>,
): Session {
  const { userId, accessToken = "token", refreshToken = "refresh" } = options;
  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in: 3600,
    token_type: "bearer",
    user: {
      id: userId,
      email: `${userId}@example.com`,
      app_metadata: {},
      user_metadata: {},
      aud: "authenticated",
      created_at: "",
    },
  } as Session;
}

/** A session whose access token carries `session_id`. */
export function _makeJwtSession(sessionId: string): Session {
  const header = _toBase64Url({ alg: "HS256", typ: "JWT" });
  const payload = _toBase64Url({ sub: USER_A, session_id: sessionId });
  const accessToken = `${header}.${payload}.sig`;
  return _makeSession({ userId: USER_A, accessToken });
}

/** A session for the first user. */
export const SESSION_A = _makeSession({ userId: USER_A });
/** A session for the second user. */
export const SESSION_B = _makeSession({ userId: USER_B });

/** A session read that found `session`. */
export function _knownSession(session: Session): AuthSessionReadResult {
  return { kind: "known", session };
}

/** Sets what the browser reports as online. */
export function _setOnline(value: boolean): void {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    value,
  });
}

/** Settles a pending read and lets React apply it. */
export async function _settleAndFlush(settle?: () => void): Promise<void> {
  await act(async () => {
    settle?.();
    await Promise.resolve();
    await Promise.resolve();
  });
}
