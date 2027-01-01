import { z } from "zod";
import { ValidatedIpcContracts } from "$/platform/ipc/contracts/ValidatedIpcContracts.ts";

/** How the desktop app can stand with the sign-in server. */
export const SESSION_STATES = [
  "signedOut",
  "refreshing",
  "online",
  "offlineKnown",
  "rejected",
  "storeLocked",
] as const;

/**
 * How the desktop app stands with the sign-in server. `offlineKnown` means that
 * this computer knows the person but could not ask the server. `rejected` means
 * that the server ended the session. With `storeLocked` nobody knows whether a
 * person is signed in.
 */
export type SessionState = (typeof SESSION_STATES)[number];

/** The person whom this computer knows, also without a connection. */
export type SessionIdentity = {
  /** The user ID in the project. */
  person: string;
  /** Name to show, or the email address when the account has none. */
  name: string;
  /** When the server last confirmed the session, in Unix milliseconds. */
  lastCheck: number;
};

/** How a sign-in through the browser can stand. */
export const LOGIN_STATUSES = [
  "waiting",
  "finishing",
  "expired",
  "refused",
  "browserNotOpened",
  "connectionFailed",
] as const;

/**
 * How a sign-in through the browser stands. With `waiting` the person continues
 * in the browser, and with `finishing` the browser has answered. Every other
 * status is final, and the person starts again.
 */
export type LoginStatus = (typeof LOGIN_STATUSES)[number];

/**
 * The newest sign-in through the browser. Its address and its secrets stay on
 * the native side.
 */
export type SessionLogin = {
  /** Names the sign-in in `cancelLogin`. */
  id: string;
  /** When it ends, in Unix milliseconds. */
  expiresAt: number;
  status: LoginStatus;
};

/**
 * The native session as the window may see it. `seq` is the host's event number
 * at which it was read. Only `signedOut` and `rejected` can have a `login`.
 */
export type SessionSnapshot = {
  seq: number;
  state: SessionState;
  identity?: SessionIdentity;
  login?: SessionLogin;
};

/** Empty request body of the session commands that name nothing. */
export type SessionRequest = Record<string, never>;

/** Names the browser sign-in that the person no longer wants. */
export type SessionCancelLoginRequest = {
  id: string;
};

const SessionRequestSchema: z.ZodType<SessionRequest> = z.strictObject({});

const LoginIdSchema: z.ZodType<string> = z.guid();

const SessionCancelLoginRequestSchema: z.ZodType<SessionCancelLoginRequest> =
  z.strictObject({ id: LoginIdSchema });

// Strict objects refuse every unknown field, so a token can never pass.
const SessionSnapshotSchema: z.ZodType<SessionSnapshot> = z
  .strictObject({
    seq: ValidatedIpcContracts.NonNegativeSafeIntSchema,
    state: z.enum(SESSION_STATES),
    identity: z
      .strictObject({
        person: z.guid(),
        name: z.string(),
        lastCheck: ValidatedIpcContracts.NonNegativeSafeIntSchema,
      })
      .optional(),
    login: z
      .strictObject({
        id: LoginIdSchema,
        expiresAt: ValidatedIpcContracts.NonNegativeSafeIntSchema,
        status: z.enum(LOGIN_STATUSES),
      })
      .optional(),
  })
  .refine(
    (snapshot) => {
      return snapshot.state !== "signedOut" || snapshot.identity === undefined;
    },
    { message: "A signed-out session has no person" },
  )
  .refine(
    (snapshot) => {
      return (
        snapshot.login === undefined ||
        snapshot.state === "signedOut" ||
        snapshot.state === "rejected"
      );
    },
    { message: "Only a session without a person has a browser sign-in" },
  );

/**
 * Typed contracts of the desktop session commands. With them the window reads
 * who is signed in, signs a person in through the browser, and signs out.
 * Tokens stay on the native side.
 */
export const SessionContracts = {
  /** Reads who is signed in. It never closes a gap in the host events. */
  snapshot: ValidatedIpcContracts.define<SessionRequest, SessionSnapshot>({
    name: "session_snapshot",
    requestSchema: SessionRequestSchema,
    parseResponse: (raw: unknown): SessionSnapshot => {
      return ValidatedIpcContracts.parseWithSchema({
        schema: SessionSnapshotSchema,
        raw,
      });
    },
  }),

  /** Removes the session from this computer and ends it on the server. */
  signOut: ValidatedIpcContracts.define<SessionRequest, undefined>({
    name: "session_sign_out",
    requestSchema: SessionRequestSchema,
    parseResponse: ValidatedIpcContracts.parseVoidAck,
  }),

  /**
   * Opens the sign-in page in the person's browser, and returns the ID of this
   * sign-in. It replaces an earlier one. The snapshot says how it stands.
   */
  startLogin: ValidatedIpcContracts.define<SessionRequest, string>({
    name: "session_start_login",
    requestSchema: SessionRequestSchema,
    parseResponse: (raw: unknown): string => {
      return ValidatedIpcContracts.parseWithSchema({
        schema: LoginIdSchema,
        raw,
      });
    },
  }),

  /** Ends a browser sign-in, unless a newer one has replaced it. */
  cancelLogin: ValidatedIpcContracts.define<
    SessionCancelLoginRequest,
    undefined
  >({
    name: "session_cancel_login",
    requestSchema: SessionCancelLoginRequestSchema,
    parseResponse: ValidatedIpcContracts.parseVoidAck,
  }),
} as const;
