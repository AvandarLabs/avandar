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

/**
 * The native session as the window may see it. `seq` is the host's event number
 * at which it was read.
 */
export type SessionSnapshot = {
  seq: number;
  state: SessionState;
  identity?: SessionIdentity;
};

/** Empty request body of both session commands. */
export type SessionRequest = Record<string, never>;

const SessionRequestSchema: z.ZodType<SessionRequest> = z.strictObject({});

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
  })
  .refine(
    (snapshot) => {
      return snapshot.state !== "signedOut" || snapshot.identity === undefined;
    },
    { message: "A signed-out session has no person" },
  );

/**
 * Typed contracts of the desktop session commands. The window reads who is
 * signed in and signs out with them. Tokens stay on the native side.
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
} as const;
