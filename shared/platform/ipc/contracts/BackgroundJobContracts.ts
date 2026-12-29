/**
 * Non-secret identity of an authenticated desktop session instance.
 *
 * `userId` identifies the signed-in account and `generation` increments on
 * every sign-in attempt or sign-out so late background job requests, refresh
 * attempts, and auth rejections from a superseded session can be fenced off.
 * Consumed by main-process job auth gating and desktop job IPC contracts.
 */
export type Owner = {
  userId: string;
  generation: number;
};

/**
 * Non-secret snapshot of the desktop session state used to gate background job
 * traffic without exposing bearer tokens across IPC.
 *
 * - `signedOut`: no active desktop session is published.
 * - `transition`: a sign-in, sign-out, or unresolved session restore is in
 *   flight and credentials are hidden.
 * - `session`: a published session owned by `owner` in either `online` or
 *   `offline-cached` mode, with `expiresAt` as epoch milliseconds.
 */
export type DesktopSession =
  | { kind: "signedOut" }
  | { kind: "transition" }
  | {
      kind: "session";
      owner: Owner;
      mode: "online" | "offline-cached";
      expiresAt: number;
    };
