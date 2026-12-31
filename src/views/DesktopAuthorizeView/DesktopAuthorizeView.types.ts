/**
 * A sign-in that a person started in the desktop app and continues in this
 * browser. The `/desktop-authorize` route builds it from its address and the
 * browser's session, and the page shows it.
 */
export type DesktopRequest = {
  /** The server's ID of the sign-in. */
  authorizationId: string;

  /** When this tab first opened the request, in Unix milliseconds. */
  openedAt: number;

  /** The ID of the account that is signed in to this browser. */
  userId: string;

  /** The email address of that account, which the page shows. */
  accountEmail: string | undefined;
};

/**
 * Why a step on the page did not work while the sign-in can still go on.
 * `useDesktopRequest` sets it, and `DesktopRequestConfirmation` shows a message
 * with the next step for each one.
 *
 * - `not-reachable`: Continue got no answer from the server.
 * - `signed-out`: the server ended this browser's session.
 * - `not-signed-out`: "Use another account" could not end the session.
 * - `unknown`: Continue failed for any other reason.
 */
export type DesktopRequestFailure =
  | "not-reachable"
  | "signed-out"
  | "not-signed-out"
  | "unknown";
